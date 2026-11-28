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
  it('signs in lazily with the first count, and backendIdle waits until it has fully settled', async () => {
    const { m } = await backend();
    void m.recordRun(run as never, false);
    let idle = false;
    const waiting = m.backendIdle().then(() => (idle = true));
    await new Promise((r) => setTimeout(r, 10));
    expect(log).toEqual(['auth:signIn', 'auth:ready']);
    expect(idle).toBe(false); // the write is still in flight: reading must not start yet
    releaseWrite();
    await waiting;
    expect(log).toEqual(['auth:signIn', 'auth:ready', 'firestore:addDoc']);
    // a second count reuses the sign-in
    void m.recordRun(run as never, false);
    await new Promise((r) => setTimeout(r, 10));
    releaseWrite();
    await m.backendIdle();
    expect(log.filter((l) => l === 'auth:signIn')).toHaveLength(1);
  });
});
