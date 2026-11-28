/**
 * Snap a hide area to the sign it sits on, on this device, from the photo's own pixels (no model, no network).
 * Most location text is printed on a plate of one strong colour (blue street signs, yellow house-number plates,
 * green road signs). If Nano's closer-look cell holds enough of one strong colour, we flood-fill that colour
 * nearby and, when the result looks like a plate (compact, not a whole wall), use its edges as the clue's box.
 * Otherwise nothing changes and the padded cell stays. Exact rules: docs/hide-spec.md, "Snapping".
 */
import { GRID, hideRect, rectCells, sameRect, type Rect } from './regions';
import type { ShownClue } from './clueview';

/** Samples per cell side: the snap works on a (GRID*RES)^2 thumbnail stretched to the grid (192 x 192). */
export const RES = 2;
const N = GRID * RES;
export const SNAP = {
  seedSat: 0.35, // a seed is a strongly coloured sample: saturation >= this …
  seedVal: 0.25, // … and not dark
  seedShare: 0.08, // the read cell must be at least this share seeds of the winning hue
  fillSat: 0.25, // the flood fill accepts saturation >= this …
  fillDist: 70, // … within this RGB distance of the seeds' mean colour
  minSamples: 48, // a plate has at least this many filled samples (12 cells)
  minFill: 0.45, // filled samples / bounding box: a plate is mostly its colour (letters make the holes)
  maxShare: 0.08, // the plate's bounding box is at most this share of the photo
  minSolid: 0.85, // plate + the holes it fully encloses / bounding box: a plate is a solid shape, a patch of sky is not
  minText: 0.02, // enclosed holes / bounding box: a plate has letters on it
} as const;

export interface Pixels { n: number; data: Uint8ClampedArray } // RGBA, n x n

/** DEV only: ?snap=0 turns snapping off, to compare with Nano's cells alone. */
export const SNAP_ON = !(import.meta.env.DEV && typeof location !== 'undefined' && new URLSearchParams(location.search).get('snap') === '0');

const cache = new WeakMap<Blob, Promise<Pixels | null>>();
const ready = new WeakMap<Blob, Pixels | null>();
/** The thumbnail if loadPixels already finished for this photo (so a screen can place areas on its first render). */
export const pixelsNow = (file: Blob): Pixels | null => ready.get(file) ?? null;
/** The photo as an n x n RGBA thumbnail, upright (EXIF orientation applied, as in redact.ts). null if it can't be decoded. */
export function loadPixels(file: Blob): Promise<Pixels | null> {
  let p = cache.get(file);
  if (!p) {
    p = (async () => {
      try {
        const bmp = await createImageBitmap(file, { imageOrientation: 'from-image', resizeWidth: N, resizeHeight: N, resizeQuality: 'medium' });
        const c = document.createElement('canvas');
        c.width = c.height = N;
        const ctx = c.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(bmp, 0, 0);
        bmp.close();
        const px = { n: N, data: ctx.getImageData(0, 0, N, N).data };
        ready.set(file, px);
        return px;
      } catch {
        ready.set(file, null);
        return null;
      }
    })();
    cache.set(file, p);
  }
  return p;
}

function hsv(d: Uint8ClampedArray, i: number) {
  const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
  const max = Math.max(r, g, b), min = Math.min(r, g, b), c = max - min;
  let h = 0;
  if (c > 0) h = max === r ? ((g - b) / c + 6) % 6 : max === g ? (b - r) / c + 2 : (r - g) / c + 4;
  return { h: h * 60, s: max ? c / max : 0, v: max / 255, r, g, b };
}

/** The plate under a fine read, as a rect in cells, or null when there is no clear plate. */
export function snapRead(px: Pixels, read: Rect): Rect | null {
  const n = px.n, res = n / GRID;
  const S = { y0: read.r0 * res, x0: read.c0 * res, y1: read.r1 * res, x1: read.c1 * res };
  // 1. seeds: strongly coloured samples inside the read cell, grouped by hue (12 bins of 30 degrees)
  const bins: number[][] = Array.from({ length: 12 }, () => []);
  for (let y = S.y0; y < S.y1; y++)
    for (let x = S.x0; x < S.x1; x++) {
      const p = hsv(px.data, y * n + x);
      if (p.s >= SNAP.seedSat && p.v >= SNAP.seedVal) bins[Math.floor(p.h / 30) % 12].push(y * n + x);
    }
  let best = 0;
  for (let k = 1; k < 12; k++) if (bins[k].length > bins[best].length) best = k;
  const seeds = bins[best];
  if (seeds.length < SNAP.seedShare * (S.y1 - S.y0) * (S.x1 - S.x0)) return null;
  let mr = 0, mg = 0, mb = 0;
  for (const i of seeds) {
    mr += px.data[i * 4];
    mg += px.data[i * 4 + 1];
    mb += px.data[i * 4 + 2];
  }
  mr /= seeds.length;
  mg /= seeds.length;
  mb /= seeds.length;
  // 2. flood fill (4-neighbour) inside a window: 2 read-widths to each side (signs are wide), 1 read-height up and down
  const w = read.c1 - read.c0, h = read.r1 - read.r0;
  const W = { y0: Math.max(0, read.r0 - h) * res, x0: Math.max(0, read.c0 - 2 * w) * res, y1: Math.min(GRID, read.r1 + h) * res, x1: Math.min(GRID, read.c1 + 2 * w) * res };
  const ok = (i: number) => {
    const p = hsv(px.data, i);
    return p.s >= SNAP.fillSat && Math.hypot(p.r - mr, p.g - mg, p.b - mb) <= SNAP.fillDist;
  };
  const seen = new Uint8Array(n * n);
  const stack = [...seeds];
  for (const i of seeds) seen[i] = 1;
  let count = 0, y0 = n, x0 = n, y1 = -1, x1 = -1;
  while (stack.length) {
    const i = stack.pop()!;
    const y = Math.floor(i / n), x = i % n;
    count++;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    for (const [yy, xx] of [[y - 1, x], [y + 1, x], [y, x - 1], [y, x + 1]]) {
      if (yy < W.y0 || yy >= W.y1 || xx < W.x0 || xx >= W.x1) continue;
      const j = yy * n + xx;
      if (seen[j]) continue;
      seen[j] = 1;
      if (ok(j)) stack.push(j);
    }
  }
  y1++;
  x1++;
  // 3. is it a plate? Not cut off by the window (that is a wall or an awning), compact, mostly one colour, small
  const cut = (y0 === W.y0 && W.y0 > 0) || (x0 === W.x0 && W.x0 > 0) || (y1 === W.y1 && W.y1 < n) || (x1 === W.x1 && W.x1 < n);
  const area = (y1 - y0) * (x1 - x0);
  if (cut || count < SNAP.minSamples || count / area < SNAP.minFill || area > SNAP.maxShare * n * n) return null;
  // 4. solid, with letters: the samples inside the box that are not plate and can't reach the box edge are the
  //    letters (enclosed holes). A sky patch between branches has its holes open to the outside.
  const bw = x1 - x0, bh = y1 - y0;
  const outside = new Uint8Array(bw * bh);
  const st: number[] = [];
  const isPlate = (x: number, y: number) => seen[y * n + x] === 1 && ok(y * n + x);
  for (let x = 0; x < bw; x++) for (const y of [0, bh - 1]) if (!isPlate(x0 + x, y0 + y) && !outside[y * bw + x]) { outside[y * bw + x] = 1; st.push(y * bw + x); }
  for (let y = 0; y < bh; y++) for (const x of [0, bw - 1]) if (!isPlate(x0 + x, y0 + y) && !outside[y * bw + x]) { outside[y * bw + x] = 1; st.push(y * bw + x); }
  while (st.length) {
    const k = st.pop()!;
    const y = Math.floor(k / bw), x = k % bw;
    for (const [yy, xx] of [[y - 1, x], [y + 1, x], [y, x - 1], [y, x + 1]]) {
      if (yy < 0 || yy >= bh || xx < 0 || xx >= bw) continue;
      const j = yy * bw + xx;
      if (outside[j] || isPlate(x0 + xx, y0 + yy)) continue;
      outside[j] = 1;
      st.push(j);
    }
  }
  let open = 0;
  for (let k = 0; k < outside.length; k++) open += outside[k];
  const enclosed = area - count - open;
  if ((count + enclosed) / area < SNAP.minSolid || enclosed / area < SNAP.minText) return null;
  return { r0: Math.floor(y0 / res), c0: Math.floor(x0 / res), r1: Math.ceil(y1 / res), c1: Math.ceil(x1 / res) };
}

const overlaps = (a: Rect, b: Rect) => a.r0 < b.r1 && b.r0 < a.r1 && a.c0 < b.c1 && b.c0 < a.c1;

/**
 * The clues with each fine read replaced by its plate where one was found (same padding rules after that).
 * A read that found no plate but overlaps a plate of the same clue is dropped: it was part of that sign.
 * `cellReads` keeps Nano's own cells, so "Hide more" can still grow there if a snap was wrong.
 */
export function snapShown(shown: ShownClue[], px: Pixels | null | undefined): ShownClue[] {
  if (!px || !SNAP_ON) return shown;
  return shown.map((c) => {
    if (!c.reads.length) return c;
    const found = c.reads.map((r) => ({ r, p: snapRead(px, r) }));
    const plates = found.flatMap((x) => (x.p ? [x.p] : []));
    if (!plates.length) return c;
    const reads = found
      .flatMap((x) => (x.p ? [x.p] : plates.some((p) => overlaps(p, x.r)) ? [] : [x.r]))
      .filter((r, i, all) => all.findIndex((o) => sameRect(o, r)) === i);
    return { ...c, reads, cellReads: c.reads, hideCells: [...new Set(reads.flatMap((r) => rectCells(hideRect(r))))] };
  });
}
