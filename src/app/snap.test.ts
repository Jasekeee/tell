/** Snapping a hide area to its sign (snap.ts), on synthetic thumbnails. Real photos: see docs/hide-spec.md. */
import { describe, expect, it, vi } from 'vitest';
vi.mock('../firebase', () => ({ ai: {}, appCheckReady: false, firebaseApp: {} }));
import { RES, snapRead, snapShown, type Pixels } from './snap';
import { cellsBox, GRID, hideRect, rectCells, type Rect } from './regions';
import { hideMoreCells, shownClues, tagGroups } from './clueview';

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
  it('a sign read in two cells keeps both cell areas and gains the whole plate (plus 18 %)', () => {
    const shown = shownClues(clues);
    const [c] = snapShown(shown, sign());
    expect(c.reads).toEqual([...shown[0].reads, { r0: 37, c0: 10, r1: 56, c1: 47 }]);
    expect(c.cellReads).toEqual(shown[0].reads);
    const union = new Set([...shown[0].hideCells, ...rectCells(hideRect({ r0: 37, c0: 10, r1: 56, c1: 47 }))]);
    const hide = new Set(c.hideCells);
    expect([...union].every((i) => hide.has(i))).toBe(true);
    // tidy: the notched union (cells + plate) becomes one clean rectangle, adding at most 30 %
    const b = cellsBox(c.hideCells)!;
    expect(Math.round(b.w * GRID) * Math.round(b.h * GRID)).toBe(c.hideCells.length);
    expect(c.hideCells.length).toBeLessThanOrEqual(union.size * 1.3);
  });
  it('finds the house-number plate next to a wrong Nano cell, and leaves the street sign to its own clue (the Zlín "32")', () => {
    const px = sign().fill({ r0: 32, c0: 77, r1: 39, c1: 85 }, YELLOW).fill({ r0: 34, c0: 79, r1: 37, c1: 83 }, [20, 20, 20]);
    const all = [...clues, { type: 'house_number' as const, text: '32', region: 'r0c1/bottom-left', confidence: 1 }];
    const snapped = snapShown(shownClues(all), px);
    const n32 = snapped.find((c) => c.text === '32')!;
    expect(n32.reads).toEqual([{ r0: 32, c0: 48, r1: 48, c1: 64 }, { r0: 32, c0: 77, r1: 39, c1: 85 }]);
  });
  it('two clues on one sign share its plate (QA Nov 28: "Třída Tomáše Bati" read just above the sign was left on bare wall)', () => {
    const px = sign().fill({ r0: 32, c0: 77, r1: 39, c1: 85 }, YELLOW).fill({ r0: 34, c0: 79, r1: 37, c1: 83 }, [20, 20, 20]);
    const snapped = snapShown(shownClues([
      { type: 'street_sign', text: 'Třída Tomáše Bati', region: 'r0c0/center', confidence: 0.9 }, // rows 16-32: above the sign
      { type: 'street_sign', text: 'Zlín-město', region: 'r1c0/top-right', confidence: 0.9 }, // on the sign: its own plate
      { type: 'house_number', text: '32', region: 'r0c1/center', confidence: 0.9 },
    ]), px);
    const plate = { r0: 37, c0: 10, r1: 56, c1: 47 };
    expect(snapped.find((c) => c.text === 'Třída Tomáše Bati')!.reads).toContainEqual(plate);
    expect(snapped.find((c) => c.text === 'Zlín-město')!.reads).toContainEqual(plate);
    // the house number still takes its own (unclaimed) plate, not the street sign
    const n32 = snapped.find((c) => c.text === '32')!;
    expect(n32.reads).toContainEqual({ r0: 32, c0: 77, r1: 39, c1: 85 });
    expect(n32.reads).not.toContainEqual(plate);
  });
  it('a group led by a landmark but holding a house number still searches nearby ("32 REVOLUCI" + "32")', () => {
    const px = sign().fill({ r0: 32, c0: 77, r1: 39, c1: 85 }, YELLOW).fill({ r0: 34, c0: 79, r1: 37, c1: 83 }, [20, 20, 20]);
    const snapped = snapShown(shownClues([
      { type: 'landmark', text: '32 REVOLUCI', region: 'top-right', confidence: 0.9 },
      { type: 'house_number', text: '32', region: 'r0c1/center', confidence: 0.9 },
    ]), px);
    expect(snapped).toHaveLength(1);
    expect(snapped[0].reads).toContainEqual({ r0: 32, c0: 77, r1: 39, c1: 85 });
  });
  it('a sign read only on the whole photo finds the plate in and around its rough cell (QA2 run C)', () => {
    const px = sign();
    const shown = shownClues([{ type: 'street_sign', text: 'Třída Tomáše Bati', region: 'center', confidence: 0.9 }]);
    const [c] = snapShown(shown, px);
    expect(c.reads).toEqual([{ r0: 37, c0: 10, r1: 56, c1: 47 }]);
    expect(c.cellReads).toEqual([]);
    expect(shown[0].hideCells.every((i) => c.hideCells.includes(i))).toBe(true); // the bare cell stays (rule 1)
    expect(rectCells({ r0: 37, c0: 10, r1: 56, c1: 47 }).every((i) => c.hideCells.includes(i))).toBe(true);
  });
  it('a white plate on red brick is found too (door sample, Nov 29: LARKSPUR LANE was left two-thirds visible)', () => {
    const BRICK: RGB = [178, 74, 52];
    const px = canvas(BRICK).fill({ r0: 25, c0: 65, r1: 35, c1: 92 }, [246, 244, 238]).fill({ r0: 27, c0: 67, r1: 33, c1: 90 }, [250, 250, 248]);
    for (const c0 of [69, 75, 81]) px.fill({ r0: 28, c0, r1: 32, c1: c0 + 4 }, [30, 30, 30]); // the letters
    // Nano's real cell for it: r0c1/center = rows 16-32, cols 64-80 (only the sign's top-left part)
    expect(snapRead(px, { r0: 16, c0: 64, r1: 32, c1: 80 })).toEqual({ r0: 25, c0: 65, r1: 35, c1: 92 });
    // a white wall or sky the size of the window is not a plate
    expect(snapRead(canvas([245, 245, 245]), { r0: 16, c0: 64, r1: 32, c1: 80 })).toBeNull();
  });
  it('a house number never takes the street sign another clue snapped to; it keeps its own area (door sample)', () => {
    const BRICK: RGB = [178, 74, 52];
    const px = canvas(BRICK).fill({ r0: 25, c0: 65, r1: 35, c1: 92 }, [246, 244, 238]);
    for (const c0 of [69, 75, 81]) px.fill({ r0: 28, c0, r1: 32, c1: c0 + 4 }, [30, 30, 30]);
    const snapped = snapShown(shownClues([
      { type: 'street_sign', text: 'LARKSPUR LANE', region: 'r0c1/center', confidence: 1 },
      { type: 'house_number', text: '27', region: 'r0c0/right', confidence: 0.95 },
    ]), px);
    const n27 = snapped.find((c) => c.text === '27')!;
    expect(n27.reads).toEqual([{ r0: 16, c0: 32, r1: 32, c1: 48 }]); // no plate added
    expect(snapped.find((c) => c.text === 'LARKSPUR LANE')!.reads).toContainEqual({ r0: 25, c0: 65, r1: 35, c1: 92 });
  });
  it('signs choose their nearby plate first: a house number listed before a rough-only street sign does not take it (door, Nov 29 14:10)', () => {
    const BRICK: RGB = [178, 74, 52];
    const px = canvas(BRICK).fill({ r0: 25, c0: 65, r1: 35, c1: 92 }, [246, 244, 238]);
    for (const c0 of [69, 75, 81]) px.fill({ r0: 28, c0, r1: 32, c1: c0 + 4 }, [30, 30, 30]);
    const shown = shownClues([
      { type: 'house_number', text: '27', region: 'r0c0/bottom-right', confidence: 0.95 }, // numbered 1, searched first before
      { type: 'street_sign', text: 'LARKSPUR LANE', region: 'right', confidence: 0.9 }, // whole-photo read only
    ]);
    const snapped = snapShown(shown, px);
    const sign = { r0: 25, c0: 65, r1: 35, c1: 92 };
    expect(snapped.find((c) => c.text === 'LARKSPUR LANE')!.reads).toEqual([sign]);
    expect(snapped.find((c) => c.text === '27')!.reads).not.toContainEqual(sign);
    // each outline carries only the numbers of clues whose own reading is in it
    const g = tagGroups(snapped);
    const onSign = g.find((x) => x.box.x * 96 <= 65 && (x.box.x + x.box.w) * 96 >= 92)!;
    expect(onSign.nums).toEqual([2]);
    // rule 1 still holds
    shown.forEach((c, i) => expect(c.hideCells.every((cell) => snapped[i].hideCells.includes(cell))).toBe(true));
  });
  it('a school crest searches nearby too (the navy crest patch on the school bag)', () => {
    const px = canvas(YELLOW).fill({ r0: 57, c0: 37, r1: 70, c1: 50 }, [36, 44, 92]);
    for (const c0 of [39, 44]) px.fill({ r0: 62, c0, r1: 66, c1: c0 + 3 }, WHITE);
    const [c] = snapShown(shownClues([{ type: 'school_crest', text: "St Aldwyn's PRIMARY", region: 'r1c0/center', confidence: 0.9 }]), px);
    expect(c.reads).toContainEqual({ r0: 57, c0: 37, r1: 70, c1: 50 });
  });
  it('a sign type with no plate nearby gains nothing', () => {
    const shown = shownClues([{ type: 'house_number', text: '32', region: 'r1c1/bottom-right', confidence: 1 }]);
    expect(snapShown(shown, sign())[0]).toBe(shown[0]);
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

describe('snapping only ever adds coverage (security: a wrong snap must not uncover the real text)', async () => {
  const cases = (await import('./hide-cases.json')).default as unknown as { photos: { id: string; clues: Parameters<typeof shownClues>[0] }[] };
  // synthetic photos with plates of several colours all over, so snaps (right and wrong) happen everywhere
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
  const busy = () => {
    const px = canvas(GREY);
    for (let k = 0; k < 40; k++) {
      const r0 = Math.floor(rnd() * 90), c0 = Math.floor(rnd() * 90), h = 3 + Math.floor(rnd() * 12), w = 3 + Math.floor(rnd() * 30);
      px.fill({ r0, c0, r1: Math.min(96, r0 + h), c1: Math.min(96, c0 + w) }, [BLUE, YELLOW, SKY, [200, 40, 40] as RGB, [30, 140, 60] as RGB][k % 5]);
      if (h > 4 && w > 4) px.fill({ r0: r0 + 2, c0: c0 + 2, r1: Math.min(96, r0 + 4), c1: Math.min(96, c0 + 4) }, WHITE);
    }
    return px;
  };
  const photos = [sign(), busy(), busy(), busy()];
  it('for every fixture photo, snapped hideCells contain the unsnapped ones', () => {
    let grew = 0;
    for (const p of cases.photos)
      for (const px of photos) {
        const shown = shownClues(p.clues);
        const snapped = snapShown(shown, px);
        shown.forEach((c, i) => {
          const s = new Set(snapped[i].hideCells);
          expect(c.hideCells.every((cell) => s.has(cell)), `${p.id} ${c.text}`).toBe(true);
          expect(c.reads.every((r) => snapped[i].reads.includes(r)), `${p.id} ${c.text}`).toBe(true);
          if (s.size > c.hideCells.length) grew++;
        });
      }
    expect(grew).toBeGreaterThan(0); // the synthetic photos really do trigger snaps
  });
});
