# Tell: design kit

Kept OUTSIDE the app project on purpose, so design work never reloads a running page.
The web app (`tell-app/src/app/styles.css`) is the source of truth; this kit mirrors it.

- `tokens.css` / `tokens.json`: design tokens (light + dark, reduced motion). `node contrast.mjs` checks WCAG AA.
- `kit.css`: components, plus the kit's web and iPhone frames.
- `screens.js` + `screens.html?s=w1..w7|w3b|i1..i6&theme=light|dark&play=1`
- `fixtures/attacks.json`: REAL saved eval results (e02, e03, e05, e06).
- `node shoot.mjs` renders `shots/*.png` and checks every screen for overlapping tags or labels,
  clipped text, squashed photos and text under 14 px (web) or 13 px (iOS).
  Needs `python3 -m http.server 8790` in this folder.
- `gallery.html`: the review page. `photos/`: Zlín (e02), Lille (e06), the illustrated front door.

## What changed (Nov 25) and why

- **Readable on a 1080p video.** Body 17 px, nothing under 14 px. Secondary grey is darker
  (#39463f light, #bfccc5 dark). The trust pills are 38 px, 15 px bold, with an icon and a stronger border.
- **One number, one circle.** The Country→Door bar is gone. Ring labels sit on one vertical axis
  above the centre, and the ring the circle falls in is highlighted. There are fewer contours.
- **The device decides the number.** Results show only what the device measured (the photo's GPS
  against the stranger's guess). For Zlín that is 313 m, which falls in the District ring. The
  stranger's own claim (street level, within 500 m) appears only on the proof page. A photo without
  GPS shows no level and no distance (new screen w3b), but still lists the clues and offers to hide them.
- **No fake numbers.** The illustrative "after blur 12 km" was removed from the fixtures. After-hiding
  screens (w5, i5) wear an EXAMPLE stamp until a real re-check is run.
- **Hide, not blur.** Hidden parts are flat grey on the photo grid (#4a524e / #3a423e on screen,
  #5f6361 in saved files) with a small "Hidden" label. Number tags sit outside the clue box, so they never overlap.
- **Proof is a full page.** A huge "0 network requests", two columns (stayed / sent) in readable
  type, and a per-step table (on_device / in_cloud as reported by the SDK, model, time).
- **Calm states.** One line of explanation, one clear next action.
- **Hero.** It adds "For parents, sellers and anyone who posts from home." The front-door
  illustration is the first sample and Zlín the second. Nothing overlaps the photo card.
- **iOS = Share Extension.** Photos → Share → Tell (i1–i6). SF for body text, the sign font for numbers and headlines.
- **Contrast fix to bring back to the app:** light `--rule-strong` #8d9b94 measures 2.7:1 on paper,
  under the 3:1 UI minimum. The kit uses #7f8d86 (3.2:1).

Idea: an orienteering map. Map paper, brown contours, and the magenta overprint circle marking how
close a stranger could get. The ring is a distance scale, never real map tiles (tiles would leak location).
