/** Turns raw on-device clues into what the screens show: numbered, de-duplicated, with photo cells. */
import type { Clue } from '../extract';
import { displayType, isNewClue, isStrong } from './engine';
export { displayType };
import { looksLikeCoordinates } from '../attack';
import { areaCells, cellsBox, clueCells, components, GRID, growRect, hideRect, readBox, rectBox, rectCells, sameRect, tidyCells, type Box, type Rect } from './regions';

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

/** typeName for one raw clue (a reading-screen line or a sent line), consistent with the result screen. */
export const clueTypeName = (c: Pick<Clue, 'type' | 'text'>) => TYPE_NAME[displayType(c)];
/** The most specific type in a group: a house number beats the street it's on, a street sign beats a "shop sign" read. */
const TYPE_RANK: Clue['type'][] = ['house_number', 'street_sign', 'school_crest', 'license_plate', 'shop_sign', 'landmark', 'window_view', 'architecture', 'vegetation', 'other'];
const groupType = (g: Clue[]): Clue['type'] =>
  g.map(displayType).sort((a, b) => TYPE_RANK.indexOf(a) - TYPE_RANK.indexOf(b))[0];

/** Words that make a sign a street name, in the languages of the eval set and the usual others. CJK: by character. */
const STREET_WORDS = new Set(
  ('street st str road rd avenue ave av lane ln drive dr boulevard blvd way place pl square sq court ct close crescent terrace row highway hwy ' +
    'ulice ul ulica trida namesti nabrezi rue chemin allee strasse weg gasse platz calle avenida paseo plaza via viale piazza corso rua praca ' +
    'caddesi sokak cad sk utca ut ter katu gatan vagen vej gade straat laan plein steeg ' +
    'улица ул проспект пр переулок пер шоссе бульвар площадь набережная вулиця кошеси кошесi даңгылы').split(' '),
);
const isStreetName = (text: string) => {
  const words = text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return words.some((w) => STREET_WORDS.has(w)) || /[路街道通]|대로|길/.test(text);
};
/** Why a clue matters, fitted to what it says: a sign without a street word ("Zlín-město") names an area, not a street. */
function whyFor(type: Clue['type'], text: string): string {
  if (type === 'street_sign' && !isStreetName(text)) return 'Names a street or an area that can be looked up';
  return WHY[type];
}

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
    const type = groupType(g);
    const reason = reasoning.find((r) => r.clue && (r.clue.includes(g[0].text) || g[0].text.includes(r.clue)));
    return {
      key: `s${i}`,
      n: i + 1,
      text: g[0].text,
      type,
      members: g,
      cells,
      reads,
      rough,
      hideCells: [...new Set(reads.flatMap((r) => rectCells(hideRect(r))))], // tidied below, within the budget
      why: looksLikeCoordinates(g[0].text) ? 'Map coordinates printed on the photo: they point at the exact place. Kept on this device, never sent to the stranger' : tidyWhy(reason?.inference || whyFor(type, g[0].text)),
    };
  });
  // shortest numbers for the most specific things: house numbers and street names first
  const order = ['house_number', 'street_sign', 'school_crest', 'shop_sign', 'landmark', 'license_plate'];
  out.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type));
  out.forEach((c, i) => (c.n = i + 1));
  tidyWithin(out.map((c) => c.hideCells)).forEach((cells, k) => (out[k].hideCells = cells)); // clean shapes, within budget
  roughWithin(out);
  // a weak read whose words contain a strong clue's words, or are contained in them ("32 REVOLUCI" and the house
  // number "32"), is that clue: fold it in (so the proof page numbers it the same) instead of calling it low risk.
  // It adds no hide area: placement stays with the strong reads.
  const weakAll = clues.filter((c) => !isStrong(c));
  const folded = new Set<Clue>();
  for (const w of weakAll) {
    const home = out.find((g) => g.members.some((m) => sameWords(w.text, m.text)));
    if (home) {
      home.members.push(w);
      folded.add(w);
    }
  }
  const said = out.flatMap((g) => g.members);
  const weak = weakAll
    .filter((c) => !folded.has(c))
    // don't list a weak read of something already shown as a strong clue ("Zlín-město" twice)
    .filter((c, i, all) => isNewClue(c, said) && isNewClue(c, all.slice(0, i)))
    .slice(0, 4)
    .map((c, i): ShownClue => ({ key: `w${i}`, n: null, text: c.text, type: displayType(c), members: [c], cells: clueCells(c.region), reads: [], rough: null, hideCells: [], why: whyFor(displayType(c), c.text) }));
  return [...out, ...weak];
}

const words = (s: string) => new Set(s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean));
/** One text's words all appear in the other's (either way round), e.g. "32 REVOLUCI" and "32". */
export function sameWords(a: string, b: string): boolean {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return false;
  // the shorter side must say something: a lone letter ("S") folds nothing
  const inside = (x: Set<string>, y: Set<string>) => [...x].join('').length >= 2 && [...x].every((t) => y.has(t));
  return inside(A, B) || inside(B, A);
}

export interface TagGroup {
  box: Box;
  nums: number[];
  atBottom: boolean; // true = tags at top-right
  /** Dashed: only roughly here (a whole-photo read), not what Hide covers. */
  rough?: boolean;
}
/** The default mask (all clues) never grows past this share of the photo by tidying. */
export const DEFAULT_MAX = 0.25;
/**
 * Clean shapes, within a budget. `raw[k]` = clue k's cells. Each clue's tidy shape (tidyCells: an L or a step becomes
 * its bounding rectangle when that adds <= 30 %) is accepted in order of fewest added cells (ties: lower k), as long
 * as the union of all clues' cells stays <= DEFAULT_MAX of the photo; otherwise that clue keeps its raw cells.
 * Never removes a cell.
 */
export function tidyWithin(raw: number[][]): number[][] {
  const tidy = raw.map((c) => tidyCells(c));
  const pick = raw.map((c) => c);
  const order = raw.map((_, k) => k).sort((a, b) => tidy[a].length - raw[a].length - (tidy[b].length - raw[b].length) || a - b);
  for (const k of order) {
    if (tidy[k].length === raw[k].length) continue;
    const prev = pick[k];
    pick[k] = tidy[k];
    if (new Set(pick.flat()).size > DEFAULT_MAX * GRID * GRID) pick[k] = prev;
  }
  return pick;
}

/**
 * A strong clue read only on the whole photo is pre-hidden with its bare 3x3 cell (no padding, 1/9 of the photo),
 * in display order, as long as all clues' cells together stay <= DEFAULT_MAX of the photo; otherwise it keeps no
 * area (dashed, brush hint). Judge Nov 29: the street name, the most important clue, was left unchecked.
 */
function roughWithin(out: ShownClue[]) {
  const all = new Set(out.flatMap((c) => c.hideCells));
  for (const c of out) {
    if (c.n == null || c.hideCells.length || !c.rough) continue;
    const cells = rectCells(c.rough);
    const total = new Set([...all, ...cells]).size;
    if (total > DEFAULT_MAX * GRID * GRID) continue;
    c.hideCells = cells;
    cells.forEach((i) => all.add(i));
  }
}

/** Outlines this alike are drawn as one. */
export const SAME_IOU = 0.6;
/** An outline at least this much inside another (share of the smaller one's area) is drawn as part of it. */
export const INSIDE_SHARE = 0.5;
function inter(a: Box, b: Box): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w <= 0 || h <= 0 ? 0 : w * h;
}
function iou(a: Box, b: Box): number {
  const i = inter(a, b);
  return i ? i / (a.w * a.h + b.w * b.h - i) : 0;
}
/** Two outlines are drawn as one when nearly the same (IoU) or when the smaller is mostly inside the larger. */
const alike = (a: Box, b: Box) => iou(a, b) >= SAME_IOU || inter(a, b) >= INSIDE_SHARE * Math.min(a.w * a.h, b.w * b.h) - 1e-12;
export function tagGroups(shown: ShownClue[]): TagGroup[] {
  const groups: TagGroup[] = [];
  const add = (box: Box, n: number | null, rough: boolean) => {
    // two clues on the same sign (IoU >= SAME_IOU): one outline around both, their tags side by side
    const same = groups.find((g) => g.rough === rough && alike(g.box, box));
    if (same) {
      if (n != null && !same.nums.includes(n)) same.nums.push(n);
      const x0 = Math.min(same.box.x, box.x), y0 = Math.min(same.box.y, box.y);
      same.box = { x: x0, y: y0, w: Math.max(same.box.x + same.box.w, box.x + box.w) - x0, h: Math.max(same.box.y + same.box.h, box.y + box.h) - y0 };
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
    // the number on EVERY area of the clue: an area merged into another clue's outline must not leave the clue's own
    // area untagged (door sample, Nov 29: LARKSPUR LANE's box had no tag)
    if (areas.length) areas.forEach((b) => add(b, c.n, false));
    else if (c.rough) add(rectBox(c.rough), c.n, true);
  }
  for (const g of groups) g.nums.sort((a, b) => a - b);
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
    areaCells(reads.map((r) => growRect(r, hidden))).forEach((i) => out.add(i));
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
