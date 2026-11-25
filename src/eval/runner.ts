/**
 * EVAL-ONLY in-browser runner: runs the full evaluation inside any Gemini-Nano-enabled Chrome.
 * Photos and results go through the dev-only Vite plugin (scripts/vite-eval-plugin.ts).
 *
 * Every photo is split into 6 steps. The result is saved to results/eval-raw.json after EACH step,
 * and a re-run skips steps that already have data, so a reload or crash loses at most one step.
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
// Free tier has per-model daily quotas: fall back to the next model when one is used up.
export const ATTACKER_MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-3.8-flash'];
export const GRADER_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite'];
export const GRADER_MODEL = GRADER_MODELS[0];

/** 10 representative photos (mixed difficulty, e01 skipped) for a ~10–15 min verdict. */
export const QUICK_SET = ['e02', 'e06', 'e07', 'e12', 'e13', 'e14', 'e16', 'e19', 'e22', 'e28'];

export const ON_DEVICE_TIMEOUT_MS = 90_000;
export const CLOUD_TIMEOUT_MS = 60_000;

const STEPS = ['full', 'tiles', 'attackFull', 'attackMerged', 'gradeFull', 'gradeTiles'] as const;
type Step = (typeof STEPS)[number];

type Rec = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

// ---- free tier: 5 req/min per model → stay at ≤4 ----
const calls = new Map<string, number[]>();
const exhausted = new Set<string>();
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

function withTimeout<T>(p: Promise<T>, ms: number, what: string): Promise<T> {
  let id: ReturnType<typeof setTimeout>;
  return Promise.race([
    p,
    new Promise<never>((_, rej) => (id = setTimeout(() => rej(new Error(`${what} timed out after ${ms / 1000} s`)), ms))),
  ]).finally(() => clearTimeout(id));
}

/** Try each model in order. 429 twice → model treated as used up for this session. 5xx/timeout → one retry, then next model. */
async function cloudCall<T>(models: string[], fn: (model: string) => Promise<T>, log: (m: string) => void): Promise<{ value: T; model: string }> {
  let last: unknown;
  for (const model of models) {
    if (exhausted.has(model)) continue;
    for (let attempt = 0; attempt < 2; attempt++) {
      await throttle(model);
      try {
        return { value: await fn(model), model };
      } catch (e) {
        last = e;
        const msg = String((e as Error)?.message ?? e);
        const quota = /429|quota|RESOURCE_EXHAUSTED/i.test(msg);
        const transient = /50\d|overloaded|UNAVAILABLE|high demand|Deadline|timed out|Timeout/i.test(msg);
        if (!quota && !transient) throw e;
        if (quota && (attempt === 1 || /per ?day|daily/i.test(msg))) {
          exhausted.add(model);
          log(`  ${model}: quota used up, switching model`);
          break;
        }
        log(`  ${model}: ${quota ? 'rate-limited' : 'busy/timeout'}, retrying in ${quota ? 20 : 8} s`);
        await sleep(quota ? 20_000 : 8_000);
      }
    }
  }
  throw last ?? new Error('all cloud models used up');
}

async function photo(id: string): Promise<{ b64: string; file: File }> {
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
    parseErrorKinds: run.calls.map((c) => c.parseError).filter(Boolean),
    netwatchNetwork: run.outgoingRequests,
    netwatchLocal: run.localFetches.length,
    cdpNetwork: [] as string[], // filled by scripts/eval.mjs when driven over CDP
    textMatch: matchVisibleText(item.visibleText ?? [], run.clues),
    keyMatch: matchVisibleText(item.keyText ?? [], run.clues),
  };
}

const has = (r: Rec, s: Step) =>
  s === 'gradeFull' ? !!r.full?.cloudGrade : s === 'gradeTiles' ? !!r.tiles?.cloudGrade : !!r[s];
export const isComplete = (r: Rec | undefined) => !!r && STEPS.every((s) => has(r, s));
export const stepsDone = (r: Rec | undefined) => (r ? STEPS.filter((s) => has(r, s)).length : 0);

async function save(id: string, rec: Rec) {
  await fetch('/__eval/result', { method: 'POST', body: JSON.stringify({ id, result: rec }) });
}

export async function runItem(item: EvalItem, prev: Rec | undefined, force: boolean, log: (m: string) => void): Promise<Rec> {
  // Keep earlier data; drop the old whole-photo error flag (errors are now per step).
  const rec: Rec = force || !prev ? {} : { ...prev };
  delete rec.error;
  Object.assign(rec, { id: item.id, stratum: item.stratum, country: item.country, ranAt: new Date().toISOString(), runner: 'page' });
  rec.stepErrors = {};
  const t0 = Date.now();
  let pic: { b64: string; file: File };
  try {
    pic = await photo(item.id);
  } catch (e) {
    rec.error = `photo fetch failed: ${(e as Error).message}`;
    await save(item.id, rec);
    return rec;
  }
  for (const step of STEPS) {
    if (has(rec, step)) continue;
    try {
      if (step === 'full' || step === 'tiles') {
        // The photo fetch above is a same-origin dev request and happens BEFORE the netwatch window.
        console.info(`[eval-extract-start] ${item.id} ${step}`);
        try {
          rec[step] = summarize(await withTimeout(extract(pic.file, step), ON_DEVICE_TIMEOUT_MS, `on-device ${step}`), item);
        } finally {
          console.info(`[eval-extract-end] ${item.id} ${step}`);
        }
      } else if (step === 'attackFull' || step === 'attackMerged') {
        const fullClues: Clue[] = rec.full?.clues ?? [];
        const clues = step === 'attackFull' ? fullClues : mergeClues([fullClues, rec.tiles?.clues ?? []]);
        if (step === 'attackMerged' && !(rec.full && rec.tiles)) throw new Error('needs full + tiles');
        if (!rec.full) throw new Error('needs full');
        const { value: a, model } = await cloudCall(
          ATTACKER_MODELS,
          (m) => {
            setAttackerOverride({ ...ATTACKER, model: m });
            return runAttacker(clues, { timeout: CLOUD_TIMEOUT_MS });
          },
          log,
        );
        const g = a.guess;
        rec[step] = {
          model,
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
      } else {
        const target = step === 'gradeFull' ? rec.full : rec.tiles;
        if (!target) throw new Error('nothing to grade');
        const { value, model } = await cloudCall(GRADER_MODELS, (m) => cloudGrade(pic.b64, target.clues, m, CLOUD_TIMEOUT_MS), log);
        target.cloudGrade = { ...value, model };
      }
    } catch (e) {
      rec.stepErrors[step] = String((e as Error)?.message ?? e).slice(0, 1500);
      log(`  ${step} failed: ${rec.stepErrors[step].slice(0, 160)}`);
    }
    if (step === 'tiles' && rec.full && rec.tiles) {
      const merged = mergeClues([rec.full.clues, rec.tiles.clues]);
      rec.merged = {
        clues: merged,
        textMatch: matchVisibleText(item.visibleText ?? [], merged),
        keyMatch: matchVisibleText(item.keyText ?? [], merged),
      };
    }
    rec.wallMs = (prev?.wallMs && !force ? prev.wallMs : 0) + (Date.now() - t0);
    await save(item.id, rec); // persist after every step
  }
  return rec;
}

export async function loadState(): Promise<{ dataset: EvalItem[]; done: Record<string, Rec> }> {
  const dataset: EvalItem[] = await (await fetch('/__eval/dataset')).json();
  const done: Record<string, Rec> = await (await fetch('/__eval/results')).json();
  return { dataset, done };
}

export async function runAll(opts: { force?: boolean; only?: string[] }, log: (m: string) => void) {
  const { dataset, done } = await loadState();
  const todo = dataset.filter((d) => (!opts.only || opts.only.includes(d.id)) && (opts.force || !isComplete(done[d.id])));
  log(
    `Eval: ${todo.length} photo(s) to run (finished steps are kept and skipped). ` +
      `Timeouts: on-device ${ON_DEVICE_TIMEOUT_MS / 1000} s, cloud ${CLOUD_TIMEOUT_MS / 1000} s.`,
  );
  for (const [i, item] of todo.entries()) {
    log(`[${i + 1}/${todo.length}] ${item.id} (${item.stratum}, ${item.country}) — ${stepsDone(done[item.id])}/6 steps already saved…`);
    const o = await runItem(item, done[item.id], !!opts.force, log);
    if (o.error) {
      log(`  ERROR ${o.error}`);
      continue;
    }
    const t = (m: string) => (o[m] ? `${o[m].textMatch.found}/${o[m].textMatch.reference}` : '–');
    const s = (m: string) => (o[m] ? `${(o[m].totalMs / 1000).toFixed(1)} s` : '–');
    const net = (o.full?.netwatchNetwork?.length ?? 0) + (o.tiles?.netwatchNetwork?.length ?? 0);
    log(
      `  saved ${stepsDone(o)}/6 steps · text full ${t('full')}, tiles ${t('tiles')} · ${s('full')} / ${s('tiles')} · ` +
        `attacker ${o.attackMerged?.precision ?? '–'} ${o.attackMerged?.distanceM ?? '–'} m · network ${net}`,
    );
  }
  log('DONE. Tell Claude "eval done".');
}
