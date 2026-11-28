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
 * - sent only AFTER a check has finished, never while a photo is being read;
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

let uid: Promise<string | null> = Promise.resolve(null);
async function signIn(): Promise<string | null> {
  const { getAuth, signInAnonymously } = await import('firebase/auth');
  const cred = await signInAnonymously(getAuth(firebaseApp));
  return cred.user.uid;
}

/**
 * Started on the visitor's first click, tap or key press (not when the page opens, so a visitor who only
 * reads the landing page sends no settings or sign-in requests). Reading a photo waits for it (max 4 s),
 * so these requests never happen during on-device reading and never show up as "reading" requests.
 */
let started: Promise<void> | null = null;
export function startBackend(): Promise<void> {
  return (started ??= (async () => {
    const jobs: Promise<unknown>[] = [];
    if (REMOTE_CONFIG) jobs.push(loadRemoteConfig().catch((e) => console.warn('[Tell] Remote Config skipped:', e)));
    if (TELEMETRY) {
      uid = signIn().catch((e) => {
        console.warn('[Tell] anonymous sign-in skipped:', e);
        return null;
      });
      jobs.push(uid);
    }
    await withTimeout(Promise.all(jobs), 4000);
  })());
}
if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, () => void startBackend(), { once: true, capture: true, passive: true });
}

/** One anonymous count per finished check. Fire-and-forget; failures are ignored. */
export async function recordRun(a: Analysis, retested: boolean) {
  if (!TELEMETRY) return;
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
