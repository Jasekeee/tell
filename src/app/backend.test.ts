/** backend.ts (QA Nov 28): no global first-interaction start; anonymous sign-in only with the first telemetry count. */
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../firebase', () => ({ ai: {}, appCheckReady: false, firebaseApp: {} }));
const log: string[] = [];
let releaseWrite: () => void = () => {};
vi.mock('firebase/remote-config', () => ({
  getRemoteConfig: () => ({ settings: {} }),
  fetchAndActivate: async () => void log.push('rc:fetch'),
  getString: () => '',
  getNumber: () => 0,
  getBoolean: () => false,
  getValue: () => ({ getSource: () => 'default' }),
}));
vi.mock('firebase/auth', () => ({
  getAuth: () => ({ authStateReady: async () => void log.push('auth:ready') }),
  signInAnonymously: async () => (log.push('auth:signIn'), { user: { uid: 'u1' } }),
}));
vi.mock('firebase/firestore/lite', () => ({
  getFirestore: () => ({}),
  collection: () => ({}),
  serverTimestamp: () => 0,
  addDoc: () => new Promise<void>((r) => (releaseWrite = () => (log.push('firestore:addDoc'), r()))),
}));

async function backend() {
  vi.resetModules();
  log.length = 0;
  vi.stubEnv('DEV', false);
  vi.stubEnv('VITE_REMOTE_CONFIG', '1');
  vi.stubEnv('VITE_TELEMETRY', '1');
  const added: string[] = [];
  vi.stubGlobal('window', { addEventListener: (ev: string) => added.push(ev) });
  const m = await import('./backend');
  return { m, added };
}
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const run = { phase: 'before', clues: [], steps: [], readingRequests: [], attack: { gpsKnown: false, distanceM: null, latencyMs: 1, model: 'm', inferenceSource: 'in_cloud' } };

describe('backend start and telemetry', () => {
  it('adds no global pointer/key listener: a visitor who only clicks around the landing page sends nothing', async () => {
    const { added } = await backend();
    expect(added).toEqual([]);
    expect(log).toEqual([]);
  });
  it('startBackend loads settings only: no sign-in before reading', async () => {
    const { m } = await backend();
    await m.startBackend();
    await m.backendIdle();
    expect(log).toEqual(['rc:fetch']);
  });
  it('sends a count only after a quiet moment, signs in lazily once, and backendIdle waits for the write', async () => {
    const { m } = await backend();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    m.recordRun(run as never, false);
    expect(log).toEqual([]); // queued, nothing sent yet
    await vi.advanceTimersByTimeAsync(2600);
    expect(log).toEqual(['auth:signIn', 'auth:ready']);
    vi.useRealTimers();
    let idle = false;
    const waiting = m.backendIdle(5000).then(() => (idle = true));
    await new Promise((r) => setTimeout(r, 10));
    expect(idle).toBe(false); // the write is still in flight
    releaseWrite();
    await waiting;
    expect(log).toEqual(['auth:signIn', 'auth:ready', 'firestore:addDoc']);
  });
  it('a reading that starts before the count was sent drops it: no request can land during reading', async () => {
    const { m } = await backend();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    m.recordRun(run as never, false);
    const r = m.beginReading();
    await vi.advanceTimersByTimeAsync(10_000);
    await r;
    expect(log).toEqual(['rc:fetch']); // settings only; the count was dropped, no sign-in
    m.endReading();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(log).toEqual(['rc:fetch']);
    vi.useRealTimers();
  });
  it('after the cloud refused this page (App Check 403), no count and no sign-in, ever', async () => {
    const { m } = await backend();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const refusedRun = { ...run, attack: { ...run.attack, attempts: [{ model: 'm', mode: 'cloud', status: 'blocked', ms: 1 }] } };
    m.recordRun(refusedRun as never, false);
    m.recordRun(run as never, false); // a later, fine run on the same page: still nothing
    await vi.advanceTimersByTimeAsync(10_000);
    expect(log).toEqual([]);
    vi.useRealTimers();
    expect(m.cloudRefused({ ...run, attack: { ...run.attack, inferenceSource: 'on_device', sentNothing: false } } as never)).toBe(true);
    expect(m.cloudRefused({ ...run, attack: { ...run.attack, inferenceSource: 'on_device', sentNothing: true } } as never)).toBe(false); // offline: not a refusal
  });
});
