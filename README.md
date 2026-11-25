# Tell

**See how close a stranger could get before you post.**

You pick a photo. Tell reads it **on your device**, sends **only the words it found** to a cloud
"stranger", and then measures, again on your device, how close that stranger's guess landed to where
the photo was really taken. Then it helps you hide what gives it away, and checks again.

**The photo never leaves the device.** Not for reading, not for checking, not for fixing.

Built for **#BuildHybridAI** with **Firebase AI Logic hybrid inference**: an on-device model for
everything that touches pixels, and a cloud model for everything that needs world knowledge.

> For parents, sellers, and anyone who posts from home: a house number, a school crest or a street sign
> in the background can be enough for a stranger to find a front door.

---

## How it works

```mermaid
flowchart LR
  subgraph Device["Your device (photo stays here)"]
    P[Photo + its GPS] --> R1["Read whole photo<br/>Gemini Nano · ONLY_ON_DEVICE"]
    P --> R2["Look closer at 4 parts<br/>Gemini Nano · ONLY_ON_DEVICE"]
    R1 & R2 --> C["Clues as JSON<br/>type + text + grid cell"]
    M["Measure: guess vs real GPS<br/>(haversine, on device)"]
    H["Hide clues (flat grey)<br/>save without location data"]
  end
  subgraph Cloud["Cloud (Firebase AI Logic)"]
    S["The stranger<br/>Gemini · ONLY_IN_CLOUD<br/>(optional Google Maps grounding)"]
  end
  C -- "clue TEXT only<br/>no image · no region · no EXIF · no location" --> S
  S -- "guess (level, radius, point)" --> M
  M --> V["Result: distance measured on device<br/>the cloud never learns how close it got"]
  V --> H --> R1
```

1. **Read** (on device). Gemini Nano in Chrome reads the photo twice: the whole image, then four
   close-ups cut from the full-resolution original. It returns structured clues (house number, street
   sign, school crest, shop sign, landmark, plate, architecture, vegetation, window view), each with a
   cell on a 12×12 grid.
2. **The stranger test** (cloud). Gemini gets **only the clue text** ("[street_sign] Coyocán",
   "[house_number] 1"…) and plays an OSINT analyst trying to locate the photo.
3. **Measure** (on device). The device compares the stranger's guess with the photo's own GPS and
   shows the real distance. The cloud never sees the GPS and never learns how right it was.
4. **Fix** (on device). Hide the risky parts with a flat grey fill (not blur: a blurred blue blob still says
   "blue street sign"), read again, test again, and see the real difference. Save a copy with all location data removed.

## Inference modes: where each call runs

| Step | Firebase AI Logic mode | Where | What it sees |
|---|---|---|---|
| Read the whole photo | `InferenceMode.ONLY_ON_DEVICE` | Gemini Nano in Chrome | The photo (JPEG, ≤1024 px) |
| Look closer at 4 parts | `InferenceMode.ONLY_ON_DEVICE` | Gemini Nano in Chrome | 4 tiles of the original |
| Stranger test | `InferenceMode.ONLY_IN_CLOUD` | `gemini-4-hydrogen`, thinking LOW | Clue type + text. Nothing else. |
| Measure distance | (no model) | Device, plain math | Guess point + the photo's GPS |
| Hide + re-check | `ONLY_ON_DEVICE`, then `ONLY_IN_CLOUD` | As above | As above |

There is no `PREFER_*` mode anywhere in the product. That is deliberate (next section).

## The `PREFER_ON_DEVICE` privacy trap

`PREFER_ON_DEVICE` sounds like the privacy-friendly choice, but it means "on device **if available**,
otherwise the cloud". If Gemini Nano is missing, still downloading, or switched off, the same call
**silently sends the request, image included, to the cloud**. For a privacy tool that is the worst
possible failure, because it happens exactly when the user can't tell.

Tell uses three layers instead:
1. **`ONLY_ON_DEVICE` for anything with pixels.** No model, no reading: Tell stops and says
   *"We won't upload your photo."* ([src/extract.ts#L67](src/extract.ts#L67))
2. **Check the answer's origin.** Every extraction result whose `inferenceSource` isn't
   `"on_device"` is thrown away. ([src/extract.ts#L174](src/extract.ts#L174),
   [src/app/engine.ts#L145](src/app/engine.ts#L145))
3. **Count the requests.** A request monitor is installed *before* Firebase loads
   ([src/main.tsx#L6](src/main.tsx#L6), [src/netwatch.ts#L77](src/netwatch.ts#L77)). The Proof page shows how
   many network requests happened while the photo was being read (0), whether any request carried image data
   (none), and the exact request body that went to the stranger.

## The device verifies the cloud

The stranger also says how sure it is ("street level, within 50 m"). **Tell never shows that claim as
the result.** In our evaluation, the ungrounded stranger was over-confident on **7 of 10** measurable
photos. **All 6** of its "street" or "door" claims were wrong, and one "street"-level claim was **2,132 km**
off (e13: "Melbourne St" is in Perth; the stranger placed it about 2,100 km away).

So every level and distance on screen is **measured by the device** (the photo's GPS against the
stranger's guess). The claim appears only on the Proof page, labelled "The stranger thought…".
"Safe to post" means: the device's own re-check finds no strong clue left, **and** (with GPS) the guess
lands at least 5 km away.

## Privacy and anti-doxxing

Tell could be misused to locate *other people's* photos. It is designed so that it can't be:

- **No GPS, no location.** For a photo without location data (likely someone else's), Tell shows the
  clues it found and lets you hide them, but **never** a distance, a level, a place name or the
  stranger's reasoning. It says plainly that it can't measure this photo.
- **Guessed coordinates are never displayed**, for any photo. They are used once, on the device, to
  compute the distance, then dropped ([src/app/engine.ts](src/app/engine.ts), `liveAttack`).
- **The stranger gets clue text only.** No image, no grid region, no EXIF, and no
  `toolConfig.retrievalConfig.latLng` ([src/attack.ts#L46](src/attack.ts#L46)).
- **Google Maps grounding is used only for photos with GPS**, because its required source list points
  at places near the guess. This is hard-coded, not a setting ([src/app/maps.ts](src/app/maps.ts)).
- **The ring is a drawn distance scale, not a map.** Real map tiles would tell a map server where you live.
- **No dev backdoors in production.** The spike's "manual ground truth" field (type coordinates, see the
  distance) would let anyone probe for the hidden guess, so it exists only in dev builds.
- **Telemetry is one anonymous count per finished check**: the level the device measured (for example "city"),
  clue counts by type, and timings. Never the photo, the clue text, a location or the exact distance. The
  Firestore rules reject anything else, and nobody can read records back through the app ([firestore.rules](firestore.rules)).

## Evaluation (Phase 0, Nov 25)

29 public Wikimedia Commons photos from 23 countries with known camera positions and human-read text
([eval/dataset.json](eval/dataset.json)). Full write-up: [results/REPORT.md](results/REPORT.md).

| Criterion (set before the run) | Target | Result |
|---|---|---|
| Key text read (street names + numbers) | ≥ 70% | **77%** (full image + close-ups combined) |
| Speed, whole photo (median) | ≤ 10 s | **2.9 s** |
| Speed, 4 close-ups (median) | ≤ 30 s | **8.9 s** |
| Network requests while reading | 0 | **0** in all 44 runs |
| Reading on the device | always | **110 of 110** Nano calls reported `on_device` |
| False clues | ≤ 1 per photo | 0.30 (whole photo), 1.13 (close-ups), partly graded; a 5-photo check by eye is pending |

Verdict: **GO WITH CHANGES**. The changes are built: device-measured levels only, the free-tier "busy" state,
and the ungrounded stranger being *weaker* than a real one. That last point is why Maps grounding matters:
without it, 0 of 12 guesses landed within 100 m. A real run with and without Maps is scripted
([scripts/maps-test.mjs](scripts/maps-test.mjs)) and needs billing on the project.

## Where Firebase is used

| What | File |
|---|---|
| App init, App Check (reCAPTCHA Enterprise; debug token in dev only), `getAI(GoogleAIBackend, { useLimitedUseAppCheckTokens: true })` | [src/firebase.ts#L33](src/firebase.ts#L33), [#L43](src/firebase.ts#L43) |
| On-device clue extraction, `ONLY_ON_DEVICE`, JSON Schema via `onDeviceParams.promptOptions.responseConstraint` | [src/extract.ts#L67](src/extract.ts#L67) |
| On-device model download (needs a click) | [src/extract.ts#L83](src/extract.ts#L83) |
| Cloud stranger, `ONLY_IN_CLOUD`, thinking LOW, optional `googleMaps` tool | [src/attack.ts#L139](src/attack.ts#L139) |
| Google Maps sources display (title, link, "Google Maps" attribution) | [src/app/MapsSources.tsx](src/app/MapsSources.tsx) |
| Remote Config (model, grounding, thinking, thresholds, prompt wording) | [src/app/backend.ts#L28](src/app/backend.ts#L28), [remoteconfig.template.json](remoteconfig.template.json) |
| Anonymous Auth + Firestore Lite usage count | [src/app/backend.ts#L55](src/app/backend.ts#L55), [#L77](src/app/backend.ts#L77), [firestore.rules](firestore.rules) |
| Eval only (never imported by the product): cloud grader on public photos | [src/eval/cloudGrade.ts#L24](src/eval/cloudGrade.ts#L24) |

## Run it

Requirements:
- Chrome desktop 139+ with `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` enabled.
- **On-device AI** turned on in `chrome://settings/system`. The docs don't mention this, but Chrome 158 needed it.
- A Firebase project with AI Logic (Gemini Developer API), App Check (reCAPTCHA Enterprise), Anonymous Auth and Firestore.

```bash
cp .env.example .env.local   # Firebase web config + reCAPTCHA Enterprise key; never commit .env.local
npm install
npm run dev                  # http://localhost:5173
npm test                     # 33 tests: privacy rules, the device-verifies-the-cloud verdicts, Maps display rules
npm run build
```

The first time, Tell asks you to download the on-device model (a click is required by Chrome).

Developer switches (dev builds only, stripped from production):
- `?live=1` makes real cloud calls (the default replays recorded real results);
- `?device=mock` replays recorded on-device clues in a browser without Gemini Nano;
- `?state=limit|offline|nomodel|download` previews each state;
- `?theme=dark` forces dark mode;
- `/lab` opens the original spike panel.

Evaluation:
1. `npm run eval:chrome` starts a separate Chrome with its own profile and Nano enabled.
2. `npm run dev`
3. `npm run eval`
4. `npm run report`

## Limitations (honest list)

- **Text clues only.** Tell reads words and signs. It doesn't judge faces, a famous view, the caption you write, or
  what other posts reveal.
- **The stranger is only as strong as the model.** Without Maps grounding it under-states the risk on photos with a
  clear name. Grounding is built and switchable, but needs billing.
- **Measurement needs GPS.** Photos without location data get the clue list and the hide tool, but no distance.
  That is the anti-doxxing trade-off.
- **Close-ups find more but invent more** (most false clues come from the close-ups), so the user reviews clues before hiding them.
- **Desktop Chrome only on the web** today: Gemini Nano isn't on mobile browsers. The iOS app (Apple Foundation
  Models on the device + Firebase AI Logic in the cloud, same rules) is in progress.
- **The free tier is small** (5 requests per minute per model). Tell falls back across models and shows a calm "daily limit" state.

## Credits

- The front-door sample is an original illustration made for Tell (fictional names, no people).
- The Zlín street photo is by ŠJů, CC BY 4.0, Wikimedia Commons.
- The eval photos are Wikimedia Commons, with links in [eval/dataset.json](eval/dataset.json).

License: [Apache-2.0](LICENSE)
