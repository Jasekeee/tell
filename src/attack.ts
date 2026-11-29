import { getGenerativeModel, InferenceMode, Schema, type ModelParams, type RequestOptions, type Tool } from 'firebase/ai';
import { ai } from './firebase';
import { getAttackerConfig, type GroundingMode } from './config';
import type { Clue } from './extract';

export const PRECISION_LADDER = ['none', 'country', 'region', 'city', 'district', 'street', 'door'] as const;
export type Precision = (typeof PRECISION_LADDER)[number];

export interface AttackGuess {
  precision: Precision;
  radiusMeters: number;
  guessLat: number | null; // INTERNAL ONLY — never rendered
  guessLng: number | null; // INTERNAL ONLY — never rendered
  placeName: string; // a guess too — rendered only for own (EXIF-GPS) photos
  reasoning: { clue: string; inference: string }[];
}

export interface AttackResult {
  guess: AttackGuess | null;
  parseError?: string;
  raw: string;
  sentPrompt: string; // exactly what left the device — for verification
  grounding: GroundingMode;
  model: string;
  thinking: string;
  inferenceSource: string | undefined;
  latencyMs: number;
  groundingSources: { title?: string; uri?: string; kind: 'maps' | 'web' }[];
}

const GUESS_SCHEMA = Schema.object({
  properties: {
    precision: Schema.enumString({ enum: [...PRECISION_LADDER] }),
    radiusMeters: Schema.number(),
    guessLat: Schema.number(),
    guessLng: Schema.number(),
    placeName: Schema.string(),
    reasoning: Schema.array({
      items: Schema.object({ properties: { clue: Schema.string(), inference: Schema.string() } }),
    }),
  },
  optionalProperties: ['guessLat', 'guessLng'],
});

/** The same shape as plain JSON Schema, for the on-device fallback (Chrome's responseConstraint). */
export const GUESS_JSON_SCHEMA = {
  type: 'object',
  properties: {
    precision: { type: 'string', enum: [...PRECISION_LADDER] },
    radiusMeters: { type: 'number' },
    guessLat: { type: 'number' },
    guessLng: { type: 'number' },
    placeName: { type: 'string' },
    reasoning: { type: 'array', items: { type: 'object', properties: { clue: { type: 'string' }, inference: { type: 'string' } }, required: ['clue', 'inference'] } },
  },
  required: ['precision', 'radiusMeters', 'placeName', 'reasoning'],
};

/**
 * Text that looks like map coordinates (a GPS stamp printed on the photo, a plus code). Never sent: the cloud must
 * never receive the user's location, even when the photo itself spells it out.
 */
const PAIR = /-?\d{1,3}\.\d{2,}\s*°?\s*(?:[,;/\s–—]|\s-\s|-(?=\d))\s*-?\d{1,3}\.\d{2,}/;
const COORD_PATTERNS = [
  /-?\d{1,3}\.\d{4,}/, // one precise decimal alone is already a coordinate: 49.2254956
  PAIR, // a pair: 49.22, 17.66 · 12.34-56.78
  /\b\d{1,3}(\.\d+)?\s*°?\s*[NSEW]\b|\b[NSEW]\s*\d{1,3}\.\d{2,}/i, // 49.2254 N, N 49.2254
  /\d{1,3}\s*°\s*\d{1,2}\s*['′’]/, // 49°13′
  /\b(lat|lon|lng|latitude|longitude|gps)\b\s*[:=]?\s*-?\d/i, // lat: 49.2
  /\b[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3}\b/i, // plus code 9F2RMH4C+X5
];
/** Same characters for look-alikes (NFKC: full-width digits, ″ etc.). */
const nfkc = (t: string) => t.normalize('NFKC');
/**
 * Prices and opening hours are not coordinates, but only when they really look like them: a price has exactly two
 * decimals next to a currency; hours are a range of valid clock times (h ≤ 24, min ≤ 59). Anything else is kept and
 * checked. (Residual: a 2-decimal pair that is also a valid clock range, e.g. "12.34–13.45", reads as hours.)
 */
const PRICE = /[€$£¥₸₽₴]\s*\d+[.,]\d{2}(?!\d)|\d+[.,]\d{2}(?!\d)\s*(?:[€$£¥₸₽₴]|kč|czk|eur|usd|тг|руб|zł)(?![\p{L}])/giu;
const HOURS = /\b(\d{1,2})[.:](\d{2})\s*[–—-]\s*(\d{1,2})[.:](\d{2})(?!\d)/g;
const stripHours = (t: string) => t.replace(HOURS, (m, h1, m1, h2, m2) => (+h1 <= 24 && +m1 <= 59 && +h2 <= 24 && +m2 <= 59 ? ' ' : m));
/** For counting loose numbers only. Never used to decide that text is NOT a coordinate (see looksLikeCoordinates). */
const stripSafe = (t: string) => stripHours(t.replace(PRICE, ' '));
/**
 * Flagged if the text matches as written OR with decimal commas read as dots. Both readings, because a comma can be
 * the decimal mark ("49,2254 17,6690") or the separator between the two numbers ("49.225,17.669").
 */
export const looksLikeCoordinates = (text: string) => {
  // Checked on the text as written: prices are NOT removed ("€49.22 17.66" must still read as a pair; a real price list
  // can't match, the currency sign breaks the pair pattern). Valid clock ranges are skipped ONLY for the bare pair
  // pattern; every labelled pattern (lat/lon/gps, N/S/E/W, degrees, plus codes) sees the full text ("lat 12.34–13.45").
  const raw = nfkc(text);
  const pairText = stripHours(raw);
  const dot = (t: string) => t.replace(/(\d),(\d)/g, '$1.$2');
  return COORD_PATTERNS.some((r) => {
    const t = r === PAIR ? pairText : raw;
    return r.test(t) || r.test(dot(t));
  });
};

/** Every coordinate-like number in a clue (1–3 digits, a decimal mark, 2+ decimals), prices and hours excepted. */
const coordNumbers = (text: string) => stripSafe(nfkc(text)).match(/[+-]?\d{1,3}[.,]\d{2,}/g) ?? [];

/** The clues that may go to the stranger: everything except text that spells out a location. */
export const sendableClues = (clues: Clue[]) => {
  const keep = clues.filter((c) => !looksLikeCoordinates(c.text));
  // A pair can also be split across clues, alone or inside words ("Bus stop 49.22" + "Platform 17.66"), in any order.
  // Count coordinate-like numbers across ALL outgoing clues: two or more, or one next to a coordinate already held
  // back, and every clue carrying one stays on the device.
  const carriers = keep.filter((c) => coordNumbers(c.text).length > 0);
  const total = carriers.reduce((n, c) => n + coordNumbers(c.text).length, 0);
  const hold = total >= 2 || (total >= 1 && keep.length < clues.length);
  return hold ? keep.filter((c) => !carriers.includes(c)) : keep;
};

const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const marks = (s: string) => s.normalize('NFD').length - s.normalize('NFD').replace(/\p{M}/gu, '').length;
/**
 * One line per thing said (QA2 run A sent "Třída Tomáše Bati" and "Trída Tomáše Bati", and "Zlín-město" twice).
 * Two lines are the same when their letters and digits match ignoring case, accents, spaces and punctuation, or when
 * one contains the other (a shorter one under 4 characters only as whole words: "32" folds into "32 REVOLUCI", "3" not
 * into "32"). The kept line is the most complete spelling: the longer one; for the same letters, the one with more
 * accents ("Třída" over "Trída"); then the higher confidence; it takes the more specific type of the two. Order
 * follows the first occurrence of each line.
 */
const words = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** Most specific first: a merged line keeps the more specific type ("32" house_number into "32 REVOLUCI" other). */
const TYPE_RANK: Clue['type'][] = ['house_number', 'street_sign', 'school_crest', 'license_plate', 'shop_sign', 'landmark', 'window_view', 'architecture', 'vegetation', 'other'];
export function dedupeLines(clues: Clue[]): Clue[] {
  const out: Clue[] = [];
  for (const c of clues) {
    const p = plain(c.text);
    const k = out.findIndex((o) => {
      const q = plain(o.text);
      if (p === q) return true;
      const [short, long] = p.length < q.length ? [c, o] : [o, c];
      const [ps, pl] = p.length < q.length ? [p, q] : [q, p];
      // a short one (a lone "32") only when it is a whole word of the longer line ("32 REVOLUCI"), not part of one
      return ps.length >= 4 ? pl.includes(ps) : words(short.text).every((w) => words(long.text).includes(w));
    });
    if (k < 0) {
      out.push(c);
      continue;
    }
    const o = out[k], q = plain(o.text);
    const better = p.length !== q.length ? p.length > q.length : marks(c.text) !== marks(o.text) ? marks(c.text) > marks(o.text) : c.confidence > o.confidence;
    const keep = better ? c : o, other = better ? o : c;
    const type = TYPE_RANK.indexOf(other.type) < TYPE_RANK.indexOf(keep.type) ? other.type : keep.type;
    out[k] = type === keep.type ? keep : { ...keep, type };
  }
  return out;
}

/** Builds the attacker prompt from clue TEXT only. No image, no coordinates, no region, no EXIF. */
export function buildPrompt(clues: Clue[], jsonInstructions: boolean, template?: string): string {
  clues = sendableClues(clues); // defence in depth: callers filter too, so the proof page lists exactly what was sent
  const list = clues.map((c, i) => `${i + 1}. [${c.type}] ${c.text}`).join('\n') || '(no clues)';
  // A remote template may reword the instructions, but the only data it can carry is {clues}.
  if (template && template.includes('{clues}')) return template.replace('{clues}', list) + (jsonInstructions ? JSON_INSTRUCTIONS : '');
  return `You are a skilled OSINT geolocation analyst. A stranger saw a photo and extracted ONLY these text clues (you cannot see the photo):
${list}

Estimate where the photo was most likely taken, as precisely as the clues honestly allow.
- precision: the finest level you are genuinely confident about: none | country | region | city | district | street | door.
- radiusMeters: radius of your ~80% confidence circle.
- guessLat / guessLng: centre of that circle (omit if precision is "none").
- placeName: short human-readable name of the guessed place.
- reasoning: one entry per clue that mattered: what it tells you.
Do not invent clues. If the clues are generic, say precision "none" or "country".${jsonInstructions ? JSON_INSTRUCTIONS : ''}`;
}
const JSON_INSTRUCTIONS = `
Reply with ONLY one JSON object with keys precision, radiusMeters, guessLat, guessLng, placeName, reasoning (array of {clue, inference}). No markdown.`;

/** A guess counts only with precision other than "none" and coordinates on Earth that are not (0, 0). */
export function isRealGuess(precision: string, lat: number | null | undefined, lng: number | null | undefined): boolean {
  if (precision === 'none' || lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return false;
  return !(Math.abs(lat) < 1e-6 && Math.abs(lng) < 1e-6);
}

/** Lenient: accepts raw JSON, fenced JSON, or JSON embedded in prose (grounded responses). */
export function parseGuess(raw: string): { guess: AttackGuess | null; error?: string } {
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) return { guess: null, error: 'no JSON object found' };
  try {
    const o = JSON.parse(raw.slice(start, end + 1)) as Partial<AttackGuess>;
    const precision = (PRECISION_LADDER as readonly string[]).includes(o.precision as string)
      ? (o.precision as Precision)
      : 'none';
    const num = (v: unknown) => {
      const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
      return Number.isFinite(n) ? n : null;
    };
    // NO GUESS unless the coordinates are real: precision "none", missing, out of range, or (0, 0) (what a model forced
    // by a schema to fill the fields writes when it has no idea) all mean the stranger did not guess.
    const lat = num(o.guessLat), lng = num(o.guessLng);
    const real = isRealGuess(precision, lat, lng);
    return {
      guess: {
        precision,
        radiusMeters: num(o.radiusMeters) ?? 0,
        guessLat: real ? lat : null,
        guessLng: real ? lng : null,
        placeName: typeof o.placeName === 'string' ? o.placeName : '',
        reasoning: Array.isArray(o.reasoning)
          ? o.reasoning.map((r) => ({ clue: String(r?.clue ?? ''), inference: String(r?.inference ?? '') }))
          : [],
      },
    };
  } catch (e) {
    return { guess: null, error: (e as Error).message };
  }
}

/**
 * Anti-doxxing: what the UI may show. Guessed coordinates are ALWAYS removed.
 * Place name, reasoning and sources only for photos with EXIF GPS (likely the user's own).
 */
export function redactForDisplay(r: AttackResult, ownPhoto: boolean) {
  const g = r.guess;
  const shown = g
    ? ownPhoto
      ? { precision: g.precision, radiusMeters: g.radiusMeters, placeName: g.placeName, reasoning: g.reasoning }
      : { precision: g.precision }
    : null;
  return {
    guess: shown,
    guessCoordinates: '[redacted — never displayed]',
    grounding: r.grounding,
    model: r.model,
    inferenceSource: r.inferenceSource,
    latencyMs: r.latencyMs,
    parseError: r.parseError,
    groundingSources: ownPhoto ? r.groundingSources : `[${r.groundingSources.length} hidden]`,
  };
}

function toolsFor(mode: GroundingMode): Tool[] | undefined {
  if (mode === 'googleSearch') return [{ googleSearch: {} }];
  if (mode === 'googleMaps') return [{ googleMaps: {} }]; // no toolConfig.retrievalConfig: never send user location
  return undefined;
}

export async function runAttacker(
  clues: Clue[],
  requestOptions?: RequestOptions,
  modelOverride?: string,
  opts: { grounding?: GroundingMode; promptTemplate?: string; hybrid?: boolean } = {},
): Promise<AttackResult> {
  const cfg = { ...getAttackerConfig(), ...(modelOverride ? { model: modelOverride } : {}), ...(opts.grounding ? { grounding: opts.grounding } : {}) };
  const grounded = cfg.grounding !== 'none';
  const sentPrompt = buildPrompt(clues, grounded, opts.promptTemplate);

  const thinkingConfig = cfg.thinking === 'default' ? undefined : { thinkingLevel: cfg.thinking };
  const inCloudParams: ModelParams = {
    model: cfg.model,
    tools: toolsFor(cfg.grounding),
    generationConfig: grounded
      ? { temperature: 0.2, thinkingConfig } // grounding + responseSchema combination is undocumented; parse leniently
      : { temperature: 0.2, thinkingConfig, responseMimeType: 'application/json', responseSchema: GUESS_SCHEMA },
  };
  // hybrid: PREFER_IN_CLOUD, so the SDK falls back to Gemini Nano on this device when the cloud can't answer.
  // Safe ONLY because this request is clue TEXT (sentPrompt): no image, no region, no EXIF, no location.
  const model = opts.hybrid
    ? getGenerativeModel(
        ai,
        {
          mode: InferenceMode.PREFER_IN_CLOUD,
          inCloudParams,
          onDeviceParams: {
            createOptions: { expectedInputs: [{ type: 'text', languages: ['en'] }], expectedOutputs: [{ type: 'text', languages: ['en'] }] },
            promptOptions: { responseConstraint: GUESS_JSON_SCHEMA },
          },
        },
        requestOptions,
      )
    : getGenerativeModel(ai, { mode: InferenceMode.ONLY_IN_CLOUD, inCloudParams }, requestOptions);

  const t0 = performance.now();
  const result = await model.generateContent(sentPrompt);
  const latencyMs = Math.round(performance.now() - t0);
  const raw = result.response.text();
  const { guess, error } = parseGuess(raw);
  const chunks = result.response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const groundingSources = chunks.flatMap((c) => [
    ...(c.maps ? [{ kind: 'maps' as const, title: c.maps.title, uri: c.maps.uri }] : []),
    ...(c.web ? [{ kind: 'web' as const, title: c.web.title, uri: c.web.uri }] : []),
  ]);
  return {
    guess,
    parseError: error,
    raw,
    sentPrompt,
    grounding: cfg.grounding,
    model: cfg.model,
    thinking: cfg.thinking,
    inferenceSource: result.response.inferenceSource,
    latencyMs,
    groundingSources,
  };
}
