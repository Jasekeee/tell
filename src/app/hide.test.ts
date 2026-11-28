/** Hide areas (docs/hide-spec.md), against real on-device output: the Zlín sample and the Nov 25 eval photos. */
import { describe, expect, it, vi } from 'vitest';
vi.mock('../firebase', () => ({ ai: {}, appCheckReady: false, firebaseApp: {} }));
import cases from './hide-cases.json';
import type { Clue } from '../extract';
import { hideMoreCells, shownClues, shownNumber, tagGroups } from './clueview';
import { brushRect, cellsBox, clueCells, components, GRID, hiddenFraction, hideRect, MAX_SIDE, readBox, rectCells, rowRuns, stepOf, tidyCells, type Rect } from './regions';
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
  it('outline merging cases', () => {
    const mk = (n: number, a: number[]) => ({ key: `s${n}`, n, text: `c${n}`, type: 'street_sign' as const, members: [], cells: [], reads: [rect(a)], rough: null, hideCells: rectCells(rect(a)), why: '' });
    for (const c of cases.outlineCases) {
      const got = tagGroups(c.areas.map((a, i) => mk(i + 1, a))).map((g) => ({ rect: [g.box.y, g.box.x, g.box.y + g.box.h, g.box.x + g.box.w].map((v) => Math.round(v * GRID)), nums: g.nums }));
      expect(got, c.name).toEqual(c.outlines);
    }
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
    // "32 REVOLUCI" (Nano: other) reads as a house number + street, so it is a strong house number and leads "32"
    expect(zlin.expect.shown.map((s) => [s.text, s.type])).toEqual([['32 REVOLUCI', 'house_number'], ['Třída Tomáše Bati', 'street_sign'], ['Zlín-město', 'street_sign']]);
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
      const roughs = p.expect.shown.filter((s) => !s.reads.length && s.hideCells).length; // bare 3x3 cells, never grown
      expect(m3, p.id).toBeLessThanOrEqual(areas * MAX_SIDE * MAX_SIDE + roughs * 32 * 32);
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
  it('a strong clue read only on the whole photo is pre-hidden with its bare 3x3 cell (no padding)', () => {
    const shown = shownClues([{ type: 'street_sign', text: 'Larkspur Lane', region: 'top-right', confidence: 1 }]);
    expect(shown[0].rough).toEqual({ r0: 0, c0: 64, r1: 32, c1: 96 });
    expect(shown[0].hideCells).toEqual(rectCells({ r0: 0, c0: 64, r1: 32, c1: 96 }));
    expect(tagGroups(shown)).toEqual([{ box: { x: 64 / 96, y: 0, w: 32 / 96, h: 32 / 96 }, nums: [1], atBottom: false, rough: false }]);
  });
  it('…but only while the default stays <= 25 %: past that it stays dashed with the brush hint', () => {
    const shown = shownClues([
      { type: 'street_sign', text: 'Larkspur Lane', region: 'top-left', confidence: 1 },
      { type: 'shop_sign', text: 'Bakery Rossi', region: 'top-right', confidence: 1 },
      { type: 'school_crest', text: 'St Aldwyn', region: 'bottom', confidence: 1 },
    ]);
    expect(shown.map((c) => c.hideCells.length)).toEqual([1024, 1024, 0]); // 2 x 11.1 %; a third would make 33 %
    expect(tagGroups(shown).map((g) => !!g.rough)).toEqual([false, false, true]);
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
    const sign = zlinNov25!.expect.shown.find((s) => s.text === 'Třída Tomáše Bati Zlín-město')!;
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

describe('tidy shapes (round 3)', () => {
  const L = [...rectCells({ r0: 0, c0: 0, r1: 10, c1: 10 }), ...rectCells({ r0: 8, c0: 8, r1: 12, c1: 12 })];
  it('a notched group becomes its bounding rectangle when that adds at most 30 %', () => {
    const t = tidyCells(L);
    expect(t.length).toBe(12 * 12); // 100 + 16 - 4 = 112 cells, the 144-cell box adds 29 %
    expect(L.every((i) => t.includes(i))).toBe(true);
  });
  it('stays as it is when the rectangle would add more than 30 %', () => {
    const diag = [...rectCells({ r0: 0, c0: 0, r1: 10, c1: 10 }), ...rectCells({ r0: 9, c0: 9, r1: 19, c1: 19 })];
    expect(tidyCells(diag).length).toBe(new Set(diag).size);
  });
  it('never joins separate pieces', () => {
    const apart = [...rectCells({ r0: 0, c0: 0, r1: 4, c1: 4 }), ...rectCells({ r0: 0, c0: 6, r1: 4, c1: 10 })];
    expect(tidyCells(apart).length).toBe(32);
  });
  it('every photo still hides under 25 % by default, and each clue only grew', () => {
    for (const p of photos) {
      expect(p.expect.defaultHidden / GRID ** 2, p.id).toBeLessThanOrEqual(0.25);
      for (const c of shownClues(p.clues).filter((s) => s.n != null)) {
        const raw = new Set(c.reads.flatMap((r) => rectCells(hideRect(r))));
        expect([...raw].every((i) => c.hideCells.includes(i)), `${p.id} ${c.text}`).toBe(true);
      }
    }
  });
});

describe('one outline for one sign (round 3)', () => {
  it('two clues whose areas nearly coincide get one outline with both numbers', () => {
    const clues: Clue[] = [
      { type: 'street_sign', text: 'Třída Tomáše Bati', region: 'r0c0/bottom', confidence: 0.9 },
      { type: 'street_sign', text: 'Zlín-město', region: 'r0c0/bottom', confidence: 0.9 },
      { type: 'house_number', text: '32', region: 'r1c1/center', confidence: 0.9 },
    ];
    const g = tagGroups(shownClues(clues));
    expect(g.map((x) => x.nums)).toEqual([[1], [2, 3]]);
  });
  it('a smaller outline at least half inside a larger one joins it (iOS Zlín: Zlín-město half inside the sign, REVOLUČNÍ inside 32)', () => {
    const mk = (n: number, r: Rect) => ({ key: `s${n}`, n, text: `c${n}`, type: 'street_sign' as const, members: [], cells: [], reads: [r], rough: null, hideCells: rectCells(r), why: '' });
    const big = { r0: 30, c0: 0, r1: 60, c1: 50 }; // the sign
    const halfIn = { r0: 50, c0: 20, r1: 70, c1: 40 }; // 10 of its 20 rows inside: 50 %
    const small = { r0: 10, c0: 70, r1: 14, c1: 74 }, house = { r0: 5, c0: 65, r1: 25, c1: 90 }; // REVOLUČNÍ inside 32
    const g = tagGroups([mk(1, house), mk(2, big), mk(3, halfIn), mk(4, small)]);
    expect(g.map((x) => x.nums)).toEqual([[1, 4], [2, 3]]);
    // the merged outline holds both boxes
    const b = g[1].box;
    expect([b.x, b.y, b.w, b.h].map((v) => Math.round(v * 96))).toEqual([0, 30, 50, 40]);
    // a box only a third inside stays separate
    const third = { r0: 54, c0: 20, r1: 72, c1: 40 };
    expect(tagGroups([mk(2, big), mk(3, third)])).toHaveLength(2);
  });
  it('different places keep separate outlines', () => {
    const g = tagGroups(shownClues([
      { type: 'street_sign', text: 'Baker Street', region: 'r0c0/top-left', confidence: 1 },
      { type: 'house_number', text: '221B', region: 'r0c0/top', confidence: 1 },
    ]));
    expect(g).toHaveLength(2);
  });
});

describe('a weak read that says part of a strong clue is that clue (round 3)', () => {
  it('"32 REVOLUCI" is the house number 32: not "low risk", shown as House number, same number on the proof page', () => {
    const shown = shownClues(zlin.clues);
    expect(shown.filter((c) => c.n == null).map((c) => c.text)).not.toContain('32 REVOLUCI');
    const n32 = shown.find((c) => c.members.some((m) => m.text === '32'))!;
    expect(n32.type).toBe('house_number');
    expect(n32.members.map((m) => m.text)).toEqual(expect.arrayContaining(['32 REVOLUCI', '32']));
    expect(shownNumber({ type: 'other', text: '32 REVOLUCI', region: 'top-right', confidence: 0.9 }, shown)).toBe(n32.n);
  });
  it('a weak read whose words are part of a strong clue folds into it, adding no hide area', () => {
    const base = [{ type: 'house_number' as const, text: '32', region: 'r0c1/center', confidence: 1 }];
    const extra = { type: 'other' as const, text: 'Small sign reading 32', region: 'top-right', confidence: 0.9 };
    const with_ = shownClues([...base, extra]), without = shownClues(base);
    expect(with_.filter((c) => c.n == null)).toHaveLength(0);
    expect(with_[0].members.map((m) => m.text)).toContain('Small sign reading 32');
    expect(with_[0].hideCells).toEqual(without[0].hideCells);
  });
  it('unrelated weak reads stay listed, and a lone letter folds nothing', () => {
    const shown = shownClues([
      { type: 'house_number', text: '32', region: 'r0c0/top', confidence: 1 },
      { type: 'street_sign', text: 'S', region: 'r1c1/top', confidence: 1 },
      { type: 'architecture', text: 'Grey stone wall', region: 'center', confidence: 0.9 },
      { type: 'other', text: "Rue's corner", region: 'left', confidence: 0.9 },
    ]);
    expect(shown.filter((c) => c.n == null).map((c) => c.text)).toEqual(['Grey stone wall', "Rue's corner"]);
  });
});

describe('shown types fit what the text says (judge Nov 29)', async () => {
  const { displayType, clueTypeName, typeName } = await import('./clueview');
  it('a number with a street word is a house number, whatever Nano called it', () => {
    for (const t of ['32 REVOLUCI', '32 REVOLUČNÍ', 'Rue du Port 205', '92a Труда', '№ 7 Ленина', '12/3 Baker St']) expect(displayType({ type: 'other', text: t }), t).toBe('house_number');
    expect(displayType({ type: 'landmark', text: '32 REVOLUCI' })).toBe('house_number');
    for (const t of ['Since 1932', 'Open 24 hours', 'Small yellow sign above the blue sign with text 32 and REVOLUSEN', 'Grey wall'])
      expect(displayType({ type: 'other', text: t }), t).toBe('other');
    expect(displayType({ type: 'street_sign', text: '32 Baker St' })).toBe('street_sign'); // Nano's sign types stay
    expect(clueTypeName({ type: 'other', text: '32 REVOLUCI' })).toBe(typeName('house_number'));
  });
  it('a group shows its most specific type: the street sign read inside a "shop sign" whole-photo read', () => {
    const [c] = shownClues([
      { type: 'shop_sign', text: 'Třída Tomáše Bati Zlín-město', region: 'center', confidence: 1 },
      { type: 'street_sign', text: 'Trída Tomáše Bati', region: 'r0c0/bottom', confidence: 1 },
    ]);
    expect(c.type).toBe('street_sign');
  });
  it('a street sign with no street word names an area, not "the street"', () => {
    const shown = shownClues([
      { type: 'street_sign', text: 'Zlín-město', region: 'r1c0/top', confidence: 1 },
      { type: 'street_sign', text: 'Rectory Road', region: 'r0c0/top', confidence: 1 },
      { type: 'street_sign', text: '小竹町通り', region: 'r1c1/top', confidence: 1 },
    ]);
    expect(shown.find((c) => c.text === 'Zlín-město')!.why).toBe('Names a street or an area that can be looked up');
    expect(shown.find((c) => c.text === 'Rectory Road')!.why).toBe('Names the street');
    expect(shown.find((c) => c.text === '小竹町通り')!.why).toBe('Names the street');
  });
});
