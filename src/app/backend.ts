/**
 * Optional Firebase services around the core loop. Each is off unless its env flag is set, so the
 * app works with AI Logic + App Check alone.
 *
 * - Remote Config (VITE_REMOTE_CONFIG=1): attacker model / grounding / thinking, changeable without a deploy.
 * - Anonymous Auth + Firestore (VITE_TELEMETRY=1): one anonymous count per finished check.
 *
 * Privacy rules for telemetry (enforced again by firestore.rules):
 * - never the photo, never clue text, never coordinates, never the exact distance;
 * - the distance only as a coarse ring (door … country), the level the DEVICE measured;
 * - sent only AFTER a check has finished, never while a photo is being read (reading waits for backendIdle);
 * - anonymous sign-in happens only then, lazily, with the first count;
 * - nothing in dev fixture/mock modes.
 */
import { firebaseApp } from '../firebase';
import { setExtractPrompt } from '../extract';
import { applySettings } from './settings';
import { setAttackerOverride, GROUNDING_MODES, THINKING_SETTINGS, type GroundingMode, type ThinkingSetting } from '../config';
import { FIXTURE_ATTACKER, MOCK_DEVICE, measuredLevel, type Analysis } from './engine';
import { shownClues } from './clueview';

const REMOTE_CONFIG = import.meta.env.VITE_REMOTE_CONFIG === '1';
const TELEMETRY = import.meta.env.VITE_TELEMETRY === '1' && !FIXTURE_ATTACKER && !MOCK_DEVICE;
export const telemetryOn = TELEMETRY;

const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]);

/** Remote Config parameter names. Template: remoteconfig.template.json (deploy with the Firebase CLI). */
async function loadRemoteConfig() {
  const { getRemoteConfig, fetchAndActivate, getString, getNumber, getBoolean, getValue } = await import('firebase/remote-config');
  const rc = getRemoteConfig(firebaseApp);
  rc.settings.minimumFetchIntervalMillis = import.meta.env.DEV ? 60_000 : 3_600_000;
  await fetchAndActivate(rc);
  const has = (k: string) => getValue(rc, k).getSource() === 'remote';
  const model = getString(rc, 'attacker_model');
  const grounding = getString(rc, 'attacker_grounding') as GroundingMode;
  const thinking = getString(rc, 'attacker_thinking') as ThinkingSetting;
  setAttackerOverride({
    ...(model ? { model } : {}),
    ...(GROUNDING_MODES.includes(grounding) ? { grounding } : {}),
    ...(THINKING_SETTINGS.includes(thinking) ? { thinking } : {}),
  });
  applySettings({
    ...(has('safe_distance_m') ? { safeDistanceM: getNumber(rc, 'safe_distance_m') } : {}),
    ...(has('strong_min_confidence') ? { strongMinConfidence: getNumber(rc, 'strong_min_confidence') } : {}),
    ...(has('retest_on_new_clues') ? { retestOnNewClues: getBoolean(rc, 'retest_on_new_clues') } : {}),
    ...(has('grounding_gps_only') ? { groundingGpsOnly: getBoolean(rc, 'grounding_gps_only') } : {}),
    ...(has('attacker_prompt') ? { attackerPrompt: getString(rc, 'attacker_prompt') } : {}),
  });
  if (has('extract_prompt')) setExtractPrompt(getString(rc, 'extract_prompt'));
}

/** Backend work still in flight. Reading a photo waits for it (backendIdle), so none of it lands during reading. */
const inflight = new Set<Promise<unknown>>();
function track<T>(p: Promise<T>): Promise<T> {
  inflight.add(p);
  void p.finally(() => inflight.delete(p)).catch(() => {});
  return p;
}
/** Resolves when no backend request is in flight (or after `ms`). */
export async function backendIdle(ms = 1000): Promise<void> {
  const until = Date.now() + ms;
  while (inflight.size && Date.now() < until) await withTimeout(Promise.allSettled([...inflight]), Math.max(0, until - Date.now()));
}

/**
 * Telemetry never runs while a photo is read (QA2 run B: after an App Check 403 the sign-in hung, the old 8 s wait ran
 * out, and securetoken + accounts:lookup fired during reading):
 * - a count is queued, and sent only after QUIET_MS without a reading starting;
 * - beginReading() drops a queued count that hasn't started, and waits at most 1 s for one already in flight;
 * - once the cloud refused this page (App Check / permission, or the SDK fell back to the device while online),
 *   no count and no sign-in is ever started again on this page.
 */
const QUIET_MS = 2500;
let queued: (() => Promise<void>) | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let reading = false;
let refused = false;
function flush() {
  timer = null;
  if (reading || !queued) return;
  const job = queued;
  queued = null;
  void track(job());
}
/** Call right before a photo is read: settings first (max 3 s), no new telemetry, at most 1 s for one in flight. */
export async function beginReading(): Promise<void> {
  reading = true;
  queued = null;
  if (timer) clearTimeout(timer);
  timer = null;
  await withTimeout(startBackend(), 3000);
  await backendIdle(1000);
}
/** Call when the reading (and its stranger test) is over. */
export function endReading() {
  reading = false;
}
/** The cloud refused this page: App Check / permission, or an online fallback to the device (the SDK hides why). */
export function cloudRefused(a: Analysis): boolean {
  const t = a.attack;
  return !!t.attempts?.some((x) => x.status === 'blocked') || (t.inferenceSource === 'on_device' && !t.sentNothing) || !!a.retestFellBack;
}

/**
 * Anonymous sign-in, only when the first telemetry count is sent (after a check has finished), never before or during
 * reading. The Auth SDK's own follow-up (accounts:lookup) is waited for too: telemetry settles before backendIdle.
 */
let uid: Promise<string | null> | null = null;
async function signIn(): Promise<string | null> {
  const { getAuth, signInAnonymously } = await import('firebase/auth');
  const auth = getAuth(firebaseApp);
  const cred = await signInAnonymously(auth);
  await auth.authStateReady();
  return cred.user.uid;
}

/**
 * Settings (Remote Config) before any reading. Started only when this browser can read photos on device (TellApp calls
 * it once the reader is available or downloadable) and again in beginReading(): a visitor without the on-device model,
 * or one who only reads the landing page, sends no settings or sign-in requests. Reading waits for it (max 3 s).
 */
let started: Promise<void> | null = null;
export function startBackend(): Promise<void> {
  return (started ??= track(
    (async () => {
      if (REMOTE_CONFIG) await loadRemoteConfig().catch((e) => console.warn('[Tell] Remote Config skipped:', e));
    })(),
  ));
}

/** One anonymous count per finished check. Fire-and-forget; failures are ignored. */
export function recordRun(a: Analysis, retested: boolean): void {
  if (!TELEMETRY || refused) return;
  if (cloudRefused(a)) {
    refused = true; // App Check is throttled for this page now: a sign-in would hang and trail into the next reading
    return;
  }
  queued = () => sendRun(a, retested);
  if (timer) clearTimeout(timer);
  timer = setTimeout(flush, QUIET_MS);
}
async function sendRun(a: Analysis, retested: boolean) {
  uid ??= signIn().catch((e) => {
    console.warn('[Tell] anonymous sign-in skipped:', e);
    uid = null; // try again next time
    return null;
  });
  const u = await uid;
  if (!u) return;
  const strong = shownClues(a.clues).filter((c) => c.n != null);
  const types: Record<string, number> = {};
  for (const c of strong) types[c.type] = (types[c.type] ?? 0) + 1;
  const step = (id: string) => a.steps.find((s) => s.id === id);
  const doc = {
    v: 1,
    uid: u,
    phase: a.phase,
    measured: measuredLevel(a.attack) ?? 'unmeasured',
    strongClues: strong.length,
    strongTypes: types,
    readFullMs: step('full')?.ms ?? 0,
    readTilesMs: step('tiles')?.ms ?? 0,
    cloudMs: a.attack.latencyMs,
    model: a.attack.model,
    retested,
    deviceSource: step('full')?.source ?? 'unknown',
    cloudSource: a.attack.inferenceSource,
    readingRequests: a.readingRequests.length,
  };
  try {
    // Firestore Lite: one plain HTTPS request per write, no long-lived connection that could send
    // anything later while a photo is being read.
    const { getFirestore, addDoc, collection, serverTimestamp } = await import('firebase/firestore/lite');
    await addDoc(collection(getFirestore(firebaseApp), 'runs'), { ...doc, at: serverTimestamp() });
  } catch (e) {
    console.warn('[Tell] telemetry skipped:', e);
  }
}
