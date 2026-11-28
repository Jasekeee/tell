/** Hide areas (docs/hide-spec.md), against real on-device output: the Zlín sample and the Nov 25 eval photos. */
import { describe, expect, it, vi } from 'vitest';
vi.mock('../firebase', () => ({ ai: {}, appCheckReady: false, firebaseApp: {} }));
import cases from './hide-cases.json';
import type { Clue } from '../extract';
import { hideMoreCells, shownClues, tagGroups } from './clueview';
import { brushRect, cellsBox, clueCells, components, GRID, hiddenFraction, hideRect, MAX_SIDE, readBox, rectCells, rowRuns, stepOf, type Rect } from './regions';
import { expectFor } from './hide-cases.gen.test';

const R = (r: Rect) => [r.r0, r.c0, r.r1, r.c1];
const rect = (a: number[]): Rect => ({ r0: a[0], c0: a[1], r1: a[2], c1: a[3] });
const photos = cases.photos as unknown as { id: string; source: string; clues: Clue[]; expect: ReturnType<typeof expectFor> }[];
const zlin = photos.find((p) => p.id === 'zlin-sample')!;
const zlinNov25 = photos.find((p) => p.id === 'e02');

describe('golden cases (hide-cases.json, shared with iOS)', () => {
  it('uses the spec constants', () => {
    expect([cases.grid, cases.pad, cases.step, cases.maxSide]).toEqual([96, 0.18, 4, 32]);
  });
  it('read boxes', () => {
    for (const c of cases.readBox) {
      const b = readBox(c.region);
      expect(b ? R(b.rect) : null, c.region).toEqual(c.rect);
      expect(b?.quality ?? null, c.region).toBe(c.quality);
    }
  });
  it('hide rects', () => {
    for (const c of cases.hideRect) expect(R(hideRect(rect(c.read), c.step)), JSON.stringify(c)).toEqual(c.rect);
  });
  it('brush rects', () => {
    for (const c of cases.brushRect) expect(R(brushRect(c.row, c.col, c.size))).toEqual(c.rect);
  });
  it('every photo', () => {
    expect(photos.length).toBeGreaterThanOrEqual(2);
    for (const p of photos) expect(expectFor(p.clues), p.id).toEqual(p.expect);
  });
});

describe('default hide area stays small (the "covers the whole photo" bug)', () => {
  it('the Zlín sample hides under 25 % (was 36 %, and 63 % after one "Hide more")', () => {
    expect(zlin.expect.defaultHidden / GRID ** 2).toBeLessThan(0.25);
    expect(zlin.expect.defaultHidden / GRID ** 2).toBeGreaterThan(0.05); // it still hides every clue
    expect(zlin.expect.shown.map((s) => s.text)).toEqual(['32', 'Třída Tomáše Bati', 'Zlín-město']);
  });
  it('every real photo hides under 25 % by default', () => {
    for (const p of photos) expect(p.expect.defaultHidden / GRID ** 2, p.id).toBeLessThan(0.25);
  });
  it('"Hide more" stays bounded: every area stops at 1/3 of the photo per side, so 3 presses add nothing past the cap', () => {
    for (const p of photos) {
      const [m1, m2, m3] = p.expect.hideMore;
      expect(m1, p.id).toBeGreaterThanOrEqual(p.expect.defaultHidden);
      expect(m3, p.id).toBe(m2); // capped after two steps
      const areas = p.expect.shown.reduce((n, s) => n + s.reads.length, 0);
      expect(m3, p.id).toBeLessThanOrEqual(areas * MAX_SIDE * MAX_SIDE);
      expect(m3 / GRID ** 2, p.id).toBeLessThan(0.5);
    }
  });
});

describe('each area belongs to its clue', () => {
  it("contains the clue's own read cells, padded 15–20 % per side", () => {
    for (const p of photos)
      for (const c of shownClues(p.clues).filter((s) => s.n != null)) {
        const hide = new Set(c.hideCells);
        for (const r of c.reads) {
          expect(rectCells(r).every((i) => hide.has(i)), `${p.id} ${c.text}`).toBe(true);
          const h = hideRect(r);
          const side = r.c1 - r.c0;
          const pad = (r.c0 - h.c0 || h.c1 - r.c1) / side; // a side not clipped by the photo edge
          expect(pad).toBeGreaterThanOrEqual(0.15);
          expect(pad).toBeLessThanOrEqual(0.2);
        }
      }
  });
  it('a whole-photo (rough) read hides nothing by itself, and is drawn dashed', () => {
    const shown = shownClues([{ type: 'street_sign', text: 'Larkspur Lane', region: 'top-right', confidence: 1 }]);
    expect(shown[0].hideCells).toEqual([]);
    expect(shown[0].rough).toEqual({ r0: 0, c0: 64, r1: 32, c1: 96 });
    expect(tagGroups(shown)).toEqual([{ box: { x: 64 / 96, y: 0, w: 32 / 96, h: 32 / 96 }, nums: [1], atBottom: false, rough: true }]);
  });
  it('a clue read in two far-apart places gets two small areas, never one box spanning both', () => {
    const clues: Clue[] = [
      { type: 'street_sign', text: 'Baker Street', region: 'r0c0/top-left', confidence: 1 },
      { type: 'street_sign', text: 'Baker St', region: 'r1c1/bottom-right', confidence: 1 },
    ];
    const [c] = shownClues(clues);
    expect(c.members).toHaveLength(2);
    expect(components(new Set(c.hideCells))).toHaveLength(2);
    expect(hiddenFraction(c.hideCells)).toBeLessThan(0.11); // two 22x22 areas, not the 96x96 bounding box
    expect(tagGroups([c]).map((g) => g.nums)).toEqual([[1], []]); // two outlines, the number on the first
  });
  it.skipIf(!zlinNov25)("the Zlín sign's two closer-look reads (Nov 25 read) stay two areas (union, no bounding box)", () => {
    const sign = zlinNov25!.expect.shown.find((s) => s.type === 'shop_sign')!;
    expect(sign.reads).toEqual([[32, 0, 48, 16], [48, 16, 64, 32]]);
    expect(sign.hideCells).toBe(22 * 22 * 2 - 6 * 6 - 3 * 22); // two padded areas, overlap counted once, clipped at the left edge
  });
});

describe('Hide more', () => {
  const read: Rect = { r0: 40, c0: 40, r1: 56, c1: 56 };
  it('grows one step past what is already hidden, derived from the mask', () => {
    expect(stepOf(read, new Set())).toBe(-1);
    const h0 = new Set(rectCells(hideRect(read)));
    expect(stepOf(read, h0)).toBe(0);
    const h1 = new Set(rectCells(hideRect(read, 1)));
    expect(stepOf(read, h1)).toBe(1);
    expect(R(hideRect(read, 1))).toEqual([33, 33, 63, 63]); // 22 + 2*4 = 30 per side
    expect(R(hideRect(read, 2))).toEqual([32, 32, 64, 64]); // capped at 32
    expect(R(hideRect(read, 9))).toEqual([32, 32, 64, 64]);
  });
  it('grows only clues the re-check could still read', () => {
    const before: Clue[] = [
      { type: 'house_number', text: '32', region: 'r0c0/top-left', confidence: 1 },
      { type: 'street_sign', text: 'Larkspur Lane', region: 'r1c1/bottom-right', confidence: 1 },
    ];
    const shown = shownClues(before);
    const hidden = new Set(shown.flatMap((c) => c.hideCells));
    const after: Clue[] = [{ type: 'street_sign', text: 'Larkspur Lane', region: 'r1c1/bottom-right', confidence: 1 }];
    const more = hideMoreCells(shown, after, hidden);
    const lane = shown.find((c) => c.text === 'Larkspur Lane')!;
    const n32 = shown.find((c) => c.text === '32')!;
    expect(rectCells(hideRect(lane.reads[0], 1)).every((i) => more.has(i))).toBe(true);
    expect([...more].filter((i) => !hidden.has(i)).every((i) => rectCells(hideRect(lane.reads[0], 1)).includes(i))).toBe(true);
    expect(n32.hideCells.every((i) => more.has(i))).toBe(true); // kept, not grown
  });
  it('adds the default area where the re-check found a clue in a new place', () => {
    const before: Clue[] = [{ type: 'house_number', text: '32', region: 'r0c0/top-left', confidence: 1 }];
    const shown = shownClues(before);
    const hidden = new Set(shown[0].hideCells);
    const more = hideMoreCells(shown, [{ type: 'house_number', text: '32', region: 'r0c1/bottom-right', confidence: 1 }], hidden);
    expect(clueCells('r0c1/bottom-right').every((i) => more.has(i))).toBe(true);
  });
  it('keeps what the user brushed', () => {
    const shown = shownClues([{ type: 'house_number', text: '32', region: 'r0c0/top-left', confidence: 1 }]);
    const brushed = new Set([...shown[0].hideCells, ...rectCells(brushRect(90, 90, 8))]);
    const more = hideMoreCells(shown, [], brushed);
    expect([...brushed].every((i) => more.has(i))).toBe(true);
  });
});

describe('painting', () => {
  it('row runs cover exactly the hidden cells', () => {
    const cells = new Set([...rectCells({ r0: 2, c0: 3, r1: 4, c1: 9 }), 5 * GRID + 0, 5 * GRID + 95]);
    const runs = rowRuns(cells);
    expect(runs).toEqual([[2, 3, 9], [3, 3, 9], [5, 0, 1], [5, 95, 96]]);
    expect(runs.reduce((n, [, a, b]) => n + b - a, 0)).toBe(cells.size);
  });
  it('a brush is clipped to the photo when painted', () => {
    expect(rectCells(brushRect(0, 0, 8))).toHaveLength(4 * 4);
    expect(cellsBox(rectCells(brushRect(95, 95, 16)))).toEqual({ x: 87 / 96, y: 87 / 96, w: 9 / 96, h: 9 / 96 });
  });
});
