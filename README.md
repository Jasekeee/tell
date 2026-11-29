# Tell

**See how close a stranger could get before you post.**

**Live: https://tell-hybrid.web.app** · desktop Chrome with on-device AI ([setup](#try-it)) · **Demo video (2:40): https://youtu.be/5CHZk57Z0_w** · Apache-2.0

A house number by the door, a street sign behind the car, a school name on a backpack. Strangers don't need
your GPS; they read the background. Tell reads your photo **on your device**, sends **only the words it found**
to a stranger in the cloud, and lets **your device** measure how close that stranger's guess landed to where the
photo was really taken. Then it helps you hide what gives the place away, and checks again.

**Your photo never leaves the device. The cloud never learns how close it got.**

On a public street photo from Zlín, Czechia, the cloud stranger's guess landed **192 m** away from three lines
of text (Nov 29; 111–491 m across twelve online runs, Nov 26–29). After the clues were hidden, nothing readable was left
to send: **Safe to post**. While photos were being read, Tell made **0** network requests in all 44 evaluation runs.

Built for **#BuildHybridAI** with **Firebase AI Logic hybrid inference**: an on-device model for
everything that touches pixels, a cloud model for everything that needs world knowledge, and the SDK's own
hybrid fallback (`PREFER_IN_CLOUD`) for the one call that carries only text.

> For parents, sellers, and anyone who posts from home: a house number, a school crest or a street sign
> in the background can be enough for a stranger to find a front door.

| | | |
|---|---|---|
| ![Result: the cloud stranger's guess landed 192 m away](public/run/nov29b/1-result-192m.jpg) | ![Hide: flat grey over the house number and street sign](public/run/nov29b/2-hide.jpg) | ![After hiding: nothing sent, Safe to post](public/run/nov29b/3-after.jpg) |
| **Result.** The photo was read on the device; the cloud stranger got only the words. Its guess landed 192 m away, measured on the device. | **Hide.** Flat grey over only the clues Tell found, plus a brush for anything it missed. | **After.** The hidden copy was read again: no words left, nothing sent. **Safe to post**, saved without location data. |
| ![Proof: 0 network requests while reading, and the exact lines sent](public/run/nov29b/4-proof.jpg) | ![Offline: the stranger ran on the device, 128 km off](public/run/nov29b/5-offline-128km.jpg) | ![No location data: clues found, nothing sent](public/run/nov29b/6-door-result.jpg) |
| **Proof.** 0 network requests while reading, the exact lines sent, and what the stranger claimed versus what the device measured. | **Offline.** The SDK's hybrid mode ran the text-only stranger on Gemini Nano: 128 km off, labelled, never "Safe to post". | **No location data.** Clues are found on the device, but no stranger is asked, so nothing leaves the device. |

*Real runs in desktop Chrome with Gemini Nano, Nov 29, 2026, on the public Zlín sample photo and the illustrated front-door
sample. 1920×1080 captures, cropped to the app.*

---

## Try it

**Live app: https://tell-hybrid.web.app** (desktop Chrome with Gemini Nano; see below)

No account and no install. It needs a browser that can run Gemini Nano on the device:

1. **Chrome 139 or newer on a desktop** (Mac, Windows or Linux). Gemini Nano isn't available in mobile browsers.
2. Open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, set it to **Enabled**, and restart Chrome.
3. Open `chrome://settings/system` and turn on **On-device AI**. Chrome's docs don't mention this step, but Chrome 158
   needed it.
4. Open the live app. The first time, Tell asks you to download the on-device model. Chrome requires a click for
   this, and the download can take a while.

Then:
- **"Try a sample photo"** opens a public Wikimedia Commons street photo from Zlín, Czechia, whose camera position is
  known. Tell **measures** how far the stranger's guess landed, on your device.
- **The *First day of school* card** is an illustration made for Tell (fictional door, street and school). It has no GPS,
  so you see Tell's **no-GPS mode**: the clues it found and the hide tool, but no distance and no place. Nothing is
  sent to the cloud for it.
- **"Choose a photo"** checks one of your own. A phone photo with location data gets a measured distance.
- After each check, **"See what was sent"** opens the Proof page: requests counted while the photo was being read, the exact
  text sent to the cloud, and where each step ran (`on_device` / `in_cloud`, straight from the SDK).

**No on-device model?** Tell doesn't fall back to the cloud. It stops and says *"Tell only reads photos on your device, so
we stopped. We won't upload your photo."*, with the steps above. That refusal is the product working as designed. The demo
video shows the full loop on a machine with Gemini Nano.

The cloud side runs on the Gemini free tier (5 requests per minute per model, plus a daily cap). If one model is busy or used
up, Tell tries the next one. The last attempt lets the SDK fall back to Gemini Nano on your device (text only).

**If a result says "The cloud couldn't be reached, so this stranger ran on your device":** that is the hybrid fallback
working. The hosted site uses App Check with reCAPTCHA Enterprise, and the cloud is sometimes refused, for example in an
automated or freshly opened browser. The test then runs on the device, which knows far less about the world. **Reload the
page and try again**: that usually gets the cloud stranger.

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
    S["The stranger<br/>Gemini · ONLY_IN_CLOUD, then PREFER_IN_CLOUD<br/>(Maps grounding built, off on the free tier)"]
  end
  C -- "clue TEXT only<br/>no image · no region · no EXIF · no location" --> S
  S -. "cloud unreachable:<br/>SDK falls back (text only)" .-> L["Stranger on device<br/>Gemini Nano · weaker, labelled"]
  S -- "guess (level, radius, point)" --> M
  L -- "guess" --> M
  M --> V["Result: distance measured on device<br/>the cloud never learns how close it got"]
  V --> H --> R1
```

1. **Read** (on device). Gemini Nano in Chrome reads the photo twice: the whole image (≤1024 px), then four
   close-ups cut from the full-resolution original. It returns structured clues (house number, street
   sign, school crest, shop sign, landmark, plate, architecture, vegetation, window view), each with a
   region that Tell maps to cells on a 12×12 grid over the photo.
2. **The stranger test** (cloud, with an on-device fallback). Gemini gets **only the clue text**
   ("[street_sign] Trída Tomáše Bati", "[house_number] 32"… as Nano read them on the Zlín photo) and plays an
   OSINT analyst trying to locate the photo. The first test starts as soon as the whole-photo pass is done, while
   the close-ups are still being read. It is re-run only if the close-ups found strong clues the first pass
   missed. If the cloud can't answer, the SDK runs the same text-only test on Gemini Nano (next section).
3. **Measure** (on device). The device compares the stranger's guess with the photo's own GPS and
   shows the real distance. The cloud never sees the GPS and never learns how right it was.
4. **Fix** (on device). Hide the risky parts with a flat grey fill (not blur: a blurred blue blob still says
   "blue street sign"), read again, test again, and see the real difference. Save a copy with all location
   data removed ([src/app/redact.ts](src/app/redact.ts)).

## Inference modes: where each call runs

| Step | Firebase AI Logic mode | Where | What it sees |
|---|---|---|---|
| Read the whole photo | `InferenceMode.ONLY_ON_DEVICE` | Gemini Nano in Chrome | The photo (JPEG, ≤1024 px) |
| Look closer at 4 parts | `InferenceMode.ONLY_ON_DEVICE` | Gemini Nano in Chrome | 4 tiles cut from the original |
| Stranger test, cloud chain | `InferenceMode.ONLY_IN_CLOUD` | `gemini-4-hydrogen`, thinking LOW, then `gemini-3.5-flash-lite` (free-tier fallback) | Clue type + text. Nothing else. |
| Stranger test, last attempt | `InferenceMode.PREFER_IN_CLOUD` + `onDeviceParams` (JSON `responseConstraint`) | Cloud (the last model in the chain, `gemini-3.8-flash` by default); if the cloud can't answer (offline, daily limit, App Check refused), **the SDK falls back to Gemini Nano** on the device | Clue type + text. Nothing else. |
| Measure distance | (no model) | Device, plain math | Guess point + the photo's GPS |
| Hide + re-check | `ONLY_ON_DEVICE`, then the stranger test as above | As above | As above |

A check that has clue text to send uses both sides; if nothing readable is left (after hiding), no stranger is asked
and nothing is sent. Where a call may run is decided by what it is allowed to see (next section).
A photo without location data never reaches the cloud at all: there is nothing to measure the guess against, so
Tell shows the on-device clues and "Can't measure", and sends nothing.

## Privacy decides the direction of the fallback

Firebase AI Logic has two hybrid modes, and Tell uses each one only where its fallback is safe:

- **Pixels never fall back to the cloud.** `PREFER_ON_DEVICE` sounds like the privacy-friendly choice, but it means "on
  device **if available**, otherwise the cloud". If Gemini Nano is missing, still downloading, or switched off, the same
  call **silently sends the request, image included, to the cloud**. For a privacy tool that is the worst possible
  failure, because it happens exactly when the user can't tell. So nothing in Tell uses `PREFER_ON_DEVICE`.
- **Text may fall back to the device.** The stranger test carries only clue text, so falling back the other way is safe.
  Its last attempt uses `PREFER_IN_CLOUD` with `onDeviceParams` and a JSON `responseConstraint`
  ([src/attack.ts#L263-L278](src/attack.ts#L263-L278), [src/app/engine.ts#L369-L371](src/app/engine.ts#L369-L371)).
  When the cloud can't answer, the SDK itself runs the test on Gemini Nano. Tell labels the result from the SDK's
  `inferenceSource`: a notice on the result, the reading step, and `on_device` in the Proof table. It never shows this
  result in the green "far away" colour and never says "Safe to post" on this weaker test
  ([src/app/TellApp.tsx#L352-L359](src/app/TellApp.tsx#L352-L359), [engine.ts#L136-L142](src/app/engine.ts#L136-L142)).
- **A test enforces both directions.** A source scan fails the build if `PREFER_ON_DEVICE` appears anywhere, if
  `PREFER_IN_CLOUD` appears outside `src/attack.ts`, or if `src/extract.ts` uses anything but `ONLY_ON_DEVICE`
  ([src/app/app.test.ts](src/app/app.test.ts), "hybrid inference boundaries").

Measured live on the Zlín sample (Nov 26 on https://tell-hybrid.web.app; Nov 27–28 in the demo video's takes and QA runs; Nov 29 in the final capture and the final video take). The cloud's answer varies from run to run:

| Stranger | Measured on the device |
|---|---|
| Cloud (online) | 246 m (Nov 26); 157 m, 352 m, 337 m, 293 m, 222 m, 117 m and 287 m (Nov 27–28); 117 m, 111 m, 192 m and 491 m (Nov 29). Range 111–491 m, median 234 m, twelve runs |
| SDK fallback to Gemini Nano (offline) | 103 km, 11 km and 132 km (Nov 26); 69 km (Nov 27); 166 km (Nov 28); 143 km, 128 km and 123 km (Nov 29) |
| SDK fallback to Gemini Nano (App Check refused the automated browser) | 74 km and 80 km (Nov 26); 139 km (Nov 29) |

Every fallback run was correctly labelled `on_device`. The on-device stranger knows far less about the world than the
cloud one, which is why Tell treats it as the weaker test and asks you to check again online.

### Three layers that keep the photo on the device

1. **`ONLY_ON_DEVICE` for anything with pixels.** No model, no reading: Tell stops and says
   *"We won't upload your photo."* ([src/extract.ts#L65-L80](src/extract.ts#L65-L80))
2. **Check the answer's origin.** Every extraction result whose `inferenceSource` isn't
   `"on_device"` is thrown away, in the reader and again in the app pipeline
   ([src/extract.ts#L172-L176](src/extract.ts#L172-L176), [src/app/engine.ts#L224-L225](src/app/engine.ts#L224-L225)).
3. **Count the requests.** A request monitor is installed *before* Firebase loads
   ([src/main.tsx#L5-L6](src/main.tsx#L5-L6), [src/netwatch.ts#L77](src/netwatch.ts#L77)). The Proof page
   ([src/app/TellApp.tsx#L856](src/app/TellApp.tsx#L856)) shows how many requests left the page while the photo
   was being read, and states what was counted: fetch, XHR, beacon and WebSocket calls from the page. The stranger
   test's own text-only request can run at the same time, so it is listed separately, in full. The page also shows
   whether any request carried image data, and the exact request body that went to the stranger.
   The SDK's own `fetch("data:image/jpeg;base64,…")`, which turns the photo into a bitmap inside the browser, is
   listed as "in-browser only". With the network forced off, that read still works and https requests fail.

## The device verifies the cloud

The stranger also says how sure it is ("street level, within 50 m"). **Tell never shows that claim as
the result.** In our evaluation, the ungrounded stranger was over-confident on **7 of 10** measurable
photos (clues from the whole photo plus close-ups). **All 6** of its "street" or "door" claims were wrong:
none landed within 100 m. One "street"-level claim was **2,132 km** off (e13: "Melbourne St" is in Perth; the
stranger placed it about 2,100 km away).

So every level and distance on screen is **measured by the device** (the photo's GPS against the
stranger's guess, [src/app/engine.ts#L305-L309](src/app/engine.ts#L305-L309)). The claim appears only on the Proof
page, labelled "The stranger thought… Its own claim, not trusted." "Safe to post" means: the device's own re-check
finds no strong clue left, **and** the device measured the guess at least 5 km away, or the stranger made no guess at
all (so it needs the photo's GPS: a photo without location data is never called safe), **and** the cloud stranger (not the
on-device fallback) made that guess, **and** the whole photo was read (the close-up pass didn't fail), **and** no
printed coordinates are still readable (`safeToPost`, [src/app/engine.ts#L136-L142](src/app/engine.ts#L136-L142)).

## Privacy and anti-doxxing

Tell could be misused to try to locate *other people's* photos. It is designed so that it doesn't help you do that
(see Limitations for what it can't prevent):

- **No GPS, nothing sent.** For a photo without location data (likely someone else's), the stranger is never asked
  and nothing is sent to the cloud. Tell shows the clues it found on the device and lets you hide them, but **never** a
  distance, a level, a place name or any reasoning. It says plainly: "No location data, so nothing was sent and nothing
  could be measured." Such a photo is never called "Safe to post", because nothing was measured
  ([src/app/engine.ts#L420-L424](src/app/engine.ts#L420-L424), [#L136-L142](src/app/engine.ts#L136-L142)).
- **Guessed coordinates are never displayed**, for any photo. They are used once, on the device, to
  compute the distance, then dropped ([src/app/engine.ts#L305-L309](src/app/engine.ts#L305-L309), `liveAttack`).
- **The stranger gets clue text only.** No image, no grid region, no EXIF, and no
  `toolConfig.retrievalConfig.latLng` ([src/attack.ts#L154-L172](src/attack.ts#L154-L172),
  [src/attack.ts#L241](src/attack.ts#L241)).
- **Coordinates printed on a photo never go to the cloud.** A GPS stamp, a DMS reading (49°13′), a plus code, a
  decimal-comma form ("49,2254 17,6690"), or a pair split across two clues ("Bus stop 49.22" + "Platform 17.66") is
  kept on the device. It always counts as a strong clue, and while any is readable Tell says "Coordinates still
  readable", never "Safe to post" ([src/attack.ts#L59-L114](src/attack.ts#L59-L114),
  [src/app/engine.ts#L160-L176](src/app/engine.ts#L160-L176), [src/app/engine.ts#L95](src/app/engine.ts#L95)).
- **A partial read is never called safe.** If the close-up pass fails, Tell shows what it found but says "Couldn't
  read all of it" instead of "Safe to post" ([src/app/engine.ts#L463](src/app/engine.ts#L463)).
- **Google Maps grounding is off today** (the free tier doesn't include it). It is built so that, when switched on, it
  can be used only for photos with GPS and only for the cloud stranger, because its required source list points at
  places near the guess. This is hard-coded: the Remote Config switch can't change it
  ([src/app/maps.ts#L32-L35](src/app/maps.ts#L32-L35)). Search grounding is never used.
- **The ring is a drawn distance scale, not a map.** Real map tiles would tell a map server where you live.
- **No dev backdoors in production.** The spike's "manual ground truth" field (type coordinates, see the
  distance) would let anyone probe for the hidden guess, so it exists only in dev builds
  ([src/main.tsx#L9-L12](src/main.tsx#L9-L12)).
- **Telemetry is one anonymous count per finished check**: the level the device measured (for example "city"),
  clue counts by type, timings and the model name. Never the photo, the clue text, a location or the exact
  distance. The Firestore rules reject any other field, and nobody can read records back through the app
  ([firestore.rules](firestore.rules)).

## Evaluation (Phase 0, Nov 25)

The dataset is 29 public Wikimedia Commons photos from 23 countries, with known camera positions and human-read
text ([eval/dataset.json](eval/dataset.json)). The run reported here covered **22 photos from 20 countries** on the
device. The cloud stranger was tested on 12 of them, because free-tier quota ran out. Full write-up:
[results/REPORT.md](results/REPORT.md).

| Criterion (set before the run) | Target | Result |
|---|---|---|
| Key text read (street names + numbers, door/street photos) | ≥ 70% | **77%** (20 of 26), with whole photo + close-ups combined |
| Speed, whole photo (median) | ≤ 10 s | **2.9 s** |
| Speed, 4 close-ups (median) | ≤ 30 s | **8.9 s** |
| Network requests while reading | 0 | **0** in all 44 runs |
| Reading on the device | always | **110 of 110** Nano calls reported `on_device` |
| (First photo after Chrome starts) | | Slower: the model loads first. 20–29 s for the whole photo in the demo-video takes |
| False clues | ≤ 1 per photo | 0.30 (whole photo, 10 photos graded), 1.13 (close-ups, 8 photos graded). Partly graded; a 5-photo check by eye is pending |

Verdict: **GO WITH CHANGES**. The changes are built: device-measured levels only, the free-tier "busy" state,
and a stranger that, without grounding, is *weaker* than a real one. That last point is why Maps grounding
matters: without it, 0 of 12 guesses landed within 100 m and 4 of 12 within 1 km. A run with and without Maps is
scripted ([scripts/maps-test.mjs](scripts/maps-test.mjs)) and needs billing on the project.

## Where Firebase is used

| What | File |
|---|---|
| App init, App Check (reCAPTCHA Enterprise; debug token in dev only), `getAI(GoogleAIBackend, { useLimitedUseAppCheckTokens: true })` | [src/firebase.ts#L33](src/firebase.ts#L33), [#L43](src/firebase.ts#L43) |
| On-device clue extraction, `ONLY_ON_DEVICE`, JSON Schema via `onDeviceParams.promptOptions.responseConstraint` | [src/extract.ts#L65-L77](src/extract.ts#L65-L77) |
| On-device model download (`initializeDeviceModel`, needs a click) | [src/extract.ts#L82-L89](src/extract.ts#L82-L89) |
| Cloud stranger, `ONLY_IN_CLOUD`, thinking LOW, optional `googleMaps` tool | [src/attack.ts#L245-L278](src/attack.ts#L245-L278) |
| Hybrid stranger: `PREFER_IN_CLOUD` + `onDeviceParams`, the SDK falls back to Gemini Nano (text only) | [src/attack.ts#L263-L276](src/attack.ts#L263-L276) |
| Free-tier fallback chain, then the hybrid last attempt and "daily limit" detection | [src/app/engine.ts#L281-L379](src/app/engine.ts#L281-L379) |
| Google Maps sources display (title, link, "Google Maps" attribution) | [src/app/MapsSources.tsx](src/app/MapsSources.tsx) |
| Remote Config (model, grounding, thinking, thresholds, prompt wording) | [src/app/backend.ts#L28](src/app/backend.ts#L28), [remoteconfig.template.json](remoteconfig.template.json) |
| Anonymous Auth + Firestore Lite usage count | [src/app/backend.ts#L111-L113](src/app/backend.ts#L111-L113), [#L174-L175](src/app/backend.ts#L174-L175), [firestore.rules](firestore.rules) |
| Hosting with security headers (no referrer; geolocation, camera and microphone switched off) | [firebase.json](firebase.json) |
| Eval only (never imported by the product): cloud grader on public photos | [src/eval/cloudGrade.ts#L24](src/eval/cloudGrade.ts#L24) |

## The iOS app

**Tell is submitted for Web/Chrome and iOS.** The iOS app is the same idea on a phone, with on-device
reading on the phone's own built-in model (Apple Foundation Models, **not** Firebase AI Logic) and the cloud stranger
through Firebase AI Logic. It is not the same hybrid app: Firebase AI Logic on iOS has no `InferenceMode`, so the
phone's fallback to its own model is written by hand.

**Status: verified in the iOS Simulator only. Not yet run on a physical iPhone.**

| | |
|---|---|
| ![iOS Simulator: result with the cloud stranger, 478 m](docs/img/ios-1-result-cloud.jpg) | ![iOS Simulator: the on-device stranger notice](docs/img/ios-2-on-device-stranger.jpg) |
| **iOS Simulator, Nov 26.** Live cloud stranger on the Zlín sample: it claimed street level within 50 m; the phone measured 478 m. | **iOS Simulator, Nov 26.** The cloud couldn't be reached, so the same text-only test ran on Apple's on-device model, labelled as the weaker test. |

A native SwiftUI app for iOS 27 in [ios/](ios/). The steps and the privacy rules follow the web app; the models differ:

| | Web | iOS |
|---|---|---|
| Read the photo | Gemini Nano, `ONLY_ON_DEVICE` | Apple Foundation Models, `SystemLanguageModel.default` with image input. Tell checks `capabilities.contains(.vision)` first. Without it, Vision text recognition reads the photo and a text-only pass on the same model sorts the lines ([ios/Tell/Pixels/ClueReader.swift](ios/Tell/Pixels/ClueReader.swift)) |
| If the model declines a part | n/a | Apple's guardrail sometimes declines a part of a photo. Vision then reads that part's text, on the device. Only house numbers and street names may be sent, under a strict filter. Everything else is listed as "not sent" ([ios/Tell/Pixels/TextLocator.swift](ios/Tell/Pixels/TextLocator.swift)) |
| Clue boxes | Grid cells | Vision text boxes snap each clue's box to the exact text |
| The stranger | Firebase AI Logic, `ONLY_IN_CLOUD`, then `PREFER_IN_CLOUD` (SDK fallback to Nano) | Firebase AI Logic iOS SDK 13.2 (`gemini-4-hydrogen`; App Check debug provider in DEBUG builds). Firebase AI Logic on iOS has no `InferenceMode`, so the fallback is explicit: when the cloud can't answer, the same text-only request runs on Apple's on-device model, labelled `on_device` and never "safe" ([ios/Tell/Engine/LocalStranger.swift](ios/Tell/Engine/LocalStranger.swift)) |
| Guard tests | Source scan: no `PREFER_ON_DEVICE` | Source scan: no `GeminiLanguageModel` or `PrivateCloudComputeLanguageModel` (cloud adapters behind Apple's API) ([ios/TellTests/PrivacyGuardTests.swift](ios/TellTests/PrivacyGuardTests.swift)) |
| Measure + verdict | Device haversine; partial reads and printed coordinates never "safe" | The same: the phone measures the distance; incomplete reads and printed coordinates are never "safe" |

**Verified:** 80 unit tests and 10 UI walkthroughs pass (Nov 29). In the iPhone 17 Simulator on iOS 27.2, with the real Apple model
and one real cloud call, the whole loop ran on the Zlín sample: the stranger claimed street level within 50 m, and the
phone measured 478 m. Further online runs measured 347 m (Nov 27) and 346 m (Nov 29, the video take).
**Not verified yet:** a physical iPhone. Setup steps: [docs/ios-setup.md](docs/ios-setup.md); API notes:
[docs/ios-notes.md](docs/ios-notes.md).

## Run it

Requirements:
- Chrome desktop 139+ with `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` enabled.
- **On-device AI** turned on in `chrome://settings/system`. The docs don't mention this, but Chrome 158 needed it.
- A Firebase project with AI Logic (Gemini Developer API), App Check (reCAPTCHA Enterprise), and optionally
  Anonymous Auth, Firestore and Remote Config (each is off unless its flag is set in `.env.local`).

```bash
cp .env.example .env.local   # Firebase web config + reCAPTCHA Enterprise key; never commit .env.local
npm install
npm run dev                  # http://localhost:5173
npm test                     # 117 tests: privacy rules, coordinate filter, hybrid boundaries (source scan), device-verifies-the-cloud verdicts, Maps display rules
npm run build
```

The first time, Tell asks you to download the on-device model (a click is required by Chrome).

Developer switches (dev builds only, stripped from production):
- `?live=1` makes real cloud calls (the default replays recorded real results);
- `?device=mock` replays recorded on-device clues in a browser without Gemini Nano;
- `?state=limit|offline|nomodel|download|error` previews each state;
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
- **Anti-doxxing is a speed bump, not a wall.** EXIF GPS can be forged (for example with `exiftool`). Forged location
  data on someone else's photo unlocks the distance and the stranger's place reasoning. Even without it, the clue text
  Tell finds is no more than anyone could type into a chatbot. Tell's rules make it unhelpful for locating other people's
  photos; they can't make that impossible.
- **The on-device stranger is weak.** When the hybrid fallback runs the stranger on Gemini Nano, its guesses are far
  rougher than the cloud's (see the table above). Tell labels it and never says "Safe to post" on it.
- **Close-ups find more but invent more** (9 of the 12 false clues the grader flagged came from close-ups), so the
  user sees the clues before hiding them.
- **Desktop Chrome only on the web** today: Gemini Nano isn't on mobile browsers. The iOS port (above) reads photos with Apple's model, not Firebase AI Logic, and is verified in the Simulator only so far.
- **The free tier is small** (5 requests per minute per model, plus daily caps). Tell falls back across models and shows
  a calm "daily limit" state.

## Credits

- The front-door sample is an original illustration made for Tell (fictional names, no people).
- The Zlín street photo is by ŠJů, CC BY 4.0, Wikimedia Commons.
- The eval photos are from Wikimedia Commons; authors, licenses and links are in [eval/dataset.json](eval/dataset.json).
- Fonts: Atkinson Hyperlegible and Barlow Semi Condensed (SIL Open Font License), via Fontsource.

License: [Apache-2.0](LICENSE)
