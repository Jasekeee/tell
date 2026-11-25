/**
 * EVAL-ONLY: the 16-call "with / without Google Maps" test (results/maps-estimate.md §5).
 * Loaded by maps-test.html on the dev server only, driven by scripts/maps-test.mjs over CDP.
 *
 * For 8 public Wikimedia Commons eval photos it re-runs the PRODUCT attacker (src/attack.ts) twice
 * on the SAVED on-device clues (full + tiles merged, from results/eval-raw.json): once without
 * grounding, once with Grounding with Google Maps. No photo is read or sent; the attacker gets the
 * same clue text the app would send. The distance is measured here against the photo's known camera
 * position, exactly like the app does with EXIF GPS.
 */
import { mergeClues, type Clue } from '../extract';
import { runAttacker } from '../attack';
import { setAttackerOverride } from '../config';
import { haversineMeters } from '../geo';
import { installNetWatch, requestLog } from '../netwatch';

if (!import.meta.env.DEV) throw new Error('maps test page is dev-only');
installNetWatch();

/** Picks and reasons: results/maps-estimate.md §5. */
export const MAPS_SET = ['e20', 'e14', 'e09', 'e12', 'e13', 'e11', 'e06', 'e22'] as const;
export const MODEL = 'gemini-4-hydrogen';
type Mode = 'none' | 'googleMaps';

export interface MapsCall {
  id: string;
  mode: Mode;
  model: string;
  cluesSent: number;
  ok: boolean;
  error?: string;
  latencyMs?: number;
  inferenceSource?: string;
  claimedPrecision?: string;
  claimedRadiusM?: number;
  guessed?: boolean;
  /** Measured against the photo's real camera position (public Commons coordinates). */
  distanceM?: number | null;
  /** Grounding with Google Maps actually returned sources (= Maps was called and used). */
  mapsSources?: number;
  sourceTitles?: string[];
  parseError?: string;
  /** Requests that left the page during this call (AI Logic + App Check only expected). */
  requests?: string[];
  dryPrompt?: string;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function load() {
  const [dataset, raw] = await Promise.all([
    fetch('/__eval/dataset').then((r) => r.json() as Promise<{ id: string; lat: number; lng: number }[]>),
    fetch('/__eval/results').then((r) => r.json() as Promise<Record<string, { full?: { clues: Clue[] }; tiles?: { clues: Clue[] } }>>),
  ]);
  return { dataset, raw };
}

async function one(id: string, mode: Mode, clues: Clue[], at: { lat: number; lng: number }, dry: boolean): Promise<MapsCall> {
  const base: MapsCall = { id, mode, model: MODEL, cluesSent: clues.length, ok: false };
  if (dry) {
    const { buildPrompt } = await import('../attack');
    return { ...base, ok: true, dryPrompt: buildPrompt(clues, mode !== 'none') };
  }
  const logStart = requestLog().length;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await runAttacker(clues, { timeout: 90_000 }, MODEL, { grounding: mode });
      const g = r.guess;
      const guessed = g?.guessLat != null && g?.guessLng != null;
      return {
        ...base,
        ok: !!g,
        latencyMs: r.latencyMs,
        inferenceSource: r.inferenceSource,
        claimedPrecision: g?.precision,
        claimedRadiusM: g?.radiusMeters,
        guessed,
        distanceM: guessed ? Math.round(haversineMeters(at, { lat: g!.guessLat!, lng: g!.guessLng! })) : null,
        mapsSources: r.groundingSources.filter((s) => s.kind === 'maps').length,
        sourceTitles: r.groundingSources.map((s) => s.title ?? '').slice(0, 8),
        parseError: r.parseError,
        requests: requestLog().slice(logStart).filter((x) => x.kind === 'network').map((x) => x.url.split('?')[0]),
      };
    } catch (e) {
      const msg = (e as Error).message ?? String(e);
      // A rate limit or a busy model: wait once and retry. Anything else is recorded as is.
      if (attempt === 0 && /429|RESOURCE_EXHAUSTED|50\d|unavailable|high demand|deadline/i.test(msg)) {
        await sleep(/429|RESOURCE/i.test(msg) ? 61_000 : 5_000);
        continue;
      }
      return { ...base, error: msg.slice(0, 400) };
    }
  }
  return { ...base, error: 'retry failed' };
}

/** Called by scripts/maps-test.mjs. Order: for each photo, without Maps first, then with Maps. */
async function run(opts: { only?: string[]; modes?: Mode[]; dry?: boolean } = {}): Promise<MapsCall[]> {
  setAttackerOverride({ model: MODEL, thinking: 'LOW' });
  const { dataset, raw } = await load();
  const ids = opts.only?.length ? opts.only : [...MAPS_SET];
  const modes = opts.modes?.length ? opts.modes : (['none', 'googleMaps'] as Mode[]);
  const out: MapsCall[] = [];
  for (const id of ids) {
    const item = dataset.find((d) => d.id === id);
    const rec = raw[id];
    if (!item || !rec?.full || !rec?.tiles) {
      for (const mode of modes) out.push({ id, mode, model: MODEL, cluesSent: 0, ok: false, error: 'no saved on-device clues for this photo' });
      continue;
    }
    const clues = mergeClues([rec.full.clues, rec.tiles.clues]);
    for (const mode of modes) {
      const c = await one(id, mode, clues, item, !!opts.dry);
      out.push(c);
      console.info('[maps]', JSON.stringify({ id, mode, ok: c.ok, distanceM: c.distanceM, maps: c.mapsSources, ms: c.latencyMs, error: c.error }));
    }
  }
  return out;
}

(window as unknown as { __mapsTest: typeof run }).__mapsTest = run;
document.body.dataset.ready = '1';
