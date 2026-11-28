/** Turns raw on-device clues into what the screens show: numbered, de-duplicated, with photo cells. */
import type { Clue } from '../extract';
import { isNewClue, isStrong } from './engine';
import { looksLikeCoordinates } from '../attack';
import { cellsBox, clueCells, components, growRect, hideRect, readBox, rectBox, rectCells, sameRect, type Box, type Rect } from './regions';

export interface ShownClue {
  key: string;
  n: number | null; // number tag on the photo; null = low risk (not tagged)
  text: string;
  type: Clue['type'];
  members: Clue[]; // the raw clues folded into this one (e.g. full-image + closer-look reads)
  cells: number[]; // where Nano read it (the read cells of the members used for placing it)
  /** Fine read boxes (closer-look cells) used for hiding: one area each, never merged into one bounding box. */
  reads: Rect[];
  /** Set when `reads` were snapped to plates (snap.ts): Nano's own cells, which "Hide more" also grows. */
  cellReads?: Rect[];
  /** No fine read: the whole-photo 3x3 cell, drawn dashed as "roughly here". Never hidden by default. */
  rough: Rect | null;
  /** What "Hide" pre-fills: the union of hideRect(read) over `reads`. Empty for a rough-only clue. */
  hideCells: number[];
  why: string;
}

const uniqRects = (rs: Rect[]) => rs.filter((r, i) => rs.findIndex((o) => sameRect(o, r)) === i);
/** Read boxes of a set of raw reads, split into fine and coarse. */
function placeReads(g: Clue[]): { reads: Rect[]; rough: Rect | null; cells: number[] } {
  const boxes = g.map((c) => readBox(c.region)).filter((b) => b != null);
  const reads = uniqRects(boxes.filter((b) => b.quality === 'fine').map((b) => b.rect));
  const coarse = uniqRects(boxes.filter((b) => b.quality === 'coarse').map((b) => b.rect));
  // closer-look reads are 2x finer per side than whole-photo reads: when there are any, they alone place the clue
  const placed = reads.length ? reads : coarse;
  return { reads, rough: reads.length ? null : coarse[0] ?? null, cells: [...new Set(placed.flatMap(rectCells))] };
}

const TYPE_NAME: Record<Clue['type'], string> = {
  house_number: 'House number',
  street_sign: 'Street sign',
  school_crest: 'School name',
  shop_sign: 'Sign',
  landmark: 'Landmark',
  license_plate: 'Number plate',
  architecture: 'Building',
  vegetation: 'Plants',
  window_view: 'Window view',
  other: 'Detail',
};
const WHY: Record<Clue['type'], string> = {
  house_number: 'Narrows a street down to one door',
  street_sign: 'Names the street',
  school_crest: 'Names a school, and schools are easy to look up',
  shop_sign: 'Names a place that can be looked up',
  landmark: 'A place that can be looked up',
  license_plate: 'Can point to a region',
  architecture: 'Common detail, says little on its own',
  vegetation: 'Common detail, says little on its own',
  window_view: 'Can help match a view',
  other: 'Says little on its own',
};
export const typeName = (t: Clue['type']) => TYPE_NAME[t];

/** The stranger's reasoning often ends with a period; the UI adds its own. */
const tidyWhy = (s: string) => s.trim().replace(/[.\s]+$/, '');

export function shownClues(clues: Clue[], reasoning: { clue: string; inference: string }[] = []): ShownClue[] {
  const strong = clues.filter(isStrong).sort((a, b) => b.text.length - a.text.length);
  const groups: Clue[][] = [];
  for (const c of strong) {
    // fold a clue into a longer one that already says the same thing ("Zlín-město" into "Třída Tomáše Bati Zlín-město")
    const g = groups.find((gr) => !isNewClue(c, [gr[0]]));
    if (g) g.push(c);
    else groups.push([c]);
  }
  const out: ShownClue[] = groups.map((g, i) => {
    const { reads, rough, cells } = placeReads(g);
    const reason = reasoning.find((r) => r.clue && (r.clue.includes(g[0].text) || g[0].text.includes(r.clue)));
    return {
      key: `s${i}`,
      n: i + 1,
      text: g[0].text,
      type: g[0].type,
      members: g,
      cells,
      reads,
      rough,
      hideCells: [...new Set(reads.flatMap((r) => rectCells(hideRect(r))))],
      why: looksLikeCoordinates(g[0].text) ? 'Map coordinates printed on the photo: they point at the exact place. Kept on this device, never sent to the stranger' : tidyWhy(reason?.inference || WHY[g[0].type]),
    };
  });
  // shortest numbers for the most specific things: house numbers and street names first
  const order = ['house_number', 'street_sign', 'school_crest', 'shop_sign', 'landmark', 'license_plate'];
  out.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  out.forEach((c, i) => (c.n = i + 1));
  const said = out.flatMap((g) => g.members);
  const weak = clues
    .filter((c) => !isStrong(c))
    // don't list a weak read of something already shown as a strong clue ("Zlín-město" twice)
    .filter((c, i, all) => isNewClue(c, said) && isNewClue(c, all.slice(0, i)))
    .slice(0, 4)
    .map((c, i): ShownClue => ({ key: `w${i}`, n: null, text: c.text, type: c.type, members: [c], cells: clueCells(c.region), reads: [], rough: null, hideCells: [], why: WHY[c.type] }));
  return [...out, ...weak];
}

export interface TagGroup {
  box: Box;
  nums: number[];
  atBottom: boolean; // true = tags at top-right
  /** Dashed: only roughly here (a whole-photo read), not what Hide covers. */
  rough?: boolean;
}
export function tagGroups(shown: ShownClue[]): TagGroup[] {
  const groups: TagGroup[] = [];
  const add = (box: Box, n: number | null, rough: boolean) => {
    const same = groups.find((g) => g.box.x === box.x && g.box.y === box.y && g.box.w === box.w && g.box.h === box.h);
    if (same) {
      if (n != null && !same.nums.includes(n)) same.nums.push(n);
      same.rough = same.rough && rough;
    } else groups.push({ box, nums: n == null ? [] : [n], atBottom: false, rough });
  };
  for (const c of shown) {
    if (c.n == null) continue;
    // draw exactly what "Hide" pre-fills: one outline per connected area (a clue read in two far-apart places
    // gets two outlines, never one box spanning both). The number goes on the first area.
    // a plate found on the photo (snap.ts) is where the clue really is: its outline gets the number first
    const plates = c.cellReads ? c.reads.filter((r) => !c.cellReads!.some((o) => sameRect(o, r))) : [];
    const onPlate = (b: Box) => plates.some((r) => { const p = rectBox(r); return p.x >= b.x - 1e-9 && p.y >= b.y - 1e-9 && p.x + p.w <= b.x + b.w + 1e-9 && p.y + p.h <= b.y + b.h + 1e-9; });
    const areas = components(new Set(c.hideCells)).map(cellsBox).filter((b) => b != null)
      .sort((a, b) => Number(onPlate(b)) - Number(onPlate(a)) || a.y - b.y || a.x - b.x);
    if (areas.length) areas.forEach((b, k) => add(b, k === 0 ? c.n : null, false));
    else if (c.rough) add(rectBox(c.rough), c.n, true);
  }
  // tags sit in each box's top-left corner; if two corners are close, the smaller box's tags go to its top-right
  const near = (a: Box, b: Box) => Math.abs(a.x - b.x) < 0.07 && Math.abs(a.y - b.y) < 0.07;
  for (const g of groups) {
    const clash = groups.find((o) => o !== g && !o.atBottom && o.nums.length && near(o.box, g.box));
    if (clash && g.nums.length && g.box.w * g.box.h <= clash.box.w * clash.box.h) g.atBottom = true;
  }
  return groups;
}

/**
 * "Hide more" after a re-check: grow, by one step, only the areas of clues the re-check could still read, and add the
 * default area wherever the re-check read a strong clue on a fine cell. Bounded: each area stops at MAX_SIDE, and
 * nothing is ever bounding-boxed across the photo. A rough-only clue adds nothing (the user brushes it).
 */
export function hideMoreCells(before: ShownClue[], afterClues: Clue[], hidden: Set<number>, place: (s: ShownClue[]) => ShownClue[] = (s) => s): Set<number> {
  const still = stillReadable(before, afterClues);
  const out = new Set(hidden);
  for (const c of before) {
    if (!still.has(c.key)) continue;
    const reads = [...c.reads, ...(c.cellReads ?? [])].filter((r, i, all) => all.findIndex((o) => sameRect(o, r)) === i);
    for (const r of reads) rectCells(growRect(r, hidden)).forEach((i) => out.add(i));
  }
  // `place` snaps the re-check's reads to their plates (snap.ts), the same way the first areas were placed
  for (const c of place(shownClues(afterClues))) if (c.n != null) c.hideCells.forEach((i) => out.add(i));
  return out;
}

/** Which earlier clues the re-check could still read. */
export function stillReadable(before: ShownClue[], afterClues: Clue[]): Set<string> {
  const strongAfter = afterClues.filter(isStrong);
  return new Set(before.filter((c) => c.n != null && c.members.some((m) => !isNewClue(m, strongAfter))).map((c) => c.key));
}

/**
 * The result-screen number of a clue line that was sent, so the proof page's "exactly as sent" list uses the same
 * numbers as the photo tags. The sent text is raw ("32 REVOLUCI"), the shown clue may be a shorter member ("32").
 * null = no numbered clue on the result screen says this (a weak clue, or one first read after hiding).
 */
export function shownNumber(sent: Clue, shown: ShownClue[]): number | null {
  const same = (a: Clue, b: Clue) => !isNewClue(a, [b]) || !isNewClue(b, [a]);
  const hit = shown.find((s) => s.n != null && s.members.some((m) => m.text === sent.text && m.type === sent.type))
    ?? shown.find((s) => s.n != null && s.members.some((m) => same(m, sent)));
  return hit?.n ?? null;
}
