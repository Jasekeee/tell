/**
 * Snap a hide area to the sign it sits on, on this device, from the photo's own pixels (no model, no network).
 * Most location text is printed on a plate of one strong colour (blue street signs, yellow house-number plates,
 * green road signs). If Nano's closer-look cell (or, for signs and house numbers, a box near it) holds enough of one
 * strong colour, we flood-fill that colour and, when the result looks like a plate (compact, solid, with letters,
 * not a wall), add the plate's area to the clue. Snapping only ever ADDS: Nano's own areas always stay hidden, so a
 * wrong snap cannot uncover the real text. Exact rules: docs/hide-spec.md, "Snapping".
 */
import { GRID, hideRect, rectCells, sameRect, type Rect } from './regions';
import { tidyWithin, type ShownClue } from './clueview';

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
  lightSeedSat: 0.18, // a light plate's seed: nearly grey …
  lightSeedVal: 0.82, // … and bright (white, cream)
  lightFillSat: 0.25, // its flood fill: still nearly grey …
  lightFillVal: 0.7, // … and light, within fillDist of the seeds' mean colour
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

interface Box { y0: number; x0: number; y1: number; x1: number } // in samples, end-exclusive
const toSamples = (r: Rect, res: number): Box => ({ y0: r.r0 * res, x0: r.c0 * res, y1: r.r1 * res, x1: r.c1 * res });
/** The flood-fill window around a box: 2 read-widths to each side (signs are wide), 1 read-height up and down. */
const windowOf = (b: Rect, w: number, h: number, res: number): Box =>
  toSamples({ r0: Math.max(0, b.r0 - h), c0: Math.max(0, b.c0 - 2 * w), r1: Math.min(GRID, b.r1 + h), c1: Math.min(GRID, b.c1 + 2 * w) }, res);

/** Strongly coloured samples inside a box, in 12 hue bins of 30 degrees. */
function seedBins(px: Pixels, S: Box): number[][] {
  const n = px.n;
  const bins: number[][] = Array.from({ length: 12 }, () => []);
  for (let y = S.y0; y < S.y1; y++)
    for (let x = S.x0; x < S.x1; x++) {
      const p = hsv(px.data, y * n + x);
      if (p.s >= SNAP.seedSat && p.v >= SNAP.seedVal) bins[Math.floor(p.h / 30) % 12].push(y * n + x);
    }
  return bins;
}
function meanRGB(px: Pixels, seeds: number[]): [number, number, number] {
  let mr = 0, mg = 0, mb = 0;
  for (const i of seeds) {
    mr += px.data[i * 4];
    mg += px.data[i * 4 + 1];
    mb += px.data[i * 4 + 2];
  }
  return [mr / seeds.length, mg / seeds.length, mb / seeds.length];
}

/**
 * Flood-fill (4-neighbour) from `seeds` inside window W, accepting samples close to colour C, then test whether the
 * blob is a plate. Returns the plate (in cells) or null, plus the samples the fill took (so a caller can skip them).
 */
function fillPlate(px: Pixels, seeds: number[], C: [number, number, number], W: Box, light = false): { plate: Rect | null; filled: number[] } {
  const n = px.n, res = n / GRID;
  const ok = (i: number) => {
    const p = hsv(px.data, i);
    const near = Math.hypot(p.r - C[0], p.g - C[1], p.b - C[2]) <= SNAP.fillDist;
    return near && (light ? p.s <= SNAP.lightFillSat && p.v >= SNAP.lightFillVal : p.s >= SNAP.fillSat);
  };
  const inBlob = new Uint8Array(n * n);
  const seen = new Uint8Array(n * n);
  const stack = [...seeds];
  for (const i of seeds) seen[i] = 1;
  const filled: number[] = [];
  let y0 = n, x0 = n, y1 = -1, x1 = -1;
  while (stack.length) {
    const i = stack.pop()!;
    const y = Math.floor(i / n), x = i % n;
    inBlob[i] = 1;
    filled.push(i);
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
  const count = filled.length;
  y1++;
  x1++;
  // is it a plate? Not cut off by the window (that is a wall or an awning), compact, mostly one colour, small
  const cut = (y0 === W.y0 && W.y0 > 0) || (x0 === W.x0 && W.x0 > 0) || (y1 === W.y1 && W.y1 < n) || (x1 === W.x1 && W.x1 < n);
  const area = (y1 - y0) * (x1 - x0);
  if (cut || count < SNAP.minSamples || count / area < SNAP.minFill || area > SNAP.maxShare * n * n) return { plate: null, filled };
  // solid, with letters: the samples inside the box that are not plate and can't reach the box edge are the
  // letters (enclosed holes). A sky patch between branches has its holes open to the outside.
  const bw = x1 - x0, bh = y1 - y0;
  const outside = new Uint8Array(bw * bh);
  const st: number[] = [];
  const isPlate = (x: number, y: number) => inBlob[y * n + x] === 1;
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
  if ((count + enclosed) / area < SNAP.minSolid || enclosed / area < SNAP.minText) return { plate: null, filled };
  return { plate: { r0: Math.floor(y0 / res), c0: Math.floor(x0 / res), r1: Math.ceil(y1 / res), c1: Math.ceil(x1 / res) }, filled };
}

/** The plate under a fine read, as a rect in cells, or null when there is no clear plate. */
export function snapRead(px: Pixels, read: Rect): Rect | null {
  const res = px.n / GRID;
  const S = toSamples(read, res);
  // seeds: the fullest hue bin inside the read cell, if it holds enough of the cell
  const bins = seedBins(px, S);
  let best = 0;
  for (let k = 1; k < 12; k++) if (bins[k].length > bins[best].length) best = k;
  const seeds = bins[best];
  const enough = (k: number) => k >= SNAP.seedShare * (S.y1 - S.y0) * (S.x1 - S.x0);
  const W = windowOf(read, read.c1 - read.c0, read.r1 - read.r0, res);
  const coloured = enough(seeds.length) ? fillPlate(px, seeds, meanRGB(px, seeds), W).plate : null;
  if (coloured) return coloured;
  // a white (or very light) plate on a coloured wall: the door sample's "LARKSPUR LANE" sign on red brick (Nov 29)
  const light: number[] = [];
  for (let y = S.y0; y < S.y1; y++)
    for (let x = S.x0; x < S.x1; x++) {
      const p = hsv(px.data, y * px.n + x);
      if (p.s <= SNAP.lightSeedSat && p.v >= SNAP.lightSeedVal) light.push(y * px.n + x);
    }
  return enough(light.length) ? fillPlate(px, light, meanRGB(px, light), W, true).plate : null;
}

/**
 * Every plate near a read: probe boxes of the read's size, at half-size steps, with their top-left corner within
 * 2 read-widths sideways and 1 read-height up or down of the read's (so together they cover the read grown by
 * 2 read-widths left and right and 1 read-height up and down: Nano's cell is most often off sideways). Each probe
 * is tested exactly like a read (snapRead), so a plate is found when one probe sits mostly on it.
 */
export function platesNear(px: Pixels, area: Rect): Rect[] {
  // probes are closer-look-cell sized (16 cells); for a closer-look read this is exactly "within 1 read-height up or
  // down and 2 read-widths sideways"; a whole-photo (rough) cell is searched the same way around its whole extent
  const P = GRID / 6, step = P / 2;
  const out: Rect[] = [];
  for (let r0 = area.r0 - P; r0 <= area.r1; r0 += step)
    for (let c0 = area.c0 - 2 * P; c0 <= area.c1 + P; c0 += step) {
      if (r0 < 0 || c0 < 0 || r0 + P > GRID || c0 + P > GRID) continue;
      const plate = snapRead(px, { r0, c0, r1: r0 + P, c1: c0 + P });
      if (plate && !out.some((o) => sameRect(o, plate))) out.push(plate);
    }
  return out;
}

/** Clue types printed on plates: the ones worth a neighbourhood search when Nano's cell holds no plate. */
const PLATE_TYPES = new Set<ShownClue['type']>(['house_number', 'street_sign', 'shop_sign', 'school_crest', 'license_plate']);
const overlaps = (a: Rect, b: Rect) => a.r0 < b.r1 && b.r0 < a.r1 && a.c0 < b.c1 && b.c0 < a.c1;
const centre = (r: Rect) => [(r.r0 + r.r1) / 2, (r.c0 + r.c1) / 2];
const dist = (a: Rect, b: Rect) => Math.hypot(centre(a)[0] - centre(b)[0], centre(a)[1] - centre(b)[1]);

/**
 * Snapping only ADDS coverage: each clue keeps every one of Nano's own read areas, and gains the area of the plate
 * it sits on, so a wrong snap can never uncover the real text.
 * 1. Own plate: a read whose cell holds a plate (snapRead) adds that plate.
 * 2. Nearby plate: a house number / street sign / shop sign none of whose reads found a plate gets the nearest plate
 *    in the neighbourhood of its reads (centre distance), preferring plates no other clue claimed in step 1 (the
 *    street sign's plate is not the house number's), else sharing the nearest claimed one (two clues on one sign).
 * `cellReads` = Nano's own cells; `reads` = those cells followed by the plates.
 */
export function snapShown(shown: ShownClue[], px: Pixels | null | undefined): ShownClue[] {
  if (!px || !SNAP_ON) return shown;
  const own = shown.map((c) => c.reads.map((r) => snapRead(px, r)).filter((p) => p != null));
  const claimed = own.flatMap((ps, k) => ps.map((p) => ({ p, type: shown[k].type })));
  // a plate another clue claimed may be shared only by a clue of the same kind: two street-name clues on one sign
  // (Třída + Zlín-město), never a house number taking the street sign (door sample, Nov 29: "27" took LARKSPUR LANE)
  const SIGN_KIND = new Set<ShownClue['type']>(['street_sign', 'shop_sign']);
  const sameKind = (a: ShownClue['type'], b: ShownClue['type']) => a === b || (SIGN_KIND.has(a) && SIGN_KIND.has(b));
  const nearest = (areas: Rect[], type: ShownClue['type']) =>
    areas
      .flatMap((r) =>
        platesNear(px, r).flatMap((p) => {
          const owners = claimed.filter((q) => overlaps(p, q.p));
          if (owners.length && !owners.some((q) => sameKind(q.type, type))) return []; // someone else's sign
          return [{ p, d: dist(p, r), taken: owners.length ? 1 : 0 }];
        }),
      )
      .sort((a, b) => a.taken - b.taken || a.d - b.d)[0]?.p;
  // nearby plates are chosen in two passes: street/shop signs first, so their plates count as claimed before a house
  // number or a crest looks around (door sample, Nov 29: "27" came first and took the sign LARKSPUR LANE found nearby)
  const extra: (Rect | undefined)[] = shown.map(() => undefined);
  for (const signs of [true, false])
    shown.forEach((c, k) => {
      if (own[k].length || SIGN_KIND.has(c.type) !== signs || !c.members.some((m) => PLATE_TYPES.has(m.type))) return;
      // a closer-look read searches around its cells; a whole-photo read around its rough cell (QA2 run C)
      const areas = c.reads.length ? c.reads : c.rough ? [c.rough] : [];
      const p = nearest(areas, c.type);
      if (!p) return;
      extra[k] = p;
      claimed.push({ p, type: c.type });
    });
  const out = shown.map((c, k) => {
    const plates = own[k].length ? own[k] : extra[k] ? [extra[k]!] : [];
    if (!plates.length) return c;
    // rule 1: start from the unsnapped cells (already tidied or not, the bare rough cell if pre-hidden) and only add
    if (!c.reads.length) return { ...c, reads: plates, cellReads: [], hideCells: [...new Set([...c.hideCells, ...plates.flatMap((r) => rectCells(hideRect(r)))])] };
    const reads = [...c.reads, ...plates].filter((r, i, all) => all.findIndex((o) => sameRect(o, r)) === i);
    return { ...c, reads, cellReads: c.reads, hideCells: [...new Set([...c.hideCells, ...reads.flatMap((r) => rectCells(hideRect(r)))])] };
  });
  // clean shapes within the default budget, now that the plates are in (still only adds)
  tidyWithin(out.map((c) => (c.n != null ? c.hideCells : []))).forEach((cells, k) => {
    if (out[k].n != null && cells.length !== out[k].hideCells.length) out[k] = { ...out[k], hideCells: cells };
  });
  return out;
}
