# Hide areas: spec

What "Hide" covers on the Fix screen, how "Hide more" grows it, and how the brush edits it.
Web: `src/app/regions.ts`, `clueview.ts`, `snap.ts`, `HideEditor.tsx`, `redact.ts`.
Golden cases: `src/app/hide-cases.json`, checked by `src/app/hide.test.ts`. The iOS port (`ios/Tell/Model/Regions.swift`,
`ClueView.swift`) must produce the same numbers for every case in that file.

## Why this exists (the Nov 28 bug)

Hiding a clue could grey out most of the photo. On the Zlín sample the default hid 36 % and one "Hide more" took it
to 63 %; one eval photo reached 99 %. Three things added up:

1. Every closer-look read (1/6 of the photo per side) was padded by 1 cell up/down and 2 cells sideways on a
   12x12 grid: 50 % and 100 % of its own size. One whole-photo read (1/3 per side) became 6x8 cells = 33 % on its own.
2. All reads of one clue were bounding-boxed together, so a clue read in two places hid the box spanning both.
3. "Hide more" dilated the already padded area and bounding-boxed it again, on every press.

## 1. The mask

- The photo, upright (EXIF orientation applied), is a `GRID x GRID` mask, `GRID = 96`. Cells are stretched to the
  photo's aspect ratio (a cell is `width/96 x height/96` pixels).
- Cell index = `row * 96 + col`. The hidden state is a set of cell indexes. Nothing else is stored.
- A rect is `[r0, c0, r1, c1]` in cells, end-exclusive (rows `r0..r1-1`, columns `c0..c1-1`).
- `cells(rect)` = every cell of the rect clipped to `0..96`.

## 2. Read boxes (where Nano says it read a clue)

The 3x3 cell names, in this order, are `k = 0..8`:
`top-left, top, top-right, left, center, right, bottom-left, bottom, bottom-right`. Row of `k` = `k / 3` (integer), column = `k % 3`.

| region | quality | rect |
|---|---|---|
| `"<cell>"` (whole-photo read) | coarse | `r0 = (k/3)*32, c0 = (k%3)*32`, size 32x32 |
| `"r{R}c{C}/<cell>"`, R and C in {0,1} (closer-look read of quarter R,C) | fine | `r0 = (R*3 + k/3)*16, c0 = (C*3 + k%3)*16`, size 16x16 |
| anything else (`"r2c0/top"`, `"r0c0/middle"`, `"somewhere"`, `""`) | none | no box: listed, not drawn |

The quarters are exact halves (no overlap; `src/image.ts`), so these boxes line up with what Nano saw.

## 3. Areas per clue

Clues are grouped as before (`shownClues`: strong clues, longest text first, a clue folds into a group when
`!isNewClue(c, [group[0]])`; for texts under 4 characters (tokens joined), `isNewClue` is false when every token is
already said OR the joined characters are equal, so "92 a" and "92a" are one clue; "strong" = `isStrong` with the default `strongMinConfidence`, which the golden cases
assume). For each group:

- **Shown type** (judge Nov 29): `displayType(c)` = Nano's type, except an `other` or `landmark` clue whose text is a
  1–3 digit number (optionally `№`/`No`/`Nr`/`#`, a letter, or `/n`) with 1–3 words before or after it ("32 REVOLUČNÍ",
  "Rue du Port 205") is `house_number`. `isStrong` uses `displayType`, so such a clue is strong. A group's type is the
  first of its members' display types in the order house_number, street_sign, school_crest, license_plate, shop_sign,
  landmark, window_view, architecture, vegetation, other. Why-text: a `street_sign` with no street word (multilingual
  list in `clueview.ts`; CJK 路 街 道 通 대로 길) says "Names a street or an area that can be looked up" ("Zlín-město"),
  otherwise "Names the street". `clueTypeName(clue)` gives the same type name for a raw clue (reading list, sent lines).
- `reads` = the distinct fine read boxes of its members, in member order.
- If `reads` is empty: `rough` = the first coarse box (or none). **A rough-only strong clue is pre-hidden with its bare
  3x3 cell** (32x32 cells, no padding, never grown by Hide more), in display order, after the tidy pass, as long as the
  union of all clues' cells stays `<= 2304` cells (25 %); `hideCells` = those cells, and its outline is that cell, solid,
  with a checkbox like any clue. Past the budget it keeps no area: drawn as a dashed box ("roughly here"), its Fix row
  says "Tell only knows roughly where this is (the dashed box). Brush over it." and has no checkbox. (No box at all:
  "Tell doesn't know where this is in the photo. Brush over it.") Judge Nov 29: the street name, read only on the whole
  photo, was left unchecked.
- `raw` = the union of `cells(hideRect(read, 0))` over `reads`. **Never a bounding box across separate pieces**: a
  clue read in two far-apart places gets two small areas.
- **Tidy shapes** (`tidyCells`, `TIDY_MAX = 0.3`): each 4-connected group of a clue's cells becomes its bounding
  rectangle when that rectangle has at most `1.3 x` the group's cells (an L or a step under a sign); otherwise the
  group stays as it is. Separate groups are never joined; nothing is removed.
- **Budget** (`tidyWithin`, `DEFAULT_MAX = 0.25`): clues are tidied in order of fewest added cells (ties: lower clue
  number), and a clue's tidy shape is kept only while the union of all clues' cells stays
  `<= 0.25 x 96 x 96 = 2304` cells; otherwise that clue keeps `raw`. `hideCells` = the result.
- **Weak reads that say part of a strong clue fold into it** (`sameWords`): words = NFD-normalised, accents stripped,
  lower-case, split on anything that is not a letter or digit. A weak clue (not `isStrong`) whose words all appear in a
  strong member's words, or the other way round, is appended to that clue's `members` (first such clue in display
  order) and is not listed as "Also noticed, low risk". The side whose words must all appear has to join to at least
  2 characters (a lone "S" folds nothing). Folded reads add no hide area. Example: "32 REVOLUCI" (other) folds into
  the house number "32", so the proof page numbers that sent line 1 (`shownNumber`).
- The Fix screen pre-fills the union of `hideCells` over all numbered clues. The clue checkbox is on when all of the
  clue's `hideCells` are hidden; toggling it adds or removes exactly those cells.

### hideRect(read, step)

```
PAD = 0.18, STEP = 4, MAX_SIDE = 32
pad(n)      = max(1, round(PAD * n))                       // round half away from zero, as JS Math.round for n > 0
side(n, s)  = max(n + 2*pad(n), min(MAX_SIDE, n + 2*pad(n) + 2*STEP*s))
grow(a0, a1, total): extra = total - (a1 - a0); before = floor(extra / 2); after = extra - before
                     return [max(0, a0 - before), min(96, a1 + after)]
hideRect(read, s) = rows grow(r0, r1, side(r1 - r0, s)), cols grow(c0, c1, side(c1 - c0, s))
```

- A fine read (16 cells) gets `pad = 3` per side (18.75 %): a 22x22 area = 5.25 % of the photo.
- `step` is only used by "Hide more" (section 5). An area never grows past `MAX_SIDE` per side, and never shrinks below
  its padded size (a snapped sign wider than 32 cells does not grow).
- Clipping at the photo edge does not shift the area inward.

Examples (all in `hide-cases.json` → `hideRect`): `[40,40,56,56]` → step 0 `[37,37,59,59]`, step 1 `[33,33,63,63]`,
step 2 and later `[32,32,64,64]`. `[32,0,48,16]` → `[29,0,51,19]` (clipped left).

## 4. Snapping to the sign (web: `snap.ts`; optional per platform)

A better box from the device is **added** to a clue; it never replaces anything. The web finds it from the photo's own
pixels; iOS may use Vision text/rectangle boxes instead (`ios/Tell/Pixels/TextLocator.swift`). Either way:

- **Rule 1 (security): snapping only adds coverage.** `reads` = the clue's own fine read boxes (all of them, unchanged)
  followed by the refined boxes (deduplicated). `raw` = the unsnapped `hideCells` ∪ `cells(hideRect(r, 0))` over that
  list; then the same tidy + budget pass over all numbered clues (section 3). So it always contains the unsnapped
  `hideCells`. A wrong snap (e01: a corner of blue tiles) can only grey out a little extra; it
  can never uncover the text Nano read. Test: `snap.test.ts`, "snapping only ever adds coverage" (every fixture photo,
  four synthetic busy images).
- `cellReads` = the clue's original fine read boxes (set only when something was added).
- nothing changes when no box is found, or the photo can't be decoded.

Which boxes are added (web):

1. **Own plate**: for each fine read, `snapRead(read)` (below). Every plate found is added.
2. **Nearby plate**, only for clues with at least one `house_number`, `street_sign`, `shop_sign`, `school_crest` or
   `license_plate` member (a group led
   by the landmark "32 REVOLUCI" that holds the house number "32" counts) none of whose reads found an own plate:
   for each read, probe boxes of 16x16 cells with top-left `(r, c)`, `r` from `r0 - 16` to `r1` and `c` from `c0 - 32` to
   `c1 + 16`, both in steps of 8 (for a 16x16 read: within 1 read-height up or down and 2 read-widths sideways, because
   Nano's cell is most often off sideways), skipping probes that leave the photo. Run `snapRead(probe)` on each; collect distinct plates. Sort them
   by (1) taken: 0 if the plate overlaps (shares a cell with) no clue's own plate from step 1, else 1. A plate owned by other clues is a candidate only if one owner is of the same kind (same type, or both
   `street_sign`/`shop_sign`): a house number never takes the street sign (door sample, Nov 29: "27" took LARKSPUR
   LANE). Then (2) centre
   distance to the read's centre (Euclidean, in cells), ties: first found (reads in order, probes row-major). Add the
   first. So a house number takes its own unclaimed plate, not the street sign's, but two clues on one sign share it
   (QA Nov 28: "Třída Tomáše Bati" read just above the sign that "Zlín-město" had snapped to). At most one nearby
   plate per clue.
   **Order:** clues with an own plate (step 1) take nothing nearby. The nearby search (steps 2 and 3) runs in two
   passes, each in display order: first `street_sign`/`shop_sign` clues, then all others; every plate a clue takes
   joins the claimed list at once (with that clue's type). So a house number listed before a street sign can't take
   the sign's plate (door sample, Nov 29 14:10: "27" came first and took LARKSPUR LANE, which showed tags "1 2").
3. **Rough-only clues** (no fine read, a coarse `rough` box) with a plate-type member: the same nearby search around the
   rough 32x32 cell (probes as above, `r0..r1`/`c0..c1` of the rough cell), same ranking; the plate found becomes the
   clue's `reads = [plate]`, `cellReads = []`, and `hideCells` = its current cells (the bare cell, if pre-hidden) ∪
   `cells(hideRect(plate))`. QA2 run C: the street sign read only on the whole photo, its "center" cell half on the
   sign; now the whole sign is hidden by default (golden photo `zlin-qa2-C`, unsnapped expectations).

Web algorithm, on a 192x192 RGBA thumbnail of the upright photo (2x2 samples per cell; `RES = 2`):

1. **Seeds.** In the read box, a sample is a seed if HSV saturation `(max-min)/max >= 0.35` and value `max/255 >= 0.25`.
   Bin seeds by hue into 12 bins of 30°, take the fullest bin (ties: lowest bin). It must hold at least 8 % of the read
   box's samples, or skip to the light pass. `C` = the mean RGB of those seeds.
   **Light pass** (Nov 29, the door sample's white "LARKSPUR LANE" plate on red brick): when the coloured pass found no
   plate (too few seeds, or its blob failed step 3), seeds are samples with saturation `<= 0.18` and value `>= 0.82`
   (at least 8 % of the box), and the flood fill accepts saturation `<= 0.25`, value `>= 0.70` and RGB distance `<= 70`;
   steps 3–4 are the same (a white wall or sky is cut by the window or too big).
2. **Flood fill**, 4-neighbour, from those seeds, inside a window = the read box widened by 2 read-widths left and right
   and 1 read-height up and down (clipped to the photo). A sample joins if saturation `>= 0.25` and its RGB distance to
   `C` is `<= 70`.
3. **Plate test** on the filled samples' bounding box `B`. Reject if any of:
   - `B` touches a window edge that is not a photo edge (a wall or an awning, not a sign);
   - fewer than 48 samples filled; filled / area(B) `< 0.45`; area(B) `> 8 %` of the thumbnail;
   - solidity `(filled + enclosed) / area(B) < 0.85` or `enclosed / area(B) < 0.02`, where *enclosed* = samples in `B`
     that are not filled and can't reach `B`'s border through other non-filled samples (the letters). A patch of sky
     between branches has its holes open to the outside; a plain colour patch has no letters.
4. Result in cells: `floor(y0/2), floor(x0/2), ceil(y1/2), ceil(x1/2)`.

Measured on the 23 real photos (Nov 25 Nano output), default hidden without → with snapping:
Zlín (Nov 25 read) 14.6 → 22.0 % and (Nov 28 read, the sample) 15.4 → 24.5 % (sign + the yellow 32 plate, found
by the nearby search when Nano's cell missed it; the 32 area is tidied to a rectangle, the sign's tidy would pass the
25 % budget so it keeps its stepped shape),
e08 9.1 → 18.1 % (Cape Town road sign, tidied), e01 20.9 → 27.0 % (the blue "92a улица Труда" sign, found by the nearby search since plates may be shared,
plus a harmless corner of blue tiles), all others unchanged. Only e01 passes 25 % with snapping, because it
covers a real sign Nano's cells missed. QA Nov 28 Zlín runs (three real reads): sign and 32 plate 100 % hidden in each. 8–40 ms per photo. A sky false positive on e11 is rejected by the
enclosed-letters test. Synthetic cases: `src/app/snap.test.ts`.

The Result screen outlines, the Fix pre-fill, "Hide more" and the saved file all use the same snapped clues
(computed once per photo in `TellApp`).

## 5. "Hide more" (After screen → Fix)

Input: the clues shown before hiding (`before`, already snapped), the re-check's clues (`after`), the current mask `H`.

1. `still` = numbered `before` clues of which any member is still read strongly by the re-check
   (`stillReadable`: `!isNewClue(member, strongAfter)`).
2. For each clue in `still`, for each distinct rect in `reads ∪ cellReads`:
   `stepOf(rect, H)` = the largest `s >= 0` with `cells(hideRect(rect, s)) ⊆ H` (stop at the first `s` that is not
   fully hidden, or when `hideRect(rect, s) == hideRect(rect, s-1)`), or `-1` if not even step 0 is hidden.
   Add `tidyCells` of the union of `cells(hideRect(rect, stepOf + 1))` over those rects (no budget: the user asked).
3. Add the default `hideCells` of every numbered clue of `shownClues(after)` (snapped the same way): the re-check
   may have read it in a new place.
4. Never remove anything from `H` (what the user brushed stays).

So each press grows every still-readable area by 4 cells per side, up to 32x32, and stops there. Clues that are gone
don't grow. A rough-only clue adds nothing (its bare cell, if pre-hidden, stays; otherwise brush it). The step is derived from the mask, not stored, so the user's
own brushing counts.

Worst case on the real photos (the re-check reads everything again, 3 presses): 0–44 % of the photo, capped after the
second press.

## 6. The brush (Fix screen)

- **Brush** button (`aria-pressed`, on by default) turns the brush on and off; off lets a phone scroll over the photo.
- **Brush size**: Small = 8 cells (1/12 of the photo per side), Large = 16 cells.
- `brushRect(row, col, size)` = `[row - floor(size/2), col - floor(size/2), +size, +size]`, clipped when painted.
- **Pointer** (mouse, touch, pen): press = one stroke. If the cell under the press is hidden, the stroke shows the photo
  again (eraser), otherwise it hides. While dragging, the gap since the last event is filled in steps of `size/2`
  cells. One stroke = one undo step.
- **Keyboard**: the photo is one Tab stop (`role="application"`, label "Photo: brush over it to hide parts"). The brush
  starts at the centre. Arrows move it by one brush width (Shift+arrow: 1 cell). Space or Enter hides under it, Delete
  or Backspace shows it again. A polite live region says "Part of the photo hidden." / "Part of the photo shown again."
  / "Undone." and, on moves, "Brush 40% across, 35% down" (+ ", hidden").
- **Undo** (button "Undo", aria-label "Undo the last change", and Cmd/Ctrl+Z anywhere on the screen) steps back
  through strokes, keyboard dabs, clue checkboxes and "Show everything" (history of up to 60 masks, lost when leaving
  the Fix screen). **Show everything** clears the mask (undoable).

## 7. Drawing and saving

- On screen: one SVG path of the hidden cells, row runs merged, `shape-rendering: crispEdges`, solid `--hidden` fill.
  One "Hidden" label at the centre of each 4-connected group whose bounding box is at least 7x3 cells.
- Saved / re-checked file (`redact.ts`): the original decoded upright, each row run painted solid `#5f6361` with integer
  pixel edges grown by 1 px on every side (no seam of the original), re-encoded as JPEG 0.92 from a canvas, so no EXIF
  (no GPS) survives. No blur, no mosaic: nothing of the hidden colour or texture is left.
- Result screen and Fix screen outlines: one outline per 4-connected group of a clue's `hideCells` (its bounding box),
  the clue's number on EVERY group (door sample, Nov 29: a clue's first area merged into another clue's outline left its
  own area untagged); a rough-only clue without an area gets its dashed coarse box.
- **One outline for one sign** (`SAME_IOU = 0.6`, `INSIDE_SHARE = 0.5`): outlines are added clue by clue in display
  order; an outline joins the first existing outline of the same kind (dashed or not) with which it has IoU `>= 0.6`,
  OR whose intersection is `>= 0.5 x` the area of the smaller of the two (the smaller is at least half inside the
  larger). The joined box becomes the bounding box of both and the numbers sit side by side, sorted ("2 3"). Display
  only: `hideCells` are unchanged. (iOS Zlín: "Zlín-město" half inside the sign's outline, "REVOLUČNÍ" inside "32".) Zlín (Nov 28 read): the two street-sign clues on the
  blue sign share one outline (IoU 0.66).
- A box shorter than 14 % of the photo, not at its top, gets its number tags just above it, not over the sign.

## 8. Cases with expected outputs

All in `src/app/hide-cases.json` (generated by `GEN_HIDE_CASES=1 npx vitest run src/app/hide-cases.gen.test.ts`):

- `readBox`: every region string → rect and quality (45 valid + 4 invalid).
- `hideRect`: 8 reads x steps 0–3, including edge clipping, a 1-cell read and the whole photo.
- `brushRect`: 5 cases, unclipped.
- `outlineCases`: outline merging (display only). Each case lists one area rect per clue in display order (clue n = index + 1)
  and the expected outlines: rect in cells and the numbers it carries.
- `photos`: the Zlín sample (Nov 28 read), the door sample (hand-written stand-in clues) and 22 eval photos (incl. e02, the Nov 25 Zlín read), each with its merged clues
  and the expected numbered clues (text, type, `members` texts incl. folded weak reads, `reads`, `rough`, `hideCells`
  count, outline groups), `outlines` (rect in cells + numbers, after the IoU merge), `lowRisk` (the "Also noticed"
  texts), `defaultHidden`,
  and `hideMore` = cell counts after 1, 2, 3 presses when the re-check still reads every clue. These do not include
  snapping (it needs pixels).

| photo | default hidden (before → now) | after 1 / 2 Hide more, worst case (before → now) |
|---|---|---|
| Zlín, Nov 25 read (e02) | 36 % → 14.6 % (22.0 % with snapping: sign and plate fully covered) | 63 % / 81 % → 24.9 % / 27.8 % |
| e01 | 42 % → 20.9 % | 67 % / 90 % → 32.7 % / 36.1 % |
| e04 | 67 % → 21.0 % | 94 % / 99 % → 39.1 % / 44.4 % |
| e07 | 58 % → 22.5 % | 83 % / 92 % → 36.4 % / 40.3 % |
| all 23 | 17–67 % → 0–22.5 % | up to 99 % → up to 44.4 % |

Worked case, the Zlín photo as Nano read it on Nov 25 (`e02` in the JSON). Merged clues: `32` (house_number, `r0c1/bottom-left`) and the
sign group "Třída Tomáše Bati Zlín-město" (shop_sign `center` + street_sign `r0c0/bottom-left` + `r1c0/top`).
- `32`: reads `[[32,48,48,64]]` → area `[29,45,51,67]` (484 cells). Nano's cell is about two closer-look cells left of the
  real plate. With snapping (web, real photo): no own plate; the nearby search finds the blue sign `[37,10,56,48]`
  (claimed by the sign clue, skipped) and the yellow plate `[32,77,39,85]` → added, area `[31,76,40,86]` (padding rounds to 1 cell on a 7x8 plate).
- sign: reads `[[32,0,48,16],[48,16,64,32]]` → areas `[29,0,51,19]` and `[45,13,67,35]`, union 866 cells; the coarse
  `center` read is ignored because fine reads exist. With snapping (web, real photo): the `r1c0/top` read finds the
  blue plate `[37,10,56,48]` → added, area `[34,3,59,55]`: the whole sign. Both cell areas stay.
- default hidden 1350 cells = 14.6 % without snapping, 22.0 % with it (both clues fully covered).

The built-in sample (`zlin-sample` in the JSON, and what `?device=mock` replays) is a real Nano read of the same photo
on Nov 28: `32` at `r0c1/center`, "Třída Tomáše Bati" at `r0c0/bottom`, "Zlín-město" at `r1c0/top-right`. Default
hidden 15.4 % without snapping, 23.1 % with it. Checked on real Gemini Nano in Chrome (Nov 28): the sign and the 32
plate are 100 % hidden by default, the on-device re-read after hiding finds no clue at all, and the result is
"Safe to post" (recorded attacker, no cloud call).
