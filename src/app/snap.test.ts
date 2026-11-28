/** Snapping a hide area to its sign (snap.ts), on synthetic thumbnails. Real photos: see docs/hide-spec.md. */
import { describe, expect, it, vi } from 'vitest';
vi.mock('../firebase', () => ({ ai: {}, appCheckReady: false, firebaseApp: {} }));
import { RES, snapRead, snapShown, type Pixels } from './snap';
import { GRID, hideRect, rectCells, type Rect } from './regions';
import { hideMoreCells, shownClues } from './clueview';

const N = GRID * RES;
type RGB = [number, number, number];
interface Canvas extends Pixels { fill: (r: Rect, c: RGB) => Canvas }
function canvas(bg: RGB): Canvas {
  const data = new Uint8ClampedArray(N * N * 4);
  for (let i = 0; i < N * N; i++) data.set([...bg, 255], i * 4);
  const px: Canvas = {
    n: N,
    data,
    // r in cells
    fill(r, c) {
      for (let y = r.r0 * RES; y < r.r1 * RES; y++) for (let x = r.c0 * RES; x < r.c1 * RES; x++) data.set([...c, 255], (y * N + x) * 4);
      return px;
    },
  };
  return px;
}
const GREY: RGB = [128, 130, 126], BLUE: RGB = [40, 60, 170], WHITE: RGB = [240, 240, 240], SKY: RGB = [110, 160, 225], YELLOW: RGB = [230, 190, 30];
/** A blue street sign with three white "letters" on a grey wall, like the Zlín sample. */
const sign = () => {
  const px = canvas(GREY).fill({ r0: 37, c0: 10, r1: 56, c1: 47 }, BLUE);
  for (const c0 of [14, 24, 34]) px.fill({ r0: 42, c0, r1: 50, c1: c0 + 6 }, WHITE);
  return px;
};

describe('snapping to a plate', () => {
  it("finds the whole sign from a Nano cell that holds only a corner of it (the Zlín sign's r0c0/bottom-left read)", () => {
    expect(snapRead(sign(), { r0: 32, c0: 0, r1: 48, c1: 16 })).toEqual({ r0: 37, c0: 10, r1: 56, c1: 47 });
    expect(snapRead(sign(), { r0: 48, c0: 16, r1: 64, c1: 32 })).toEqual({ r0: 37, c0: 10, r1: 56, c1: 47 });
  });
  it('a small yellow house-number plate', () => {
    const px = canvas(GREY).fill({ r0: 34, c0: 78, r1: 41, c1: 85 }, YELLOW).fill({ r0: 36, c0: 80, r1: 39, c1: 83 }, [20, 20, 20]);
    expect(snapRead(px, { r0: 32, c0: 80, r1: 48, c1: 96 })).toEqual({ r0: 34, c0: 78, r1: 41, c1: 85 });
  });
  it('leaves a grey wall alone (no strong colour in the cell)', () => {
    expect(snapRead(sign(), { r0: 32, c0: 48, r1: 48, c1: 64 })).toBeNull();
  });
  it('rejects a coloured area bigger than the search window (a wall or an awning)', () => {
    const px = canvas(GREY).fill({ r0: 10, c0: 0, r1: 90, c1: 96 }, BLUE);
    expect(snapRead(px, { r0: 32, c0: 32, r1: 48, c1: 48 })).toBeNull();
  });
  it('rejects a plain colour patch with no letters on it', () => {
    const px = canvas(GREY).fill({ r0: 37, c0: 10, r1: 56, c1: 47 }, BLUE);
    expect(snapRead(px, { r0: 32, c0: 0, r1: 48, c1: 16 })).toBeNull();
  });
  it("rejects sky between branches: its holes are open to the outside, so it isn't a solid plate", () => {
    const px = canvas(GREY).fill({ r0: 4, c0: 50, r1: 20, c1: 76 }, SKY);
    for (const c0 of [54, 60, 66, 72]) px.fill({ r0: 4, c0, r1: 16, c1: c0 + 2 }, [90, 110, 40]); // branches from the top edge
    expect(snapRead(px, { r0: 0, c0: 48, r1: 16, c1: 64 })).toBeNull();
  });
});

describe('snapped clues', () => {
  const clues = [
    { type: 'shop_sign' as const, text: 'Třída Tomáše Bati Zlín-město', region: 'center', confidence: 1 },
    { type: 'street_sign' as const, text: 'Trída Tomáše Bati', region: 'r0c0/bottom-left', confidence: 1 },
    { type: 'street_sign' as const, text: 'Zlín-město', region: 'r1c0/top', confidence: 0.9 },
  ];
  it('one sign read in two cells becomes one area: the plate plus 18 %', () => {
    const [c] = snapShown(shownClues(clues), sign());
    expect(c.reads).toEqual([{ r0: 37, c0: 10, r1: 56, c1: 47 }]);
    expect(c.cellReads).toHaveLength(2);
    expect(c.hideCells).toEqual(rectCells(hideRect({ r0: 37, c0: 10, r1: 56, c1: 47 })));
    expect(rectCells({ r0: 37, c0: 10, r1: 56, c1: 47 }).every((i) => c.hideCells.includes(i))).toBe(true);
  });
  it('no pixels: nothing changes', () => {
    const shown = shownClues(clues);
    expect(snapShown(shown, null)).toBe(shown);
  });
  it('"Hide more" also grows Nano\'s own cells, in case the snap was wrong', () => {
    const [c] = snapShown(shownClues(clues), sign());
    const hidden = new Set(c.hideCells);
    const more = hideMoreCells([c], clues, hidden);
    for (const r of c.cellReads!) expect(rectCells(r).every((i) => more.has(i))).toBe(true);
  });
});
