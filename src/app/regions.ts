/**
 * Where a clue is on the photo, and what "Hide" covers. The full spec, with worked cases, is
 * docs/hide-spec.md; src/app/hide-cases.json holds golden cases the iOS port tests against.
 *
 * The photo is a GRID x GRID mask of cells (row-major index = row * GRID + col).
 * Gemini Nano reports coarse positions, not boxes:
 *   - a whole-photo read gives a 3x3 cell ("top-left" … "bottom-right"): 1/3 of the photo per side.
 *     That is too rough to hide by default (it would grey out 11 % of the photo for one small sign),
 *     so it is only drawn as a dashed "roughly here" box and the user brushes over it.
 *   - a closer-look read gives "r{0,1}c{0,1}/{3x3 cell}": 1/6 of the photo per side. That is the box we hide,
 *     plus PAD of its size on every side.
 * "Hide more" grows each area that is still readable by STEP cells per side, up to MAX_SIDE. Areas are never
 * bounding-boxed together: a clue read in two places gets two areas.
 */
import type { Clue } from '../extract';

export const GRID = 96;
/** Safety padding on every side, as a fraction of the box's own size (owner spec: 15–20 %). */
export const PAD = 0.18;
/** "Hide more": growth per side per step, in cells (1/24 of the photo). */
export const STEP = 4;
/** "Hide more" never grows an area past this many cells per side (1/3 of the photo). */
export const MAX_SIDE = 32;

const CELL3 = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'];
const THIRD = GRID / 3; // 32
const SIXTH = GRID / 6; // 16

export const cellIndex = (row: number, col: number) => row * GRID + col;
export const cellRC = (i: number) => ({ row: Math.floor(i / GRID), col: i % GRID });

/** A box in cells: rows r0..r1-1, columns c0..c1-1 (end-exclusive). */
export interface Rect { r0: number; c0: number; r1: number; c1: number }
/** fine = a closer-look tile cell (or a better box); coarse = a whole-photo 3x3 cell. */
export interface ReadBox { rect: Rect; quality: 'fine' | 'coarse' }

/** Where Nano says it read a clue. Unknown region → null (listed, not drawn on the photo). */
export function readBox(region: string): ReadBox | null {
  const tile = region.match(/^r([01])c([01])\/(.+)$/);
  if (tile) {
    const k = CELL3.indexOf(tile[3]);
    if (k < 0) return null;
    const r0 = (Number(tile[1]) * 3 + Math.floor(k / 3)) * SIXTH, c0 = (Number(tile[2]) * 3 + (k % 3)) * SIXTH;
    return { rect: { r0, c0, r1: r0 + SIXTH, c1: c0 + SIXTH }, quality: 'fine' };
  }
  const k = CELL3.indexOf(region);
  if (k < 0) return null;
  const r0 = Math.floor(k / 3) * THIRD, c0 = (k % 3) * THIRD;
  return { rect: { r0, c0, r1: r0 + THIRD, c1: c0 + THIRD }, quality: 'coarse' };
}

/** Every cell of a rect (clipped to the photo). */
export function rectCells(r: Rect): number[] {
  const out: number[] = [];
  for (let row = Math.max(0, r.r0); row < Math.min(GRID, r.r1); row++)
    for (let col = Math.max(0, r.c0); col < Math.min(GRID, r.c1); col++) out.push(cellIndex(row, col));
  return out;
}

/** The read cells of a region (where Nano said it is), for drawing and tests. */
export const clueCells = (region: string): number[] => {
  const b = readBox(region);
  return b ? rectCells(b.rect) : [];
};

/** One side: grow a span of n cells to `total`, the extra split floor/ceil (before/after). */
function growSpan(a0: number, a1: number, total: number): [number, number] {
  const extra = total - (a1 - a0);
  const before = Math.floor(extra / 2);
  return [Math.max(0, a0 - before), Math.min(GRID, a1 + (extra - before))];
}
const padOf = (n: number) => Math.max(1, Math.round(PAD * n));
/** The side after padding and `step` Hide-more steps: never shrinks below the padded side, never grows past MAX_SIDE. */
function sideAt(n: number, step: number): number {
  const padded = n + 2 * padOf(n);
  return Math.max(padded, Math.min(MAX_SIDE, padded + 2 * STEP * step));
}

/** The area hidden for one fine read: its box + PAD on each side (+ STEP per Hide-more step), clipped to the photo. */
export function hideRect(read: Rect, step = 0): Rect {
  const [r0, r1] = growSpan(read.r0, read.r1, sideAt(read.r1 - read.r0, step));
  const [c0, c1] = growSpan(read.c0, read.c1, sideAt(read.c1 - read.c0, step));
  return { r0, c0, r1, c1 };
}

/** The default hide cells of one raw read. A coarse (whole-photo) read hides nothing by itself. */
export function readHideCells(c: Clue, step = 0): number[] {
  const b = readBox(c.region);
  return b && b.quality === 'fine' ? rectCells(hideRect(b.rect, step)) : [];
}

/**
 * How far "Hide more" has already grown the area of `read` inside `hidden`: the largest step whose area is fully
 * hidden, or -1 if not even the default area is. Derived from the mask, so the user's own brushing counts.
 */
export function stepOf(read: Rect, hidden: Set<number>): number {
  let s = -1;
  for (let k = 0; k < 64; k++) {
    if (!rectCells(hideRect(read, k)).every((i) => hidden.has(i))) break;
    s = k;
    if (k > 0 && sameRect(hideRect(read, k), hideRect(read, k - 1))) break; // reached MAX_SIDE
  }
  return s;
}
export const sameRect = (a: Rect, b: Rect) => a.r0 === b.r0 && a.c0 === b.c0 && a.r1 === b.r1 && a.c1 === b.c1;

/** The area "Hide more" adds for one read: one step past what is already hidden around it. */
export const growRect = (read: Rect, hidden: Set<number>): Rect => hideRect(read, stepOf(read, hidden) + 1);

/** A tidy area may add at most this share over the pieces it replaces (owner spec: clean rectangles, ≤ 30 % more). */
export const TIDY_MAX = 0.3;

/**
 * Clean shapes: each 4-connected group of cells becomes its bounding rectangle when that adds at most TIDY_MAX over
 * the group (an L or a step under a sign); otherwise the group stays as it is. Separate groups are never joined,
 * and nothing is ever removed.
 */
export function tidyCells(cells: Iterable<number>): number[] {
  const out = new Set<number>();
  for (const comp of components(new Set(cells))) {
    const b = cellsBox(comp)!;
    const rect = { r0: Math.round(b.y * GRID), c0: Math.round(b.x * GRID), r1: Math.round((b.y + b.h) * GRID), c1: Math.round((b.x + b.w) * GRID) };
    const box = (rect.r1 - rect.r0) * (rect.c1 - rect.c0);
    (box <= comp.length * (1 + TIDY_MAX) ? rectCells(rect) : comp).forEach((i) => out.add(i));
  }
  return [...out];
}

/** The hide cells of one clue: the union of its areas, tidied. */
export const areaCells = (rects: Rect[]): number[] => tidyCells(rects.flatMap((r) => rectCells(r)));

/** A square brush of `size` cells centred on (row, col), clipped to the photo. */
export function brushRect(row: number, col: number, size: number): Rect {
  const r0 = row - Math.floor(size / 2), c0 = col - Math.floor(size / 2);
  return { r0, c0, r1: r0 + size, c1: c0 + size };
}

/** Connected groups of cells (4-neighbour), for one "Hidden" label per group. */
export function components(cells: Set<number>): number[][] {
  const seen = new Set<number>();
  const out: number[][] = [];
  for (const start of cells) {
    if (seen.has(start)) continue;
    const comp: number[] = [];
    const stack = [start];
    seen.add(start);
    while (stack.length) {
      const i = stack.pop()!;
      comp.push(i);
      const { row, col } = cellRC(i);
      for (const [r, c] of [[row - 1, col], [row + 1, col], [row, col - 1], [row, col + 1]]) {
        const j = cellIndex(r, c);
        if (r >= 0 && r < GRID && c >= 0 && c < GRID && cells.has(j) && !seen.has(j)) {
          seen.add(j);
          stack.push(j);
        }
      }
    }
    out.push(comp);
  }
  return out;
}

export interface Box { x: number; y: number; w: number; h: number } // fractions 0..1

export function cellsBox(cells: number[]): Box | null {
  if (!cells.length) return null;
  let r0 = GRID, r1 = -1, c0 = GRID, c1 = -1;
  for (const i of cells) {
    const { row, col } = cellRC(i);
    if (row < r0) r0 = row;
    if (row > r1) r1 = row;
    if (col < c0) c0 = col;
    if (col > c1) c1 = col;
  }
  return { x: c0 / GRID, y: r0 / GRID, w: (c1 - c0 + 1) / GRID, h: (r1 - r0 + 1) / GRID };
}
export const rectBox = (r: Rect): Box => ({ x: r.c0 / GRID, y: r.r0 / GRID, w: (r.c1 - r.c0) / GRID, h: (r.r1 - r.r0) / GRID });

/** Horizontal runs of hidden cells per row, [row, c0, c1) — for painting and drawing without seams. */
export function rowRuns(cells: Set<number>): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let row = 0; row < GRID; row++) {
    let start = -1;
    for (let col = 0; col <= GRID; col++) {
      const on = col < GRID && cells.has(cellIndex(row, col));
      if (on && start < 0) start = col;
      else if (!on && start >= 0) {
        out.push([row, start, col]);
        start = -1;
      }
    }
  }
  return out;
}

/** Share of the photo that is hidden, 0..1. */
export const hiddenFraction = (cells: Set<number> | number[]) => (Array.isArray(cells) ? new Set(cells).size : cells.size) / (GRID * GRID);
