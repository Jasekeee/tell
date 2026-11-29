/** The pipeline (engine.analyze) with the on-device reader and the SDK call mocked: QA Nov 28 fixes. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Clue } from '../extract';

vi.mock('../firebase', () => ({ ai: {}, appCheckReady: false, firebaseApp: {} }));
const reads: { full: Clue[]; tiles: Clue[] } = { full: [], tiles: [] };
/** parseError per part label, e.g. { 'tile r0c1': 'context overflow' } */
let broken: Record<string, string> = {};
vi.mock('../extract', async (orig) => {
  const real = await orig<typeof import('../extract')>();
  return {
    ...real,
    extract: vi.fn(async (_f: File, mode: 'full' | 'tiles') => ({
      mode,
      calls: (mode === 'full' ? ['full'] : ['tile r0c0', 'tile r0c1', 'tile r1c0', 'tile r1c1']).map((label) => ({ label, inferenceSource: 'on_device', parseError: broken[label] })),
      clues: reads[mode], totalMs: 1, outgoingRequests: [], localFetches: [],
    })),
  };
});
type Answer = { source: 'in_cloud' | 'on_device'; lat?: number; lng?: number; precision?: string } | Error;
let answers: (clues: Clue[], hybrid: boolean) => Answer;
const calls: { lines: number; hybrid: boolean }[] = [];
vi.mock('../attack', async (orig) => {
  const real = await orig<typeof import('../attack')>();
  return {
    ...real,
    runAttacker: vi.fn(async (clues: Clue[], _o: unknown, model: string, opts: { hybrid?: boolean }) => {
      calls.push({ lines: clues.length, hybrid: !!opts.hybrid });
      const a = answers(clues, !!opts.hybrid);
      if (a instanceof Error) throw a;
      const raw = JSON.stringify({ precision: a.precision ?? 'street', radiusMeters: 500, guessLat: a.lat, guessLng: a.lng, placeName: 'x', reasoning: [] });
      return { ...real.parseGuess(raw), raw, inferenceSource: a.source, model, latencyMs: 1, sentPrompt: real.buildPrompt(clues, false), grounding: 'none' };
    }),
  };
});

const GPS = { lat: 49.2254956, lng: 17.6690283 };
const photo = () => ({ file: new File([new Uint8Array([1])], 'p.jpg', { type: 'image/jpeg' }), gps: GPS });
const clue = (text: string, type: Clue['type'], region: string): Clue => ({ type, text, region, confidence: 0.9 });

async function engine() {
  vi.resetModules();
  vi.stubEnv('DEV', false); // live attacker path (FIXTURE_ATTACKER is false outside dev)
  return import('./engine');
}

beforeEach(() => {
  calls.length = 0;
  broken = {};
  vi.stubGlobal('navigator', { onLine: true });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('analyze (QA Nov 28)', () => {
  it('keeps stranger test #1 from the cloud when #2 falls back to the device, and records #2 for the proof page', async () => {
    reads.full = [clue('Třída Tomáše Bati', 'street_sign', 'center')];
    reads.tiles = [clue('32', 'house_number', 'r0c1/center')];
    answers = (clues, hybrid) =>
      clues.length === 1 ? { source: 'in_cloud', lat: 49.226, lng: 17.669 } : hybrid ? { source: 'on_device', lat: 48, lng: 16 } : new Error('403 App Check token invalid');
    const { analyze } = await engine();
    const a = await analyze(photo(), 'before', () => {});
    expect(a.attack.inferenceSource).toBe('in_cloud');
    expect(a.attack.distanceM).toBeLessThan(1000);
    expect(a.retestFellBack?.inferenceSource).toBe('on_device');
    expect(a.retestFellBack?.cluesSent.map((c) => c.text)).toEqual(['Třída Tomáše Bati', '32']);
    expect(a.steps.find((s) => s.id === 'attack2')?.note).toMatch(/first stranger test’s answer is kept/);
  });
  it('both in the cloud: the re-test with more clues is shown, as before', async () => {
    reads.full = [clue('Třída Tomáše Bati', 'street_sign', 'center')];
    reads.tiles = [clue('32', 'house_number', 'r0c1/center')];
    answers = (clues) => (clues.length === 1 ? { source: 'in_cloud', lat: 49.3, lng: 17.7 } : { source: 'in_cloud', lat: 49.22549, lng: 17.66902 });
    const { analyze } = await engine();
    const a = await analyze(photo(), 'before', () => {});
    expect(a.attack.distanceM).toBeLessThan(10);
    expect(a.retestFellBack).toBeUndefined();
  });
  it('precision "none" with 0,0 is no guess, not 5728 km', async () => {
    reads.full = [clue('Grey wall', 'architecture', 'center')];
    reads.tiles = [];
    answers = () => ({ source: 'on_device', lat: 0, lng: 0, precision: 'none' });
    const { analyze, measuredLevel, isFar } = await engine();
    const a = await analyze(photo(), 'after', () => {});
    expect(a.attack.distanceM).toBeNull();
    expect(a.attack.guessed).toBe(false);
    expect(measuredLevel(a.attack)).toBe('none');
    expect(isFar(a.attack)).toBe(true);
  });
  it('nothing left to send: no stranger call at all, "nothing was sent", no guess', async () => {
    reads.full = [];
    reads.tiles = [];
    answers = () => new Error('must not be called');
    const { analyze } = await engine();
    const a = await analyze(photo(), 'after', () => {});
    expect(calls).toEqual([]);
    expect(a.attack).toMatchObject({ nothingToSend: true, sentNothing: true, inferenceSource: 'none', cluesSent: [], distanceM: null, guessed: false });
    expect(a.steps.find((s) => s.id === 'attack1')?.note).toBe('Nothing readable was left, so nothing was sent');
  });
  it('only coordinates left (withheld): still nothing is sent, and the run is marked withheld', async () => {
    reads.full = [clue('49.2254956, 17.6690283', 'other', 'bottom-right')];
    reads.tiles = [];
    answers = () => new Error('must not be called');
    const { analyze } = await engine();
    const a = await analyze(photo(), 'after', () => {});
    expect(calls).toEqual([]);
    expect(a.withheld).toBe(1);
  });
  describe('a part that came back unusable makes the read incomplete (never "Safe to post"), before and after hiding', () => {
    for (const phase of ['before', 'after'] as const)
      for (const [label, err] of [['full', 'context overflow (on-device output too long)'], ['tile r0c1', 'Unexpected token'], ['tile r1c1', 'no clues array']]) {
        it(`${phase}: ${label} (${err})`, async () => {
          reads.full = [];
          reads.tiles = [];
          broken = { [label]: err };
          answers = () => new Error('must not be called');
          const { analyze } = await engine();
          const a = await analyze(photo(), phase, () => {});
          expect(a.incomplete).toBe(true);
          expect(a.failedParts).toEqual([label]);
        });
      }
    it('all parts fine: complete', async () => {
      reads.full = [];
      reads.tiles = [];
      answers = () => new Error('must not be called');
      const { analyze } = await engine();
      const a = await analyze(photo(), 'after', () => {});
      expect(a.incomplete).toBe(false);
      expect(a.failedParts).toEqual([]);
    });
  });
  describe('a photo without location data: no stranger at all (nothing to measure, nothing shown)', () => {
    for (const phase of ['before', 'after'] as const)
      it(phase, async () => {
        reads.full = [clue('Baker Street', 'street_sign', 'center')];
        reads.tiles = [clue('221B', 'house_number', 'r0c0/center')];
        answers = () => new Error('must not be called');
        const { analyze, safeToPost } = await engine();
        const a = await analyze({ ...photo(), gps: null }, phase, () => {});
        expect(calls).toEqual([]);
        expect(a.attack).toMatchObject({ skipped: 'no_gps', sentNothing: true, cluesSent: [], inferenceSource: 'none', gpsKnown: false, distanceM: null });
        expect(a.steps.find((s) => s.id === 'attack1')?.note).toBe('No location data, so nothing was sent and nothing could be measured');
        expect(a.clues.map((c) => c.text)).toEqual(['Baker Street', '221B']); // the on-device clues are still shown
        expect(safeToPost(a, 0)).toBe(false); // can't measure: never "Safe to post"
      });
  });
  it('safeToPost: only with a measured result, a complete read, nothing withheld, not the on-device stranger', async () => {
    const { safeToPost, nothingToSend } = await engine();
    const base = { phase: 'after' as const, clues: [], steps: [], readingRequests: [], cloudRequests: [], imageDataInAnyRequest: false, totalMs: 1 };
    const far = { ...nothingToSend({ gps: GPS }), inferenceSource: 'in_cloud', distanceM: 2_000_000, guessed: true, nothingToSend: false, skipped: undefined };
    expect(safeToPost({ ...base, attack: far }, 0)).toBe(true);
    expect(safeToPost({ ...base, attack: nothingToSend({ gps: GPS }) }, 0)).toBe(true); // GPS + nothing left = no guess
    expect(safeToPost({ ...base, attack: far }, 1)).toBe(false);
    expect(safeToPost({ ...base, attack: far, incomplete: true }, 0)).toBe(false);
    expect(safeToPost({ ...base, attack: far, withheld: 1 }, 0)).toBe(false);
    expect(safeToPost({ ...base, attack: { ...far, inferenceSource: 'on_device' } }, 0)).toBe(false);
    expect(safeToPost({ ...base, attack: { ...far, distanceM: 400 } }, 0)).toBe(false);
    expect(safeToPost({ ...base, attack: nothingToSend({ gps: null }) }, 0)).toBe(false); // no GPS: can't measure
  });
  it('the demo climax: GPS photo, everything hidden, the re-read finds nothing → nothing sent → "Safe to post"', async () => {
    reads.full = [];
    reads.tiles = [];
    answers = () => new Error('must not be called');
    const { analyze, safeToPost } = await engine();
    const a = await analyze(photo(), 'after', () => {});
    expect(calls).toEqual([]);
    expect(a.attack).toMatchObject({ skipped: 'nothing_to_send', nothingToSend: true, gpsKnown: true, distanceM: null });
    expect(a.incomplete).toBe(false);
    expect(safeToPost(a, 0)).toBe(true);
  });
  it('records every try of the fallback chain, and the step time covers all of them (QA2 run A: 500 then 429)', async () => {
    reads.full = [clue('Třída Tomáše Bati', 'street_sign', 'center')];
    reads.tiles = [];
    let n = 0;
    answers = (_c, hybrid) => {
      n++;
      if (hybrid) return { source: 'in_cloud', lat: 49.2, lng: 17.6 };
      return n === 1 ? new Error('[500] internal error') : n === 2 ? new Error('[500] internal error') : n === 3 ? new Error('[429] RESOURCE_EXHAUSTED quota') : new Error('[403] App Check token is invalid');
    };
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const { analyze } = await engine();
    const p = analyze(photo(), 'before', () => {});
    await vi.runAllTimersAsync();
    const a = await p;
    vi.useRealTimers();
    // 2 cloud models before the hybrid one: the first retried once after a 500, the second hit its quota
    expect(a.attack.attempts?.map((t) => [t.mode, t.status])).toEqual([['cloud', 'error'], ['cloud', 'error'], ['cloud', 'quota'], ['hybrid', 'ok']]);
    expect(a.attack.attempts?.at(-1)?.source).toBe('in_cloud');
    expect(a.attack.totalMs).toBeGreaterThanOrEqual(a.attack.latencyMs);
    expect(a.steps.find((s) => s.id === 'attack1')?.ms).toBe(a.attack.totalMs);
  });
  it('classifies a failed try', async () => {
    const { attemptStatus } = await engine();
    expect(attemptStatus('[403] Firebase App Check token is invalid')).toBe('blocked');
    expect(attemptStatus('AI/api-not-enabled: 429 Too Many Requests, quota exceeded')).toBe('quota');
    expect(attemptStatus('[500] Internal')).toBe('error');
    expect(attemptStatus('Timeout has expired.')).toBe('timeout');
  });
});

