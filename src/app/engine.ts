/**
 * The Tell pipeline.
 *
 *   whole photo (on device) ──► stranger test #1 (cloud, clue TEXT only) ─┐
 *            └──► 4 closer looks (on device, runs at the same time) ──────┤
 *                       new strong clues? ──yes──► stranger test #2 ──────┴─► result
 *
 * Privacy invariants enforced here:
 * - Pixels are only ever handed to ONLY_ON_DEVICE extraction (src/extract.ts).
 * - The cloud gets buildPrompt(clues): type + text. Never the image, a region, EXIF or coordinates.
 * - The attacker's guessed coordinates are used once, here, to measure the distance against the
 *   photo's own GPS, then dropped. They are never stored in state or rendered.
 * - Every request that leaves the page is logged (netwatch) so the proof page can show it.
 */
import { extract, mergeClues, type CallResult, type Clue } from '../extract';
import { buildPrompt, dedupeLines, isRealGuess, looksLikeCoordinates, runAttacker, sendableClues, type Precision } from '../attack';
import { getAttackerConfig } from '../config';
import { haversineMeters } from '../geo';
import type { Gps } from '../exif';
import { requestLog, type LoggedRequest } from '../netwatch';
import { settings } from './settings';
import { groundingFor, mapsAnswerFor, type MapsAnswer } from './maps';

// ---------- dev switches (stripped from production builds) ----------
const qs = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
/** DEV default: no live cloud calls; use recorded real attacker results. `?live=1` for real calls. */
export const FIXTURE_ATTACKER = import.meta.env.DEV && qs.get('live') !== '1';
/** DEV only: `?device=mock` replays recorded on-device clues (for browsers without Gemini Nano). */
export const MOCK_DEVICE = import.meta.env.DEV && qs.get('device') === 'mock';

// ---------- types ----------
export type StepStatus = 'waiting' | 'running' | 'done' | 'skipped' | 'error';
export interface Step {
  /** load = the sample photo downloading from this site, before any reading (shown at once on a slow connection) */
  id: 'load' | 'full' | 'tiles' | 'attack1' | 'attack2';
  what: string;
  where: 'device' | 'cloud';
  status: StepStatus;
  source?: string; // the SDK's real inferenceSource ("on_device" / "in_cloud"), or "fixture"/"mock" in dev
  model?: string;
  ms?: number;
  t0?: number;
  t1?: number;
  note?: string;
  progress?: { done: number; total: number };
  /** a stranger step: every try of its fallback chain, in order (kept per step, so a re-test never hides the first test's tries) */
  attempts?: StrangerAttempt[];
}

export interface Attack {
  /** The stranger's OWN claim. Never drives the UI: shown only on the proof page as "the stranger thought…". */
  claimedPrecision: Precision;
  claimedRadiusM: number;
  /**
   * Measured ON THIS DEVICE: distance between the stranger's best guess and where the photo was
   * taken (its GPS). This, not the claim, is what the result screens show. Null without GPS.
   */
  distanceM: number | null;
  /** The photo has GPS, so the device could check. */
  gpsKnown: boolean;
  /** The stranger gave coordinates at all. With GPS and no guess, that's the best outcome. */
  guessed: boolean;
  reasoning: { clue: string; inference: string }[];
  model: string;
  latencyMs: number;
  inferenceSource: string;
  sentPrompt: string;
  cluesSent: Clue[];
  origin: 'live' | 'fixture' | 'synthetic';
  /** Grounding actually used for this call. */
  grounding: 'none' | 'googleMaps';
  /** Maps place name + sources, only for photos with GPS and a Maps-grounded call (src/app/maps.ts). */
  maps: MapsAnswer | null;
  /** True only when every attempt was made while offline, so the clue text provably never left. */
  sentNothing?: boolean;
  /** No line of text was left to send, so no stranger was asked at all (nothingToSend). */
  nothingToSend?: boolean;
  /** The stranger was not asked at all, and why (skippedAttack). Nothing was sent. */
  skipped?: 'nothing_to_send' | 'no_gps';
  /** Every try in the fallback chain, in order (live calls only). The last one is the answer shown. */
  attempts?: StrangerAttempt[];
  /** Wall time of the whole chain, all tries and waits included (latencyMs is only the answering try). */
  totalMs?: number;
}

export interface Analysis {
  phase: 'before' | 'after';
  /**
   * Part of the reading failed: the closer look threw, or any part (whole photo or a tile) came back unusable
   * (context overflow, unreadable JSON), which extract.ts reports as zero clues. A partial read is never safe.
   */
  incomplete?: boolean;
  /** Which parts failed ("full", "tile r0c1", … or "tiles" when the closer look threw). */
  failedParts?: string[];
  /** Clues kept off the cloud because they spell out a location (coordinates). Never safe while any remain. */
  withheld?: number;
  clues: Clue[]; // merged, strongest first
  attack: Attack;
  steps: Step[];
  /** Requests that left the page while the photo was being read, other than the stranger test's own. */
  readingRequests: LoggedRequest[];
  /** The stranger test's own requests (AI Logic + App Check). */
  cloudRequests: LoggedRequest[];
  imageDataInAnyRequest: boolean;
  totalMs: number;
  /**
   * Stranger test #2 (with the closer look's clues) fell back to the on-device stranger while #1 had a cloud answer.
   * `attack` is then #1 (an on-device answer never replaces a cloud one); this records #2 for the proof page,
   * including the text that may have reached the cloud before the fallback.
   */
  retestFellBack?: { inferenceSource: string; model: string; cluesSent: Clue[]; sentPrompt: string; sentNothing: boolean };
}

/**
 * The stranger "answer" when no line of text is left to send: no call is made, so there is no guess, and with GPS
 * that measures as "no guess". inferenceSource is "none" (neither cloud nor device: nobody was asked), so the UI
 * never treats it as the weaker on-device stranger, and `nothingToSend` lets it say why.
 */
export function nothingToSend(input: Pick<PhotoInput, 'gps'>): Attack {
  return skippedAttack(input, 'nothing_to_send');
}
/**
 * No stranger asked, nothing sent. `skipped` says why: "nothing_to_send" (no line of text left) or "no_gps" (the photo
 * has no location data, so the device couldn't measure the guess and nothing would be shown: CLAUDE.md never shows the
 * stranger's own claim as the result). inferenceSource "none": neither cloud nor device.
 */
export function skippedAttack(input: Pick<PhotoInput, 'gps'>, why: 'nothing_to_send' | 'no_gps'): Attack {
  return {
    claimedPrecision: 'none', claimedRadiusM: 0, distanceM: null, gpsKnown: input.gps != null, guessed: false, reasoning: [],
    model: why === 'no_gps' ? 'none (no location data)' : 'none (nothing to send)', latencyMs: 0, inferenceSource: 'none', sentPrompt: '',
    cluesSent: [], origin: 'live', grounding: 'none', maps: null, sentNothing: true, nothingToSend: why === 'nothing_to_send', skipped: why,
  };
}

/**
 * "Safe to post" after hiding: the device re-check finds no strong clue, the read was complete, no coordinates were
 * withheld, the answer is not the weaker on-device stranger, and the device MEASURED that the stranger can't get close
 * (GPS known and the guess far away or no guess). Without GPS it is never safe: Tell can't measure, so it says so.
 */
export function safeToPost(after: Analysis, remainingStrong: number): boolean {
  return remainingStrong === 0 && isFar(after.attack) === true && after.attack.inferenceSource !== 'on_device' && !after.incomplete && !after.withheld;
}

/** Which stranger answer to show after the re-test: an on-device answer never replaces an in-cloud one. */
export function keepCloudAnswer(first: Attack, second: Attack): Attack {
  return first.inferenceSource === 'in_cloud' && second.inferenceSource !== 'in_cloud' ? first : second;
}

export interface PhotoInput {
  file: File;
  gps: Gps | null;
  sampleId?: string;
}

export class LimitError extends Error {}
export class OfflineError extends Error {}
export class NoModelError extends Error {}

// ---------- clue strength ----------
export const STRONG_TYPES = new Set(['house_number', 'street_sign', 'shop_sign', 'school_crest', 'landmark', 'license_plate']);
// Coordinates printed on the photo are the strongest clue of all: they stay on the device (never sent), so the
// stranger can't use them, but the photo still gives the place away. They always count, and block "Safe to post".
/**
 * A number with one to three words, or one to three words with a number ("32 REVOLUČNÍ", "Rue du Port 205"): that is
 * a house number with its street, whatever type Nano gave it. 1-3 digits only, so a year ("Since 1932") is not.
 */
const HOUSE_LIKE = [
  /^\s*(№|no\.?|nr\.?|#)?\s*\d{1,3}\s?\p{L}?(\s*[/-]\s*\d{1,3}\p{L}?)?(\s+[\p{L}][\p{L}\p{M}.'’-]*){1,3}\s*$/iu,
  /^\s*([\p{L}][\p{L}\p{M}.'’-]*\s+){1,3}(№|no\.?|nr\.?|#)?\s*\d{1,3}\s?\p{L}?(\s*[/-]\s*\d{1,3}\p{L}?)?\s*$/iu,
];
/** The type a clue is shown as: Nano's type, except "other"/"landmark" text that reads as a house number + street. */
export function displayType(c: Pick<Clue, 'type' | 'text'>): Clue['type'] {
  return (c.type === 'other' || c.type === 'landmark') && HOUSE_LIKE.some((r) => r.test(c.text)) ? 'house_number' : c.type;
}
export const isStrong = (c: Clue) =>
  looksLikeCoordinates(c.text) || (STRONG_TYPES.has(displayType(c)) && c.confidence >= settings.strongMinConfidence && !/unreadable|illegible/i.test(c.text));
const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const tokens = (s: string) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** True if `c` says something the full-image pass did not already say. */
export function isNewClue(c: Clue, seen: Clue[]): boolean {
  const t = tokens(c.text);
  const joined = t.join('');
  return !seen.some((s) => {
    const st = tokens(s.text);
    const sj = st.join('');
    // short: every word already said, or the same characters split differently ("92 a" and "92a", QA Nov 28)
    if (joined.length < 4) return t.every((x) => st.includes(x)) || joined === sj;
    return sj.includes(joined) || (joined.includes(sj) && sj.length >= 4);
  });
}

// ---------- on-device reading ----------
let fixtures: Record<string, FixtureItem> | null = null;
interface FixtureAttack { precision: Precision; radiusMeters: number; distanceM: number | null; guessed?: boolean; latencyMs: number; cluesSent: number; model?: string }
interface FixtureItem { clues: { full: Clue[]; tiles: Clue[] }; extractMs: { full: number; tiles: number }; attackFull?: FixtureAttack; attackMerged?: FixtureAttack; afterHiding?: FixtureAttack }
async function loadFixtures() {
  if (import.meta.env.DEV && !fixtures) {
    const m = await import('./dev/fixtures.json');
    const extra = await import('./dev/sample-door.json');
    fixtures = { ...(m.default.items as unknown as Record<string, FixtureItem>), ...(extra.default.items as unknown as Record<string, FixtureItem>) };
  }
  return fixtures ?? {};
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function readOnDevice(
  input: PhotoInput,
  mode: 'full' | 'tiles',
  onPart: (call: CallResult, done: number, total: number) => void,
): Promise<{ clues: Clue[]; source: string; ms: number; failed: string[] }> {
  if (MOCK_DEVICE) {
    const fx = (await loadFixtures())[input.sampleId ?? ''];
    const clues = fx?.clues[mode] ?? [];
    const total = mode === 'full' ? 1 : 4;
    const per = (fx?.extractMs[mode] ?? 2000) / total;
    for (let i = 1; i <= total; i++) {
      await sleep(per);
      const part = mode === 'full' ? clues : clues.filter((c) => c.region.startsWith(`r${(i - 1) >> 1}c${(i - 1) & 1}/`));
      onPart({ label: mode, inferenceSource: 'mock', latencyMs: per, raw: '', clues: part, imageSize: '' }, i, total);
    }
    return { clues, source: 'mock', ms: fx?.extractMs[mode] ?? 2000, failed: [] };
  }
  const run = await extract(input.file, mode, onPart);
  const bad = run.calls.find((c) => c.inferenceSource !== 'on_device');
  if (bad) throw new Error(`Unexpected inferenceSource "${bad.inferenceSource}". Result discarded.`);
  // a part whose answer couldn't be used (output too long, unreadable JSON) read NOTHING, not "no clues"
  return { clues: run.clues, source: 'on_device', ms: run.totalMs, failed: failedParts(run.calls) };
}

/** Labels of the parts whose on-device answer failed (parseError: context overflow, unreadable or wrong JSON). */
export const failedParts = (calls: Pick<CallResult, 'label' | 'parseError'>[]): string[] => calls.filter((c) => c.parseError).map((c) => c.label);

// ---------- the stranger test ----------
const FALLBACK_MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-3.8-flash'];
const EXHAUSTED_KEY = 'tell-free-quota-used';
/** Free-tier daily quotas reset at midnight Pacific time. */
const quotaDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
function exhausted(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(EXHAUSTED_KEY) ?? '{}') as { day?: string; models?: string[] };
    return new Set(v.day === quotaDay() ? v.models : []);
  } catch {
    return new Set();
  }
}
function markExhausted(model: string) {
  const s = exhausted().add(model);
  localStorage.setItem(EXHAUSTED_KEY, JSON.stringify({ day: quotaDay(), models: [...s] }));
}
export const dailyLimitReached = () => modelChain().every((m) => exhausted().has(m));
function modelChain() {
  const first = getAttackerConfig().model;
  return [first, ...FALLBACK_MODELS.filter((m) => m !== first)];
}

const isNetworkError = (msg: string) => !navigator.onLine || /Failed to fetch|NetworkError|ERR_INTERNET/i.test(msg);
const isQuotaError = (msg: string) => /429|quota|RESOURCE_EXHAUSTED/i.test(msg);

/** One try of the stranger test in the fallback chain (Attack.attempts). */
export interface StrangerAttempt {
  model: string;
  /** cloud = ONLY_IN_CLOUD; hybrid = the last try, PREFER_IN_CLOUD (the SDK may fall back to the device). */
  mode: 'cloud' | 'hybrid';
  /** ok = answered; quota = 429/limit; blocked = App Check / permission refused; offline = no network; error = anything else. */
  status: 'ok' | 'error' | 'quota' | 'blocked' | 'offline' | 'timeout';
  ms: number;
  /** For ok: where it actually ran ("in_cloud" / "on_device"). */
  source?: string;
}
/** The SDK's own fetch timeout ("Timeout has expired."): the model hung, so waiting for it again would only repeat that. */
const TIMED_OUT = /timeout has expired|timed? ?out/i;

export function attemptStatus(msg: string): StrangerAttempt['status'] {
  if (isNetworkError(msg)) return 'offline';
  if (isQuotaError(msg)) return 'quota';
  if (/app ?check|appcheck|403|permission|forbidden|recaptcha|attestation/i.test(msg)) return 'blocked';
  if (TIMED_OUT.test(msg)) return 'timeout';
  return 'error';
}

/**
 * The stranger test, with Firebase AI Logic's hybrid routing.
 * 1. Cloud models first (ONLY_IN_CLOUD), across the free-tier fallback chain.
 * 2. The last attempt uses InferenceMode.PREFER_IN_CLOUD: if the cloud can't answer (offline, daily limit,
 *    App Check refused), the SDK itself falls back to Gemini Nano on this device. That fallback is safe here
 *    because this call carries clue TEXT only, never pixels. The photo path stays ONLY_ON_DEVICE.
 * The SDK's inferenceSource says where it actually ran, and the UI labels the result from that.
 */
async function liveAttack(clues: Clue[], gps: Gps | null): Promise<Attack> {
  let lastErr: Error | null = null;
  let triedOnline = false; // any attempt while online may have delivered the clue text, even if it then failed
  const chain = modelChain();
  const hybridModel = chain[chain.length - 1];
  // Maps grounding only for photos with GPS: grounded answers must show their sources, and those
  // point at the stranger's guess (anti-doxxing for other people's photos). Hard rule, see maps.ts.
  const grounding = groundingFor(getAttackerConfig().grounding, gps != null);
  const once = async (model: string, hybrid: boolean): Promise<Attack> => {
    // known offline: don't make the SDK wait 60 s for the cloud before its on-device fallback
    // a healthy cloud answer takes 6–13 s (thinking LOW); a hung request (Nov 29: one sat 60 s) moves on after 30 s
    const timeout = hybrid && !navigator.onLine ? 3_000 : 30_000;
    if (navigator.onLine) triedOnline = true;
    const r = await runAttacker(clues, { timeout }, model, { grounding, promptTemplate: settings.attackerPrompt || undefined, hybrid });
    if (!r.guess) throw new Error(`The stranger test answered in an unexpected format (${r.parseError ?? 'no JSON'}).`);
    const g = r.guess;
    const onDevice = r.inferenceSource === 'on_device';
    // NO GUESS (precision "none", no coordinates, or 0,0) is never measured as a distance (parseGuess drops them too)
    const real = isRealGuess(g.precision, g.guessLat, g.guessLng);
    const distanceM = gps && real ? Math.round(haversineMeters(gps, { lat: g.guessLat!, lng: g.guessLng! })) : null;
    // From here on the guessed coordinates are gone: only the distance and the level remain.
    return {
      gpsKnown: gps != null,
      // a guess = real coordinates AND a precision other than "none" (QA Nov 28: "none" with 0,0 showed 5728 km)
      guessed: real,
      claimedPrecision: g.precision,
      claimedRadiusM: g.radiusMeters,
      distanceM,
      reasoning: gps ? g.reasoning : [],
      model: onDevice ? 'Gemini Nano (in Chrome)' : r.model,
      latencyMs: r.latencyMs,
      inferenceSource: r.inferenceSource ?? 'unknown',
      sentPrompt: r.sentPrompt,
      cluesSent: clues,
      origin: 'live',
      grounding: !onDevice && r.grounding === 'googleMaps' ? 'googleMaps' : 'none',
      maps: onDevice ? null : mapsAnswerFor(r, gps != null),
      sentNothing: onDevice && !triedOnline,
    };
  };

  // every attempt, for the proof page: which model, how it ended, how long it took (the shown latency is only the last)
  const attempts: StrangerAttempt[] = [];
  const T0 = performance.now();
  const timed = async (model: string, hybrid: boolean): Promise<Attack> => {
    const t = performance.now();
    try {
      const a = await once(model, hybrid);
      attempts.push({ model: a.model, mode: hybrid ? 'hybrid' : 'cloud', status: 'ok', ms: Math.round(performance.now() - t), source: a.inferenceSource });
      return { ...a, attempts: [...attempts], totalMs: Math.round(performance.now() - T0) };
    } catch (e) {
      attempts.push({ model, mode: hybrid ? 'hybrid' : 'cloud', status: attemptStatus((e as Error).message ?? String(e)), ms: Math.round(performance.now() - t) });
      throw e;
    }
  };

  if (navigator.onLine) {
    for (const model of chain.slice(0, -1)) {
      if (exhausted().has(model)) continue;
      let next = false;
      for (let attempt = 0; attempt < 2 && !next; attempt++) {
        try {
          return await timed(model, false);
        } catch (e) {
          const msg = (e as Error).message ?? String(e);
          lastErr = e as Error;
          if (isNetworkError(msg)) break; // straight to the hybrid attempt
          if (isQuotaError(msg)) {
            if (/per ?day|PerDay|daily/i.test(msg)) markExhausted(model);
            next = true; // next model
          } else if (TIMED_OUT.test(msg)) {
            next = true; // hung (Nov 29: twice in a row on the same model): the next model, no second wait
          } else if (/50\d|deadline|unavailable|high demand/i.test(msg) && attempt === 0) {
            await sleep(3000); // one retry on the same model
          } else next = true;
        }
      }
      if (lastErr && isNetworkError(lastErr.message)) break;
    }
  }
  // Last attempt: PREFER_IN_CLOUD. The SDK tries the cloud, then falls back to the on-device model by itself.
  try {
    return await timed(hybridModel, true);
  } catch (e) {
    const msg = (e as Error).message ?? String(e);
    lastErr = e as Error;
    if (isNetworkError(msg)) throw new OfflineError(msg);
    if (isQuotaError(msg) && /per ?day|PerDay|daily/i.test(msg)) markExhausted(hybridModel);
  }
  if (dailyLimitReached() || isQuotaError(lastErr?.message ?? '')) throw new LimitError(lastErr?.message ?? 'limit');
  throw lastErr ?? new Error('The stranger test failed.');
}

async function fixtureAttack(clues: Clue[], input: PhotoInput, which: 'attackFull' | 'attackMerged', phase: 'before' | 'after'): Promise<Attack> {
  const fx = (await loadFixtures())[input.sampleId ?? ''];
  // after hiding: the one recorded real re-check (only meaningful for its sample; it says so on screen)
  const rec = phase === 'before' ? fx?.[which] : fx?.afterHiding;
  await sleep(rec ? Math.min(rec.latencyMs, 2500) : 1500);
  const base = { reasoning: [], sentPrompt: buildPrompt(clues, false, settings.attackerPrompt || undefined), cluesSent: clues, inferenceSource: 'fixture', gpsKnown: input.gps != null, guessed: true, grounding: 'none' as const, maps: null };
  if (rec) {
    return { ...base, guessed: rec.guessed ?? true, claimedPrecision: rec.precision, claimedRadiusM: rec.radiusMeters, distanceM: input.gps ? rec.distanceM : null, model: rec.model ?? 'gemini-4-hydrogen', latencyMs: rec.latencyMs, origin: 'fixture' };
  }
  // No recorded result (any re-check after hiding, or a photo that isn't a sample). DEV only, and the
  // UI shows a loud "test data" banner for it. Never a number that could pass as real.
  const strong = clues.filter(isStrong).length;
  return { ...base, claimedPrecision: strong ? 'street' : 'city', claimedRadiusM: strong ? 500 : 15_000, distanceM: input.gps ? (strong ? 400 : 15_000) : null, model: 'none (test data)', latencyMs: 0, origin: 'synthetic' };
}

// ---------- orchestration ----------
const CLOUD_HOSTS = /firebasevertexai\.googleapis\.com|firebaseappcheck\.googleapis\.com|content-firebaseappcheck|recaptcha/i;
const IMAGE_DATA = /inlineData|"data"\s*:\s*"\/9j\/|iVBORw0KGgo/;

export async function analyze(input: PhotoInput, phase: 'before' | 'after', onUpdate: (steps: Step[], clues: Clue[]) => void): Promise<Analysis> {
  const T0 = performance.now();
  const logStart = requestLog().length;
  const steps: Step[] = [
    { id: 'full', what: 'Reading the whole photo', where: 'device', status: 'waiting' },
    { id: 'tiles', what: 'Looking closer at 4 parts', where: 'device', status: 'waiting' },
    { id: 'attack1', what: 'Stranger test', where: 'cloud', status: 'waiting' },
    { id: 'attack2', what: 'Stranger test with the closer look', where: 'cloud', status: 'waiting' },
  ];
  let found: Clue[] = [];
  const emit = () => onUpdate(steps.map((s) => ({ ...s })), found);
  const start = (s: Step) => Object.assign(s, { status: 'running', t0: performance.now() });
  const finish = (s: Step, patch: Partial<Step>) => Object.assign(s, { status: 'done', t1: performance.now(), ...patch }, { ms: patch.ms ?? Math.round(performance.now() - (s.t0 ?? 0)) });

  const [sFull, sTiles, sA1, sA2] = steps;
  const attack = (all: Clue[], s: Step, which: 'attackFull' | 'attackMerged'): Promise<Attack> => {
    const clues = dedupeLines(sendableClues(all)); // coordinates printed in the photo stay on the device; one line per thing said
    start(s);
    if (!input.gps || !clues.length) {
      // no location data: the device can't measure the guess, and the stranger's own claim is never shown as the
      // result, so the call would buy nothing on screen: nothing leaves the device.
      // nothing readable left: don't spend a (daily-limited) call on "(no clues)".
      const a = skippedAttack(input, !input.gps ? 'no_gps' : 'nothing_to_send');
      const note = a.skipped === 'no_gps' ? 'No location data, so nothing was sent and nothing could be measured' : 'Nothing readable was left, so nothing was sent';
      finish(s, { source: a.inferenceSource, model: a.model, ms: 0, note });
      emit();
      return Promise.resolve(a);
    }
    s.note = `${clues.length} line${clues.length === 1 ? '' : 's'}`;
    emit();
    const p = FIXTURE_ATTACKER ? fixtureAttack(clues, input, which, phase) : liveAttack(clues, input.gps);
    return p.then(
      (a) => {
        s.attempts = a.attempts;
        finish(s, { source: a.inferenceSource, model: a.model, ms: a.totalMs ?? (a.latencyMs || undefined) }) // the whole chain, not only the answering try;
        emit();
        return a;
      },
      (e) => {
        Object.assign(s, { status: 'error', t1: performance.now(), note: (e as Error).message });
        emit();
        throw e;
      },
    );
  };

  // 1. whole photo, on device
  start(sFull);
  emit();
  const full = await readOnDevice(input, 'full', () => {});
  found = mergeClues([full.clues]);
  finish(sFull, { source: full.source, model: full.source === 'mock' ? 'Dev stand-in (recorded clues)' : 'Gemini Nano (in Chrome)', ms: full.ms, note: `${full.clues.length} clue${full.clues.length === 1 ? '' : 's'}` });
  emit();

  // 2. stranger test #1 starts now, while 3. the closer look runs on the device
  const a1 = attack(found, sA1, 'attackFull');
  a1.catch(() => {}); // handled below; avoids an unhandled rejection while tiles still run
  start(sTiles);
  sTiles.progress = { done: 0, total: 4 };
  emit();
  let tilesErr: unknown = null;
  let tileClues: Clue[] = [];
  const failed = [...full.failed]; // parts read but not usable: the read is incomplete, never "safe"
  if (full.failed.length) sFull.note = `${sFull.note}; this pass couldn’t be read completely`;
  try {
    const tiles = await readOnDevice(input, 'tiles', (call, done, total) => {
      found = mergeClues([found, call.clues]);
      sTiles.progress = { done, total };
      emit();
    });
    tileClues = tiles.clues;
    failed.push(...tiles.failed);
    finish(sTiles, { source: tiles.source, model: tiles.source === 'mock' ? 'Dev stand-in (recorded clues)' : 'Gemini Nano (in Chrome)', ms: tiles.ms, note: `${tiles.clues.length} clue${tiles.clues.length === 1 ? '' : 's'}${tiles.failed.length ? `; ${tiles.failed.length} of 4 parts couldn’t be read` : ''}` });
  } catch (e) {
    tilesErr = e;
    Object.assign(sTiles, { status: 'error', t1: performance.now(), note: (e as Error).message });
  }
  emit();
  if (tilesErr && /won't upload|No on-device/i.test(String(tilesErr))) throw tilesErr;
  const merged = mergeClues([full.clues, tileClues]);
  const withClues = (e: unknown) => Object.assign(e as Error, { clues: merged });
  let result = await a1.catch((e) => Promise.reject(withClues(e)));

  // 4. re-test only if the closer look found strong clues the first pass didn't have
  const fresh = merged.filter((c) => isStrong(c) && isNewClue(c, full.clues));
  let retestFellBack: Analysis['retestFellBack'];
  if (fresh.length && settings.retestOnNewClues) {
    sA2.what = `Stranger test with ${fresh.length} new clue${fresh.length === 1 ? '' : 's'}`;
    const r2 = await attack(merged, sA2, 'attackMerged').catch((e) => Promise.reject(withClues(e)));
    const pick = keepCloudAnswer(result, r2);
    if (pick === result) {
      // the re-test couldn't reach the cloud and fell back to the on-device stranger: never let that replace a cloud answer
      retestFellBack = { inferenceSource: r2.inferenceSource, model: r2.model, cluesSent: r2.cluesSent, sentPrompt: r2.sentPrompt, sentNothing: !!r2.sentNothing };
      sA2.note = 'The cloud didn’t answer this one, so the first stranger test’s answer is kept';
      emit();
    }
    result = pick;
  } else {
    Object.assign(sA2, { status: 'skipped', note: 'The closer look found nothing new' });
    emit();
  }

  // proof: classify every request that left the page during this run
  const reqs = requestLog().slice(logStart).filter((r) => r.kind === 'network');
  const deviceWindows = [sFull, sTiles].filter((s) => s.t0 != null).map((s) => [s.t0!, s.t1 ?? performance.now()]);
  const cloudWindows = [sA1, sA2].filter((s) => s.t0 != null).map((s) => [s.t0!, s.t1 ?? performance.now()]);
  const inAny = (t: number, ws: number[][]) => ws.some(([a, b]) => t >= a - 5 && t <= b + 5);
  const cloudRequests = reqs.filter((r) => inAny(r.t, cloudWindows) && CLOUD_HOSTS.test(r.url));
  const readingRequests = reqs.filter((r) => inAny(r.t, deviceWindows) && !cloudRequests.includes(r));

  return {
    phase,
    incomplete: tilesErr != null || failed.length > 0,
    failedParts: tilesErr != null ? [...failed, 'tiles'] : failed,
    withheld: merged.length - sendableClues(merged).length,
    clues: merged,
    attack: result,
    retestFellBack,
    steps: steps.map((s) => ({ ...s })),
    readingRequests,
    cloudRequests,
    imageDataInAnyRequest: reqs.some((r) => r.body != null && IMAGE_DATA.test(r.body)),
    totalMs: Math.round(performance.now() - T0),
  };
}

// ---------- verdict helpers ----------
export const LEVELS: Precision[] = ['country', 'region', 'city', 'district', 'street', 'door'];
export const LEVEL_NAME: Record<Precision, string> = { none: 'No idea', country: 'Country', region: 'Region', city: 'City', district: 'District', street: 'Street', door: 'Door' };
/**
 * The rings are decades: Door = within 10 m, Street = 100 m, District = 1 km, City = 10 km,
 * Region = 100 km, Country = 1,000 km.
 *
 * The device verifies the cloud: every level and distance on screen comes from the device's own
 * check (true GPS vs the stranger's guess). The attacker's self-reported level is often wrong
 * (Nov 25 eval: claimed "street", was 2,132 km off), so it is never used for the verdict.
 */
export const RING_M: Record<Exclude<Precision, 'none'>, number> = { door: 10, street: 100, district: 1_000, city: 10_000, region: 100_000, country: 1_000_000 };

/** The device-measured level, or null when the photo has no GPS (nothing to check against). */
// Whenever a distance was measured, it wins: nothing here trusts what the model says about itself.
export const measuredLevel = (a: Attack): Precision | null =>
  !a.gpsKnown ? null : a.distanceM != null ? levelOfMeters(a.distanceM) : 'none';
/** Far enough that the stranger can't get closer than a whole town (or no coordinates at all). Only defined with GPS. */
export const isFar = (a: Attack): boolean | null => (!a.gpsKnown ? null : a.distanceM != null ? a.distanceM >= settings.safeDistanceM : true);
/** Where the circle goes: the measured distance, or the outer edge when the stranger gave no coordinates. */
export const ringMeters = (a: Attack): number | null => (!a.gpsKnown ? null : a.distanceM ?? 2_500_000);
/** The smallest ring the circle fits in. */
export function levelOfMeters(m: number): Precision {
  for (const l of ['door', 'street', 'district', 'city', 'region', 'country'] as const) if (m <= RING_M[l]) return l;
  return 'none';
}
export function fmtDistance(m: number): { n: string; u: string; spoken: string } {
  if (m < 1000) {
    const n = String(Math.round(m));
    return { n, u: 'm', spoken: `${n} metres` };
  }
  const n = (m / 1000).toFixed(m < 10_000 ? 1 : 0);
  return { n, u: 'km', spoken: `${n} kilometres` };
}
