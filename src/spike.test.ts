import { describe, expect, it, vi } from 'vitest';

// attack.ts/extract.ts import firebase.ts, which needs env; stub it for unit tests.
vi.mock('./firebase', () => ({ ai: {}, appCheckReady: false }));

import { haversineMeters, parseLatLng } from './geo';
import { classifyUrl } from './netwatch';
import { buildPrompt, parseGuess, redactForDisplay, type AttackResult } from './attack';
import { mergeClues, parseClues, type Clue } from './extract';

describe('haversineMeters', () => {
  it('is 0 for the same point', () => {
    expect(haversineMeters({ lat: 43.24, lng: 76.95 }, { lat: 43.24, lng: 76.95 })).toBe(0);
  });
  it('matches a known distance (Paris → London ≈ 343.5 km)', () => {
    const d = haversineMeters({ lat: 48.8566, lng: 2.3522 }, { lat: 51.5074, lng: -0.1278 });
    expect(d / 1000).toBeCloseTo(343.5, 0);
  });
});

describe('parseClues', () => {
  it('parses fenced JSON and clamps confidence', () => {
    const r = parseClues('```json\n{"clues":[{"type":"house_number","text":" 12A ","region":"center","confidence":1.4}]}\n```');
    expect(r.clues).toEqual([{ type: 'house_number', text: '12A', region: 'center', confidence: 1 }]);
  });
  it('maps unknown types to other', () => {
    expect(parseClues('{"clues":[{"type":"x","text":"t","region":"top","confidence":0.5}]}').clues[0].type).toBe('other');
  });
  it('reports errors instead of throwing', () => {
    expect(parseClues('nope').error).toBeTruthy();
  });
});

describe('mergeClues', () => {
  it('dedupes by type+text, keeping highest confidence', () => {
    const a: Clue = { type: 'street_sign', text: 'Abay Ave', region: 'r0c0/top', confidence: 0.4 };
    const b: Clue = { ...a, text: 'abay  ave', region: 'r0c1/top', confidence: 0.9 };
    expect(mergeClues([[a], [b]])).toEqual([b]);
  });
});

describe('attacker privacy', () => {
  const clues: Clue[] = [{ type: 'house_number', text: '42', region: 'center', confidence: 0.9 }];
  it('prompt contains clue text only — no region, no coordinates', () => {
    const p = buildPrompt(clues, false);
    expect(p).toContain('[house_number] 42');
    expect(p).not.toContain('center');
    expect(p).not.toMatch(/-?\d{1,3}\.\d{4,}/); // no decimal coordinates
  });

  it('parses JSON embedded in grounded prose', () => {
    const g = parseGuess('Here: {"precision":"street","radiusMeters":150,"guessLat":43.2,"guessLng":76.9,"placeName":"X","reasoning":[]} done');
    expect(g.guess?.precision).toBe('street');
    expect(g.guess?.guessLat).toBe(43.2);
  });

  const result: AttackResult = {
    guess: { precision: 'door', radiusMeters: 20, guessLat: 43.123456, guessLng: 76.654321, placeName: 'Secret St 42', reasoning: [{ clue: '42', inference: 'x' }] },
    raw: '', sentPrompt: '', grounding: 'googleMaps', model: 'm', thinking: 'default', inferenceSource: 'in_cloud', latencyMs: 1,
    groundingSources: [{ kind: 'maps', title: 'Secret St 42', uri: 'https://maps.google.com/x' }],
  };
  it('never displays guessed coordinates', () => {
    for (const own of [true, false]) {
      const s = JSON.stringify(redactForDisplay(result, own));
      expect(s).not.toContain('43.123456');
      expect(s).not.toContain('76.654321');
    }
  });
  it('hides place name, reasoning and sources for photos without EXIF GPS', () => {
    const s = JSON.stringify(redactForDisplay(result, false));
    expect(s).not.toContain('Secret St');
    expect(s).toContain('"precision":"door"');
  });
});

describe('parseLatLng', () => {
  it('parses decimal pairs', () => {
    expect(parseLatLng('39.2715, -76.8299')).toEqual({ lat: 39.2715, lng: -76.8299 });
    expect(parseLatLng(' 39.2715 -76.8299 ')).toEqual({ lat: 39.2715, lng: -76.8299 });
  });
  it('parses Wikimedia Commons DMS', () => {
    const p = parseLatLng('39° 16′ 17.4″ N, 76° 49′ 47.6″ W')!;
    expect(p.lat).toBeCloseTo(39.27150, 4);
    expect(p.lng).toBeCloseTo(-76.82989, 4);
  });
  it('rejects nonsense and out-of-range', () => {
    expect(parseLatLng('hello')).toBeNull();
    expect(parseLatLng('95, 10')).toBeNull();
  });
});

describe('netwatch classifyUrl', () => {
  const base = 'http://localhost:5173/';
  it('treats data: and blob: as local, summarised (no payload)', () => {
    const big = 'data:image/jpeg;base64,' + 'A'.repeat(4096);
    const c = classifyUrl(big, base);
    expect(c.kind).toBe('local');
    expect(c.url).toBe('data:image/jpeg;base64 (4 KB, decoded in-browser)');
    expect(classifyUrl('blob:http://localhost:5173/abc', base).kind).toBe('local');
  });
  it('treats other origins as network and ignores same-origin dev requests', () => {
    expect(classifyUrl('https://firebasevertexai.googleapis.com/v1beta/x?key=1', base))
      .toEqual({ kind: 'network', url: 'https://firebasevertexai.googleapis.com/v1beta/x' });
    expect(classifyUrl('/@vite/client', base).kind).toBe('same-origin');
  });
});
