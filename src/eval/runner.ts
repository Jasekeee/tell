/**
 * EVAL-ONLY in-browser runner: runs the full evaluation inside any Gemini-Nano-enabled Chrome.
 * Photos and results go through the dev-only Vite plugin (scripts/vite-eval-plugin.ts).
 */
import { extract, mergeClues, type Clue, type ExtractionRun } from '../extract';
import { runAttacker } from '../attack';
import { setAttackerOverride, type AttackerConfig } from '../config';
import { haversineMeters } from '../geo';
import { matchVisibleText } from './grade';
import { cloudGrade } from './cloudGrade';

export interface EvalItem {
  id: string;
  stratum: string;
  country: string;
  lat: number;
  lng: number;
  visibleText: string[];
  keyText?: string[];
}

export const ATTACKER: Partial<AttackerConfig> = { model: 'gemini-4-hydrogen', grounding: 'none', thinking: 'LOW' };
export const GRADER_MODEL = 'gemini-3.8-flash'; // separate free-tier quota from the attacker

// ---- free tier: 5 req/min per model → stay at ≤4 ----
const calls = new Map<string, number[]>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function throttle(model: string, perMin = 4) {
  for (;;) {
    const recent = (calls.get(model) ?? []).filter((t) => Date.now() - t < 61_000);
    if (recent.length < perMin) {
      calls.set(model, [...recent, Date.now()]);
      return;
    }
    await sleep(61_000 - (Date.now() - recent[0]) + 250);
  }
}
async function withRetry<T>(model: string, fn: () => Promise<T>, log: (m: string) => void): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    await throttle(model);
    try {
      return await fn();
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      if (/429|quota|RESOURCE_EXHAUSTED|503|overloaded|UNAVAILABLE/i.test(msg) && attempt < 4) {
        log(`  ${model}: rate-limited/overloaded, waiting 40 s (attempt ${attempt + 1})`);
        await sleep(40_000);
        continue;
      }
      throw e;
    }
  }
}

async function photoB64(id: string): Promise<{ b64: string; file: File }> {
  const blob = await (await fetch(`/__eval/photo/${id}`)).blob();
  const file = new File([blob], `${id}.jpg`, { type: 'image/jpeg' });
  const b64 = await new Promise<string>((res) => {
    const r = new FileReader();
    r.onloadend = () => res(String(r.result).split(',')[1]);
    r.readAsDataURL(blob);
  });
  return { b64, file };
}

function summarize(run: ExtractionRun, item: EvalItem) {
  return {
    clues: run.clues,
    totalMs: run.totalMs,
    perCallMs: run.calls.map((c) => c.latencyMs),
    inferenceSources: [...new Set(run.calls.map((c) => c.inferenceSource))],
    parseErrors: run.calls.filter((c) => c.parseError).length,
    netwatchNetwork: run.outgoingRequests,
    netwatchLocal: run.localFetches.length,
    cdpNetwork: [] as string[], // filled by scripts/eval.mjs when driven over CDP
    textMatch: matchVisibleText(item.visibleText ?? [], run.clues),
    keyMatch: matchVisibleText(item.keyText ?? [], run.clues),
  };
}

export async function runItem(item: EvalItem, log: (m: string) => void) {
  const t0 = Date.now();
  const out: Record<string, unknown> = { id: item.id, stratum: item.stratum, country: item.country, ranAt: new Date().toISOString(), runner: 'page' };
  try {
    const { b64, file } = await photoB64(item.id);
    // NOTE: the photo fetch above is a same-origin dev request and happens BEFORE the netwatch window.
    // Console markers let scripts/eval.mjs attribute CDP-observed requests to extraction windows.
    const ex = async (mode: 'full' | 'tiles') => {
      console.info(`[eval-extract-start] ${item.id} ${mode}`);
      try {
        return summarize(await extract(file, mode), item);
      } finally {
        console.info(`[eval-extract-end] ${item.id} ${mode}`);
      }
    };
    const full = await ex('full');
    const tiles = await ex('tiles');
    out.full = full;
    out.tiles = tiles;
    const merged = mergeClues([full.clues, tiles.clues]);
    out.merged = {
      clues: merged,
      textMatch: matchVisibleText(item.visibleText ?? [], merged),
      keyMatch: matchVisibleText(item.keyText ?? [], merged),
    };
    for (const [key, clues] of [['attackFull', full.clues], ['attackMerged', merged]] as [string, Clue[]][]) {
      setAttackerOverride(ATTACKER);
      const a = await withRetry(ATTACKER.model!, () => runAttacker(clues), log);
      const g = a.guess;
      out[key] = {
        precision: g?.precision ?? 'parse-error',
        radiusMeters: g?.radiusMeters ?? null,
        // guessed coordinates are used here and discarded, never stored
        distanceM:
          g && g.guessLat != null && g.guessLng != null
            ? Math.round(haversineMeters(item, { lat: g.guessLat, lng: g.guessLng }))
            : null,
        latencyMs: a.latencyMs,
        cluesSent: clues.length,
        inferenceSource: a.inferenceSource,
      };
    }
    for (const [mode, x] of [['full', full], ['tiles', tiles]] as const) {
      (x as Record<string, unknown>).cloudGrade = await withRetry(GRADER_MODEL, () => cloudGrade(b64, x.clues, GRADER_MODEL), log);
      void mode;
    }
  } catch (e) {
    out.error = String((e as Error)?.message ?? e).slice(0, 400);
  }
  out.wallMs = Date.now() - t0;
  await fetch('/__eval/result', { method: 'POST', body: JSON.stringify({ id: item.id, result: out }) });
  return out;
}

export async function runAll(opts: { force?: boolean; only?: string[] }, log: (m: string) => void) {
  const dataset: EvalItem[] = await (await fetch('/__eval/dataset')).json();
  const done: Record<string, { error?: string }> = await (await fetch('/__eval/results')).json();
  const todo = dataset.filter((d) => (!opts.only || opts.only.includes(d.id)) && (opts.force || !done[d.id] || done[d.id].error));
  log(`Eval: ${todo.length} of ${dataset.length} photo(s) to run. Attacker ${ATTACKER.model}/${ATTACKER.grounding}/${ATTACKER.thinking}, grader ${GRADER_MODEL}.`);
  for (const [i, item] of todo.entries()) {
    log(`[${i + 1}/${todo.length}] ${item.id} (${item.stratum}, ${item.country})…`);
    const o = (await runItem(item, log)) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    if (o.error) log(`  ERROR ${o.error}`);
    else
      log(
        `  text full ${o.full.textMatch.found}/${o.full.textMatch.reference}, tiles ${o.tiles.textMatch.found}/${o.tiles.textMatch.reference} · ` +
          `${(o.full.totalMs / 1000).toFixed(1)} s / ${(o.tiles.totalMs / 1000).toFixed(1)} s · attacker ${o.attackMerged.precision} ` +
          `${o.attackMerged.distanceM ?? '–'} m · network ${o.full.netwatchNetwork.length + o.tiles.netwatchNetwork.length}`,
      );
  }
  log('DONE. Now run: npm run report');
}
