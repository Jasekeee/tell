/**
 * Clue regions → cells of a 12x12 grid over the photo.
 * Full-image clues come on a 3x3 grid (each cell = a 4x4 block here).
 * Tile clues come as "r{row}c{col}/{3x3 cell}" inside one quarter (each = a 2x2 block here).
 * The grid is coarse on purpose: Nano reports cells, not boxes. The re-check after hiding is what
 * proves a clue is really gone.
 */
import type { Clue } from '../extract';

export const GRID = 12;
const CELL3 = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'];

export const cellIndex = (row: number, col: number) => row * GRID + col;
export const cellRC = (i: number) => ({ row: Math.floor(i / GRID), col: i % GRID });
const block = (r0: number, c0: number, n: number) => {
  const out: number[] = [];
  for (let r = r0; r < r0 + n; r++) for (let c = c0; c < c0 + n; c++) out.push(cellIndex(r, c));
  return out;
};

/** The 12x12 cells a clue's region covers. Unknown region → [] (listed, not drawn on the photo). */
export function clueCells(region: string): number[] {
  const tile = region.match(/^r([01])c([01])\/(.+)$/);
  if (tile) {
    const k = CELL3.indexOf(tile[3]);
    if (k < 0) return [];
    // a tile cell is 1/6 of the photo = a 2x2 block here
    return block((Number(tile[1]) * 3 + Math.floor(k / 3)) * 2, (Number(tile[2]) * 3 + (k % 3)) * 2, 2);
  }
  const k = CELL3.indexOf(region);
  if (k < 0) return [];
  return block(Math.floor(k / 3) * 4, (k % 3) * 4, 4); // a full-image cell is 1/3 = 4x4 here
}

function dilate(cells: Iterable<number>, dr: number, dc: number): number[] {
  const out = new Set<number>();
  for (const i of cells) {
    const { row, col } = cellRC(i);
    for (let r = row - dr; r <= row + dr; r++)
      for (let c = col - dc; c <= col + dc; c++) if (r >= 0 && r < GRID && c >= 0 && c < GRID) out.add(cellIndex(r, c));
  }
  return [...out];
}

/**
 * Cells to hide by default: the clue's cells plus a margin, because Nano's grid cell is only
 * roughly where the thing is. Wide things (signs, plates) get extra margin sideways.
 */
export function defaultHideCells(c: Clue): number[] {
  const base = clueCells(c.region);
  // house numbers too: they're small, and Nano's cell inside a close-up is often one or two cells off sideways
  const wide = ['street_sign', 'shop_sign', 'license_plate', 'house_number'].includes(c.type);
  return dilate(base, 1, wide ? 2 : 1);
}

/** "Hide more": grow an area that didn't cover its clue, by one more cell up/down and two sideways. */
export const widerHideCells = (cells: number[]) => fillBox(dilate(cells, 1, 2));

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
  const rs = cells.map((i) => cellRC(i).row);
  const cs = cells.map((i) => cellRC(i).col);
  const r0 = Math.min(...rs), r1 = Math.max(...rs), c0 = Math.min(...cs), c1 = Math.max(...cs);
  return { x: c0 / GRID, y: r0 / GRID, w: (c1 - c0 + 1) / GRID, h: (r1 - r0 + 1) / GRID };
}

/** Every cell inside the bounding box of `cells`: no holes for the original to show through. */
export function fillBox(cells: number[]): number[] {
  const b = cellsBox(cells);
  if (!b) return [];
  const r0 = Math.round(b.y * GRID), c0 = Math.round(b.x * GRID);
  const out: number[] = [];
  for (let r = r0; r < r0 + Math.round(b.h * GRID); r++) for (let c = c0; c < c0 + Math.round(b.w * GRID); c++) out.push(cellIndex(r, c));
  return out;
}
