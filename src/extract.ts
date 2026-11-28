import { getGenerativeModel, InferenceMode, type GenerativeModel } from 'firebase/ai';
import { ai } from './firebase';
import { fullImage, tiles2x2, type ImagePart } from './image';
import { watchNetwork, type ObservedRequest } from './netwatch';

export const CLUE_TYPES = [
  'house_number',
  'street_sign',
  'school_crest',
  'shop_sign',
  'landmark',
  'license_plate',
  'architecture',
  'vegetation',
  'window_view',
  'other',
] as const;
export type ClueType = (typeof CLUE_TYPES)[number];

export const REGIONS = [
  'top-left', 'top', 'top-right',
  'left', 'center', 'right',
  'bottom-left', 'bottom', 'bottom-right',
] as const;

export interface Clue {
  type: ClueType;
  text: string;
  region: string; // 3x3 cell; in tile mode prefixed with the tile, e.g. "r0c1/top-left"
  confidence: number;
}

/** Plain JSON Schema — passed to Chrome's Prompt API as responseConstraint. */
export const CLUE_SCHEMA = {
  type: 'object',
  properties: {
    clues: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: [...CLUE_TYPES] },
          text: { type: 'string' },
          region: { type: 'string', enum: [...REGIONS] },
          confidence: { type: 'number' },
        },
        required: ['type', 'text', 'region', 'confidence'],
      },
    },
  },
  required: ['clues'],
};

const PROMPT = `You are a privacy auditor. List every visual clue in this photo that could help a stranger find where it was taken.
Clue types: house_number, street_sign, school_crest, shop_sign, landmark, license_plate, architecture, vegetation, window_view, other.
Rules:
- For any readable text (house numbers, street names, shop names, plates), copy the text EXACTLY as written. Never guess unreadable characters; if you cannot read it, describe it instead (e.g. "blue street sign, text unreadable").
- For non-text clues, give a short factual description (e.g. "Soviet-era 9-storey panel block", "palm trees").
- region = where the clue is in the image on a 3x3 grid.
- confidence = 0..1, how sure you are the clue is really there and the text is correct.
- If there are no clues, return {"clues": []}.
Return JSON only.`;

let model: GenerativeModel | null = null;
function onDeviceModel(): GenerativeModel {
  // NEVER PREFER_ON_DEVICE here: it would silently upload the photo when Nano is missing.
  model ??= getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: {
      createOptions: {
        expectedInputs: [{ type: 'image' }, { type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      },
      promptOptions: { responseConstraint: CLUE_SCHEMA },
    },
  });
  return model;
}

export const REFUSAL = "No on-device model is available, so we stopped. We won't upload your photo.";

/** Must be called from a click handler (Chrome requires a user gesture to download). */
export async function prepareOnDevice(onProgress: (p: number) => void): Promise<void> {
  try {
    await onDeviceModel().initializeDeviceModel(onProgress);
  } catch (e) {
    throw new Error(`${REFUSAL} (${(e as Error).message})`);
  }
}

export interface CallResult {
  label: string;
  inferenceSource: string | undefined;
  latencyMs: number;
  raw: string;
  clues: Clue[];
  parseError?: string;
  imageSize: string;
}

/** Example phrases inside PROMPT. A clue that is exactly one of these is an echo, not a finding. */
const PROMPT_EXAMPLES = new Set(['soviet-era 9-storey panel block', 'palm trees', 'blue street sign, text unreadable']);

export function parseClues(raw: string): { clues: Clue[]; error?: string } {
  try {
    const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
    const obj = JSON.parse(cleaned) as { clues?: unknown };
    if (!Array.isArray(obj.clues)) return { clues: [], error: 'no clues array' };
    const clues = obj.clues
      .filter((c): c is Clue => !!c && typeof c === 'object' && typeof (c as Clue).text === 'string')
      // Nano sometimes copies the prompt's own examples when a photo has little in it (seen Nov 25
      // on a photo with every sign hidden: "Soviet-era 9-storey panel block", "palm trees").
      .filter((c) => !PROMPT_EXAMPLES.has(c.text.trim().toLowerCase().replace(/[."]+$/g, '')))
      .map((c) => ({
        type: (CLUE_TYPES as readonly string[]).includes(c.type) ? c.type : 'other',
        text: c.text.trim(),
        region: String(c.region ?? ''),
        confidence: Number.isFinite(c.confidence) ? Math.max(0, Math.min(1, c.confidence)) : 0,
      }));
    return { clues };
  } catch (e) {
    return { clues: [], error: (e as Error).message };
  }
}

/** Remote Config may reword the on-device instructions (they still only ever run ONLY_ON_DEVICE). */
let promptOverride = '';
export function setExtractPrompt(p: string) {
  promptOverride = p.trim();
}
const basePrompt = () => promptOverride || PROMPT;
/** Used only when Nano ran out of context on the first try (it can loop and list clues forever). */
const shortPrompt = () => `${basePrompt()}
List at most 8 clues, the most location-revealing first. Keep each text under 80 characters.`;

const isNoModel = (msg: string) => /api-not-enabled|unsupported|not available|LanguageModel API/i.test(msg);
const isContextOverflow = (msg: string) => /exceeded the remaining available context|too large|QuotaExceeded/i.test(msg);

async function runOne(part: ImagePart): Promise<CallResult> {
  const t0 = performance.now();
  const ask = (prompt: string) =>
    onDeviceModel().generateContent([
      prompt,
      { type: 'inlineData', inlineData: { data: part.base64, mimeType: 'image/jpeg' } },
    ]);
  let result;
  try {
    try {
      result = await ask(basePrompt());
    } catch (e) {
      if (!isContextOverflow((e as Error).message)) throw e;
      result = await ask(shortPrompt()); // one retry with a hard cap on the list length
    }
  } catch (e) {
    const msg = (e as Error).message;
    if (isNoModel(msg)) throw new Error(`${REFUSAL} (${msg})`);
    if (isContextOverflow(msg)) {
      // Still on-device, nothing uploaded: report this part as "no readable clues" instead of failing the photo.
      return {
        label: part.label,
        inferenceSource: 'on_device',
        latencyMs: Math.round(performance.now() - t0),
        raw: '',
        clues: [],
        parseError: 'context overflow (on-device output too long)',
        imageSize: `${part.width}x${part.height}`,
      };
    }
    throw new Error(`Reading on this device failed: ${msg}. Nothing was uploaded.`);
  }
  const latencyMs = Math.round(performance.now() - t0);
  const source = result.response.inferenceSource;
  // Defence in depth: if anything other than the device answered, discard it.
  if (source !== 'on_device') {
    throw new Error(`Unexpected inferenceSource "${source}" — result discarded.`);
  }
  const raw = result.response.text();
  const { clues, error } = parseClues(raw);
  const prefix = part.label === 'full' ? '' : part.label.replace('tile ', '') + '/';
  return {
    label: part.label,
    inferenceSource: source,
    latencyMs,
    raw,
    clues: clues.map((c) => ({ ...c, region: prefix + c.region })),
    parseError: error,
    imageSize: `${part.width}x${part.height}`,
  };
}

export function mergeClues(lists: Clue[][]): Clue[] {
  const byKey = new Map<string, Clue>();
  for (const c of lists.flat()) {
    const key = `${c.type}|${c.text.toLowerCase().replace(/\s+/g, ' ')}`;
    const prev = byKey.get(key);
    // equal confidence: prefer the closer-look (tile) read, its position is 4x finer
    const finer = !!prev && c.confidence === prev.confidence && c.region.includes('/') && !prev.region.includes('/');
    if (!prev || c.confidence > prev.confidence || finer) byKey.set(key, c);
  }
  return [...byKey.values()].sort((a, b) => b.confidence - a.confidence);
}

export interface ExtractionRun {
  mode: 'full' | 'tiles';
  calls: CallResult[];
  clues: Clue[];
  totalMs: number;
  outgoingRequests: ObservedRequest[]; // really left the browser — must be empty
  localFetches: ObservedRequest[]; // data:/blob: decoded in-browser (logged as proof, not network)
}

export async function extract(
  file: File,
  mode: 'full' | 'tiles',
  onPart?: (call: CallResult, done: number, total: number) => void,
): Promise<ExtractionRun> {
  const t0 = performance.now();
  const { value: calls, network, local } = await watchNetwork(async () => {
    const parts = mode === 'full' ? [await fullImage(file)] : await tiles2x2(file);
    const out: CallResult[] = [];
    for (const p of parts) {
      out.push(await runOne(p)); // sequential: one Nano session at a time
      onPart?.(out[out.length - 1], out.length, parts.length);
    }
    return out;
  });
  return {
    mode,
    calls,
    clues: mergeClues(calls.map((c) => c.clues)),
    totalMs: Math.round(performance.now() - t0),
    outgoingRequests: network,
    localFetches: local,
  };
}
