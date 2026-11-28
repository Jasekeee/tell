/** Turns raw on-device clues into what the screens show: numbered, de-duplicated, with photo cells. */
import type { Clue } from '../extract';
import { isNewClue, isStrong } from './engine';
import { looksLikeCoordinates } from '../attack';
import { cellsBox, clueCells, defaultHideCells, fillBox, type Box } from './regions';

export interface ShownClue {
  key: string;
  n: number | null; // number tag on the photo; null = low risk (not tagged)
  text: string;
  type: Clue['type'];
  members: Clue[]; // the raw clues folded into this one (e.g. full-image + closer-look reads)
  cells: number[];
  hideCells: number[];
  why: string;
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
    // closer-look (tile) reads have a 4x finer position than whole-photo reads: prefer them
    const precise = g.filter((c) => c.region.includes('/'));
    const placed = precise.length ? precise : g;
    const cells = [...new Set(placed.flatMap((c) => clueCells(c.region)))];
    const reason = reasoning.find((r) => r.clue && (r.clue.includes(g[0].text) || g[0].text.includes(r.clue)));
    return {
      key: `s${i}`,
      n: i + 1,
      text: g[0].text,
      type: g[0].type,
      members: g,
      cells,
      hideCells: fillBox([...new Set(placed.flatMap(defaultHideCells))]),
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
    .map((c, i): ShownClue => ({ key: `w${i}`, n: null, text: c.text, type: c.type, members: [c], cells: clueCells(c.region), hideCells: [], why: WHY[c.type] }));
  return [...out, ...weak];
}

export interface TagGroup { box: Box; nums: number[]; atBottom: boolean /* true = tags at top-right */ }
export function tagGroups(shown: ShownClue[]): TagGroup[] {
  const groups: TagGroup[] = [];
  for (const c of shown) {
    if (c.n == null) continue;
    // draw the area Tell would hide (the cells plus a margin): Nano's grid cell is only roughly where the thing is,
    // so the bare cell often sat beside the sign. What is boxed here is exactly what "Hide" pre-fills.
    const box = cellsBox(c.hideCells.length ? c.hideCells : c.cells);
    if (!box) continue;
    const same = groups.find((g) => g.box.x === box.x && g.box.y === box.y && g.box.w === box.w && g.box.h === box.h);
    if (same) same.nums.push(c.n);
    else groups.push({ box, nums: [c.n], atBottom: false });
  }
  // tags sit in each box's top-left corner; if two corners are close, the smaller box's tags go to its top-right
  const near = (a: Box, b: Box) => Math.abs(a.x - b.x) < 0.07 && Math.abs(a.y - b.y) < 0.07;
  for (const g of groups) {
    const clash = groups.find((o) => o !== g && !o.atBottom && near(o.box, g.box));
    if (clash && g.box.w * g.box.h <= clash.box.w * clash.box.h) g.atBottom = true;
  }
  return groups;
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
