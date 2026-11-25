# Sample photo: first day of school at a front door

`front-door.svg` is an original illustration drawn by hand as SVG code for Tell's
"Try a sample photo" welcome screen. It uses no photographs, downloaded images or
image-generation services, and it does not depict any real home.

- Contains no people, faces or silhouettes.
- All names are fictional: house number 27, the street "Larkspur Lane" and the school
  "St Aldwyn's Primary" are invented for this sample.
- Only system fonts are used (Times New Roman, Helvetica Neue, Georgia).

## Render

    node render.mjs

This renders the SVG with headless Chrome (playwright-core from `tell-app`) to
`/Users/zhasulanmedetkhan/tell-app/public/samples/front-door.jpg` (1600x1200, JPEG quality 90)
and prints the pixel bounding boxes of the three clue regions:

| Clue | x | y | w | h |
|---|---|---|---|---|
| House number "27" (glyph ink) | 657 | 447 | 146 | 105 |
| Street plate "Larkspur Lane" | 1086 | 310 | 440 | 124 |
| Backpack crest "St Aldwyn's Primary" | 598 | 692 | 204 | 170 |
