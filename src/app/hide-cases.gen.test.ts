/**
 * Writes src/app/hide-cases.json, the golden cases for the hide areas (docs/hide-spec.md), which the iOS port tests
 * against. Run only on purpose: GEN_HIDE_CASES=1 npx vitest run src/app/hide-cases.gen.test.ts
 * Inputs: the committed dev fixtures and, when present, results/eval-raw.json (the Nov 25 on-device eval, gitignored).
 * Only clue type/text/region/confidence is copied: never an attacker guess or a coordinate.
 */
import { it, vi } from 'vitest';
vi.mock('../firebase', () => ({ ai: {}, appCheckReady: false, firebaseApp: {} }));
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { mergeClues, type Clue } from '../extract';
import { hideMoreCells, shownClues, tagGroups } from './clueview';
import { brushRect, cellsBox, components, GRID, hideRect, MAX_SIDE, PAD, readBox, rectCells, STEP, type Rect } from './regions';

const R = (r: Rect) => [r.r0, r.c0, r.r1, r.c1];
const root = join(__dirname, '..', '..');
const strip = (c: Clue): Clue => ({ type: c.type, text: c.text, region: c.region, confidence: c.confidence });

export function expectFor(clues: Clue[]) {
  const shown = shownClues(clues).filter((c) => c.n != null);
  const hidden = new Set(shown.flatMap((c) => c.hideCells));
  const more: number[] = [];
  let h = hidden;
  for (let k = 0; k < 3; k++) {
    h = hideMoreCells(shownClues(clues), clues, h);
    more.push(h.size);
  }
  return {
    shown: shown.map((c) => ({
      n: c.n,
      text: c.text,
      type: c.type,
      members: c.members.map((m) => m.text),
      reads: c.reads.map(R),
      rough: c.rough ? R(c.rough) : null,
      hideCells: c.hideCells.length,
      areas: components(new Set(c.hideCells)).map((comp) => {
        const b = cellsBox(comp)!;
        return [Math.round(b.y * GRID), Math.round(b.x * GRID), Math.round((b.y + b.h) * GRID), Math.round((b.x + b.w) * GRID)];
      }).sort((a, b) => a[0] - b[0] || a[1] - b[1]),
    })),
    // outlines in cells [r0, c0, r1, c1] with their number tags, as the Result and Fix screens draw them
    outlines: tagGroups(shownClues(clues)).map((g) => ({
      rect: [Math.round(g.box.y * GRID), Math.round(g.box.x * GRID), Math.round((g.box.y + g.box.h) * GRID), Math.round((g.box.x + g.box.w) * GRID)],
      nums: g.nums,
      rough: !!g.rough,
    })),
    lowRisk: shownClues(clues).filter((c) => c.n == null).map((c) => c.text),
    defaultHidden: hidden.size,
    hideMore: more,
  };
}

it.skipIf(!process.env.GEN_HIDE_CASES)('writes hide-cases.json', () => {
  const photos: { id: string; source: string; clues: Clue[] }[] = [];
  const fx = JSON.parse(readFileSync(join(__dirname, 'dev', 'fixtures.json'), 'utf8')).items;
  const door = JSON.parse(readFileSync(join(__dirname, 'dev', 'sample-door.json'), 'utf8')).items.door;
  photos.push({ id: 'zlin-sample', source: 'The built-in Zlín sample (dev fixture e02): a real Gemini Nano read, Nov 28 (what ?device=mock replays)', clues: mergeClues([fx.e02.clues.full, fx.e02.clues.tiles]).map(strip) });
  photos.push({ id: 'door-sample', source: 'The illustrated door sample: hand-written stand-in clues (not Nano output)', clues: mergeClues([door.clues.full, door.clues.tiles]).map(strip) });
  // two more real Nano reads of the Zlín sample from QA runs on Nov 28 (positions read off the QA screenshots'
  // outlines; texts from the QA logs): the street sign read only on the whole photo (run C) and just above the sign
  const qa = (type: Clue['type'], text: string, region: string): Clue => ({ type, text, region, confidence: 0.9 });
  photos.push({ id: 'zlin-qa2-C', source: 'Zlín sample, QA run C Nov 28 (real Nano): sign clues read only on the whole photo, "center"', clues: [
    qa('street_sign', 'Třída Tomáše Bati', 'center'), qa('street_sign', 'Zlín-město', 'center'), qa('landmark', '32 REVOLUCI', 'top-right'), qa('house_number', '32', 'r0c1/center'), qa('street_sign', 'REVOLUČNÍ', 'r0c1/center')] });
  photos.push({ id: 'zlin-qa-mobile', source: 'Zlín sample, QA mobile run Nov 28 (real Nano): the street name read on the wall above the sign', clues: [
    qa('street_sign', 'Třída Tomáše Bati', 'r0c0/center'), qa('street_sign', 'Zlín-město', 'r1c0/top-right'), qa('house_number', '32', 'r0c1/center'), qa('landmark', '32 REVOLUCI', 'top-right')] });
  photos.push({ id: 'door-nov29-1', source: 'Door sample, real Nano read Nov 29 (eval Chrome, run 1)', clues: [
    qa('house_number', '27', 'center'), qa('street_sign', 'LARKSPUR LANE', 'r0c1/center'), qa('school_crest', "St Aldwyn's PRIMARY", 'r1c0/center')] });
  photos.push({ id: 'door-nov29-3', source: 'Door sample, real Nano read Nov 29 (eval Chrome, run 3)', clues: [
    qa('street_sign', 'LARKSPUR LANE', 'r0c1/center'), qa('house_number', '27', 'r0c0/right'), qa('school_crest', "St Aldwyn's PRIMARY", 'r1c0/center')] });
  photos.push({ id: 'door-nov29-1410', source: 'Door sample, real Nano read Nov 29 14:10 (live build): the street sign read only on the whole photo', clues: [
    qa('house_number', '27', 'r0c0/bottom-right'), qa('street_sign', 'LARKSPUR LANE', 'right'), qa('school_crest', "St Aldwyn's PRIMARY", 'r1c0/top')] });
  const evalPath = join(root, 'results', 'eval-raw.json');
  if (existsSync(evalPath)) {
    for (const [id, v] of Object.entries<{ full?: { clues: Clue[] }; tiles?: { clues: Clue[] } }>(JSON.parse(readFileSync(evalPath, 'utf8')))) {
      if (!v.full) continue; // e02 here is the same Zlín photo, read by Nano on Nov 25: a second real read of it
      photos.push({ id, source: 'Nov 25 eval, public Wikimedia Commons photo: real Gemini Nano output', clues: mergeClues([v.full.clues, v.tiles?.clues ?? []]).map(strip) });
    }
  }
  const regions = ['top-left', 'top', 'top-right', 'left', 'center', 'right', 'bottom-left', 'bottom', 'bottom-right'];
  const readBoxes = [...regions, ...['r0c0', 'r0c1', 'r1c0', 'r1c1'].flatMap((t) => regions.map((r) => `${t}/${r}`)), 'r2c0/top', 'r0c0/middle', 'somewhere', ''].map((region) => {
    const b = readBox(region);
    return { region, rect: b ? R(b.rect) : null, quality: b?.quality ?? null };
  });
  const rect = (a: number[]): Rect => ({ r0: a[0], c0: a[1], r1: a[2], c1: a[3] });
  const hideRects = [
    [32, 0, 48, 16], [48, 16, 64, 32], [0, 0, 16, 16], [80, 80, 96, 96], [40, 40, 56, 56], [37, 10, 56, 47], [10, 20, 13, 21], [0, 0, 96, 96],
  ].flatMap((a) => [0, 1, 2, 3].map((step) => ({ read: a, step, rect: R(hideRect(rect(a), step)) })));
  const brushes = [[0, 0, 8], [48, 48, 8], [95, 95, 16], [10, 50, 16], [5, 5, 1]].map(([row, col, size]) => ({ row, col, size, rect: R(brushRect(row, col, size)) }));
  // outline merging (display only): each clue = one area rect, in display order; expected outlines after merging
  const mk = (n: number, a: number[]) => ({ key: `s${n}`, n, text: `c${n}`, type: 'street_sign' as const, members: [], cells: [], reads: [rect(a)], rough: null, hideCells: rectCells(rect(a)), why: '' });
  const outlineCases = [
    { name: 'smaller half inside the larger, and a small one fully inside (iOS Zlín)', areas: [[5, 65, 25, 90], [30, 0, 60, 50], [50, 20, 70, 40], [10, 70, 14, 74]] },
    { name: 'only a third inside: separate', areas: [[30, 0, 60, 50], [54, 20, 72, 40]] },
    { name: 'nearly the same box (IoU >= 0.6): one outline', areas: [[30, 0, 60, 50], [32, 2, 62, 52]] },
    { name: 'far apart: separate', areas: [[0, 0, 16, 16], [80, 80, 96, 96]] },
  ].map((c) => ({
    ...c,
    outlines: tagGroups(c.areas.map((a, i) => mk(i + 1, a))).map((g) => ({
      rect: [Math.round(g.box.y * GRID), Math.round(g.box.x * GRID), Math.round((g.box.y + g.box.h) * GRID), Math.round((g.box.x + g.box.w) * GRID)],
      nums: g.nums,
    })),
  }));
  const out = {
    _note: 'Golden cases for docs/hide-spec.md. Generated by src/app/hide-cases.gen.test.ts; checked by src/app/hide.test.ts. Rects are [r0, c0, r1, c1] in cells, end-exclusive, NOT clipped unless the spec says so (hideRect clips, brushRect does not). hideCells/defaultHidden/hideMore are cell counts. hideMore[k] = hidden cells after k+1 presses of "Hide more" when the re-check still reads every clue (worst case).',
    grid: GRID, pad: PAD, step: STEP, maxSide: MAX_SIDE,
    readBox: readBoxes,
    hideRect: hideRects,
    brushRect: brushes,
    outlineCases,
    photos: photos.map((p) => ({ ...p, expect: expectFor(p.clues) })),
  };
  writeFileSync(join(__dirname, 'hide-cases.json'), JSON.stringify(out, null, 1) + '\n');
});
