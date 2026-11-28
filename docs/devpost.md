# Devpost write-up

> Nov 28. Ready to paste into the Devpost form. The only open field is the **video URL** (marked [update]). Written for
> today's state: iOS verified in the Simulator, Maps grounding off. If the physical-iPhone test or the Maps test happens
> before submitting, change the two lines that say so (search "Simulator" and "Maps grounding"). Every number here comes
> from our own measurements (`results/REPORT.md`, and the Nov 26–28 live runs on the Zlín sample) or from the code. Don't
> add any others. Make the GitHub repo **public** before submitting.
>
> **Pending (not in the live app as of Nov 28): photos without location data skip the stranger test.** When that commit
> lands, make these three edits, and only then:
> 1. Testing instructions: after "(clues only, no distance or place)" add "; nothing is sent to the cloud for it".
> 2. "Anti-doxxing by design": after "A photo without GPS is probably someone else's." add "For those, nothing leaves
>    the device at all: there is no location to check a guess against, so Tell doesn't ask the stranger."
>    and change the next sentence's start to "Tell shows the clues it found…".
> 3. "Accomplishments", the anti-doxxing list: change "No GPS means no distance, no place and no reasoning shown." to
>    "No GPS means nothing is sent, and no distance, place or reasoning is shown."

## Form fields

| Field | Value |
|---|---|
| Project name | Tell |
| Tagline (≤ 60 chars) | See how close a stranger could get before you post. |
| Platform | **Web/Chrome**: this is the entry. Bonus: an **iOS** port (SwiftUI) of the same idea, shown in the video, verified in the Simulator. It reads photos with the phone's built-in model (Apple Foundation Models); only its cloud stranger uses Firebase AI Logic |
| New or existing project | New. Built during the submission period (first commit Nov 23, 2026), with an AI coding assistant. No pre-existing code |
| Code | https://github.com/Jasekeee/tell (Apache-2.0) |
| Try it out | https://tell-hybrid.web.app (and the GitHub repo) |
| Video | [update: public YouTube link, ≤ 3:00] |

**One-liner:** Before you post a photo, see how close a stranger could get. On-device AI reads it for clues, only
the words go to a stranger in the cloud, and your device measures how close the guess landed. The photo never leaves.

**Elevator pitch (the "About" box, or the first lines of the story):**

> A house number by the door, a street sign behind the car, a school name on a backpack. Strangers don't need your
> GPS; they read the background. Tell reads your photo on your own device, sends only the words it found to a stranger
> in the cloud, and lets your device measure how close that stranger's guess landed. Then it helps you hide what gives
> the place away and checks again. The photo never leaves your device, and the cloud never learns how close it got.

**Testing instructions (paste into the form):**

> Use desktop Chrome 139 or newer. Enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, restart
> Chrome, and turn on "On-device AI" in `chrome://settings/system`. Open the live app. The first time, click to
> download the on-device model. Then click "Try a sample photo": a public street photo from Zlín, Czechia, with a known
> camera location, so you see a distance measured on your device. The "First day of school" card has no GPS, so you see
> the no-GPS mode (clues only, no distance or place). After a check, "See what was sent" opens the Proof page. No login is
> needed. Without an on-device model, Tell refuses on purpose ("We won't upload your photo"). Pixels never fall back to
> the cloud. If a result says "The cloud couldn't be reached, so this stranger ran on your device", that is Firebase AI
> Logic's hybrid fallback running the text-only test on Gemini Nano. App Check sometimes refuses a fresh or automated
> browser, so reload and try again for the cloud stranger. The cloud side runs on the Gemini free tier, so on a busy day
> you may see "Daily limit reached". The video shows the full loop.

---

## For the judges, in four lines

- **Technological implementation:** Firebase AI Logic in three modes, each chosen by what the call may see.
  `ONLY_ON_DEVICE` (Gemini Nano) sees the pixels. The stranger test sees only words: `ONLY_IN_CLOUD` first, then
  `PREFER_IN_CLOUD`, so the SDK itself falls back to Gemini Nano when the cloud can't answer. A source-scan test keeps
  `PREFER_ON_DEVICE` out of the code. Three independent guards keep the photo local.
  App Check, Remote Config, Anonymous Auth, Firestore and Hosting complete the build. A 22-photo evaluation came before
  any UI.
- **Design:** a complete loop (read → stranger test → measure → hide → re-check → save a clean copy), with calm screens
  for "no model", "downloading", "offline" and "daily limit", plus a Proof page.
- **Impact:** for parents, sellers and anyone who posts from home. A house number, a school crest or a street sign is
  enough to find a door, and today you can't check that without uploading the photo.
- **Idea:** privacy decides the direction of the fallback: pixels never fall back to the cloud, and text may fall back
  to the device. The cloud plays the attacker, and the device, which holds the ground truth, grades it. The cloud never
  learns how close it got.

## Inspiration

Most of us have posted a photo that says more than we meant: a house number by the door, a school crest
on a sweater, a street sign behind a kid on the first day of school. Strangers who geolocate photos for
fun or for worse don't need GPS data. They read the background.

The obvious fix, "upload your photo and we'll check it", is the wrong one. A privacy tool that sends your
photo to a server has already failed. We wanted the check to happen where the photo already is, and to
use the cloud only for what the device can't do: know the world well enough to play the stranger.

That split is exactly what hybrid inference is for.

## What it does

Tell answers one question before you post: **how close could a stranger get to where this photo was taken?** It
answers without your photo ever leaving your device.

1. **You pick a photo.** Tell reads it **on your device** with Gemini Nano (Firebase AI Logic,
   `ONLY_ON_DEVICE`): the whole image, then four close-ups cut from the full-resolution original. Out come structured
   clues (house number, street sign, school crest, shop sign, landmark, plate, architecture, vegetation, window view),
   each placed on the photo.
2. **The stranger test.** Only the clue **text** goes to Gemini in the cloud, which plays an OSINT analyst and guesses
   where the photo was taken. It gets no image, no position in the photo, no EXIF and no location. If the cloud can't
   answer, Firebase AI Logic's hybrid mode runs the same text-only test on Gemini Nano, and Tell says so on screen.
3. **Your device checks the stranger.** Tell compares the guess with the photo's own GPS, on the device, and shows one
   measured number: *"The stranger's best guess landed … from where this photo was taken."* On the public Zlín street
   photo, the live site measured 246 m on Nov 26, and 157–352 m in four later runs (293 m in the demo video, Nov 28). The cloud never learns how right it was.
4. **Fix it.** Tap the clues to hide them (a flat grey fill, not a blur). Tell reads the photo again, runs the stranger
   again, and shows the real difference. "Safe to post" needs all of these: no strong clue left on the device's re-check,
   (with GPS) a guess at least 5 km away, a cloud stranger rather than the weaker on-device fallback, a complete read
   (a failed close-up pass is never "safe"), and no printed coordinates still readable. Save a clean copy with all
   location data stripped. On the Zlín photo (Nov 28), after four clues were hidden, the stranger couldn't make any guess
   at all, and the re-check said "Safe to post".
5. **Check it yourself.** The "See what was sent" page shows:
   - how many requests left the page while your photo was being read, and what was counted (fetch, XHR, beacon and
     WebSocket calls from the page; the stranger test's own text request is listed separately);
   - whether any request carried image data;
   - the exact lines of text and the raw request body sent to the cloud;
   - where each step ran (`on_device` / `in_cloud`, straight from the SDK).

**Anti-doxxing by design.** A photo without GPS is probably someone else's. For those, Tell shows the clues it found
and lets you hide them, but never a distance, a measured level, a place or the stranger's reasoning. The guessed
coordinates are never displayed for any photo. This doesn't help you locate other people's photos, but it isn't a
wall: forged EXIF GPS unlocks the distance and the place reasoning, and the clue text alone is no more than anyone
could paste into a chatbot.

If your browser has no on-device model, Tell doesn't quietly fall back to the cloud. It stops and says:
*"We won't upload your photo."*

## How we built it

- **Web app:** Vite + React + TypeScript, Firebase JS SDK 13.4.0.
- **On device:** Gemini Nano in Chrome through **Firebase AI Logic** with `InferenceMode.ONLY_ON_DEVICE`. Clue
  extraction is constrained to a JSON Schema (`onDeviceParams.promptOptions.responseConstraint`). Four close-up
  tiles are cut from the full-resolution original, so small signs stay readable. The first cloud test starts as soon as
  the whole photo is read, while the close-ups are still running. It is re-run only if the close-ups add strong new clues.
- **In the cloud:** `gemini-4-hydrogen` through **Firebase AI Logic** (Gemini Developer API) with `ONLY_IN_CLOUD`.
  Thinking level is LOW: on ambiguous clues it gave the same answer in 9.8 s instead of 71 s. Output is a JSON schema,
  ready for **Grounding with Google Maps** (photos with GPS only, hard-coded), switched **off** for now: the free tier
  doesn't include Maps grounding. On the free tier, Tell falls back from hydrogen to `gemini-3.5-flash-lite`.
- **Hybrid routing for the text-only call:** the last attempt (`gemini-3.8-flash` by default) uses
  `InferenceMode.PREFER_IN_CLOUD` with `onDeviceParams` and a JSON `responseConstraint`. When the cloud can't answer
  (offline, daily limit, App Check refused), the SDK itself falls back to Gemini Nano. Tell reads the SDK's
  `inferenceSource` and labels the result as on-device: a notice on the result, the reading step, and `on_device` in
  the Proof table. It never says "Safe to post" on that weaker test. Pixels stay `ONLY_ON_DEVICE`.
- **App Check** with reCAPTCHA Enterprise and limited-use tokens on every AI request. No background token refresh, so
  nothing leaves the page while a photo is being read.
- **Remote Config** for the model, grounding, thinking level, thresholds and prompt wording, so we can change the
  stranger without shipping an update. Nothing in it can change *where* a call runs.
- **Anonymous Auth + Firestore Lite** for one anonymous count per finished check: the measured level, clue counts,
  timings and the model name. Create-only rules accept exactly those fields, and nobody can read them back.
- **Firebase Hosting** with security headers (no referrer; geolocation, camera and microphone switched off).
- **44 unit tests** for the privacy rules: the prompt carries clue text only, printed coordinates never leave the
  device, the device verifies the cloud, no coordinates are displayed, and the Maps display rules hold. A source scan fails the build if `PREFER_ON_DEVICE`
  appears anywhere, if `PREFER_IN_CLOUD` appears outside the text-only stranger, or if pixel reading uses any mode but
  `ONLY_ON_DEVICE`.
- **Bonus: an iOS port (verified in the Simulator; not yet on a physical iPhone).** The web app is the entry. The iOS
  app is the same idea on a phone, in SwiftUI for iOS 27: on-device reading with the phone's own built-in model (Apple
  Foundation Models, not Firebase AI Logic), and the cloud stranger through Firebase AI Logic. It is not the same hybrid
  app: Firebase AI Logic on iOS has no `InferenceMode`, so the phone's fallback is written by hand. The steps and privacy
  rules follow the web app.
  - **Reading:** Apple Foundation Models (`SystemLanguageModel.default`) reads the photo with image input, after checking
    `capabilities.contains(.vision)`. Without that capability, Vision text recognition plus a text-only pass on the same
    model reads it instead.
  - **When Apple's guardrail declines a part:** Vision reads that part's text on the device. Only house numbers and street
    names may then be sent, under a strict filter. Everything else is shown as "not sent". Vision's text boxes also snap
    each clue's box to the exact text.
  - **The stranger:** Firebase AI Logic iOS SDK 13.2 (`gemini-4-hydrogen`, App Check debug provider in DEBUG builds).
    Firebase AI Logic on iOS has no `InferenceMode`, so the fallback is explicit: when the cloud can't answer, the same
    text-only request runs on Apple's on-device model, labelled `on_device` and never "safe".
  - **Guards:** source-scan tests ban `GeminiLanguageModel` and `PrivateCloudComputeLanguageModel`. The phone measures
    the distance, and incomplete reads are never "safe".
  - **Tested so far:** 52 unit tests and 9 UI walkthroughs. In the iPhone 17 Simulator (iOS 27.2), with the real Apple
    model and one real cloud call, the stranger claimed street level within 50 m on the Zlín sample, and the phone
    measured 478 m (347 m in a second run on Nov 27). Not yet run on a physical iPhone.
- **An evaluation harness, built before any UI.** The dataset is 29 public Wikimedia Commons photos from 23 countries
  with known camera positions. The reported run covered 22 photos from 20 countries. A dedicated Chrome with Nano is
  driven over the DevTools protocol, and each run saves after every step and resumes.

## Challenges we ran into

- **The `PREFER_ON_DEVICE` trap.** The "prefer" mode falls back to the cloud when the local model is missing. For us
  that would mean silently uploading the photo exactly when the user can't tell. We use `ONLY_ON_DEVICE` for
  everything with pixels, discard any result whose `inferenceSource` isn't `on_device`, and count requests independently.
- **Using hybrid routing where it's safe.** Our first build had no hybrid fallback at all, so a dropped connection or an
  App Check refusal simply ended the stranger test. The fix was to turn the fallback around: the text-only stranger test
  now ends with `PREFER_IN_CLOUD`, so the SDK runs it on Gemini Nano when the cloud can't answer. Then we had to be honest
  about what that means. Measured live on the Zlín sample on Nov 26, the cloud stranger landed 246 m away (157–352 m in four later runs). The on-device
  fallback landed 11–166 km away in five offline runs, and 74–80 km in two runs where App Check refused the
  automated browser. Every one was correctly labelled `on_device`. So the fallback result gets a clear notice, no green
  "far away" look, and never a "Safe to post".
- **Our own request counter caught the SDK.** The first build reported one "network request" per photo. It was the
  SDK turning the image into a bitmap with `fetch("data:image/jpeg;base64,…")`. We proved it's local by forcing the
  browser offline (the `data:` fetch still worked, https failed), and now the Proof page shows it as "in-browser only".
- **The stranger is over-confident.** Without grounding, it was over-confident on 7 of 10 measurable photos.
  **All 6** of its "street"/"door" claims were wrong, and one was **2,132 km** off. So we made a rule: **the device
  verifies the cloud.** Every level and distance on screen is measured on the device. The model's own claim appears
  only on the Proof page, labelled "The stranger thought… Its own claim, not trusted."
- **Blur isn't hiding.** A blurred blue rectangle still says "blue street sign" to a model. Tell hides with flat grey boxes.
- **Undocumented setup.** Chrome 158 also needed "On-device AI" switched on in `chrome://settings/system`, which the
  docs don't mention. Automating Chrome with Playwright's default flags blocked the model download, so we attach over CDP instead.
- **Free-tier reality.** At 5 requests per minute per model, plus daily caps, the evaluation hit "quota used up" or
  "high demand" on 14 cloud steps (final failures, after retries). The app needed a model fallback chain and a calm "daily limit" state that still lets
  you hide what the device found.
- **When there's nothing left, small models invent.** After hiding everything, Nano once "found" example clues
  from our own instructions. We filter those out now.
- **Coordinates printed on the photo.** A GPS stamp in the corner of a photo would hand the cloud the exact location,
  which is the one thing the stranger must never get. Printed coordinates (GPS stamps, DMS, plus codes, decimal-comma
  forms, and pairs split across two clues) now never leave the device. They always count as a strong clue and block
  "Safe to post" ("Coordinates still readable"). An automated security review found edge cases in our first filter:
  "49,2254 17,6690" versus "49.225,17.669", full-width digits, pairs split across clues in either order, and numbers
  hidden in punctuation. Each one is fixed fail-closed: when in doubt, the text stays on the device. We also made sure a
  partial read (a failed close-up pass) is never called safe.
- **Maps attribution vs anti-doxxing.** Maps-grounded answers must show their sources, and those sources are places
  near the guess. For someone else's photo that would turn Tell into a locator. So Maps grounding is built to work only
  for photos with GPS, which are likely your own, and this is hard-coded. (It is switched off today: the free tier
  doesn't include it.)

## Accomplishments that we're proud of

- **0 network requests in all 44 on-device reading runs**, and 110 of 110 Nano calls reported `on_device`.
- **77% of key text** (street names and house numbers, 20 of 26) read correctly on the device, in **2.9 s** for the
  whole photo and **8.9 s** for the close-ups (medians, model already loaded; the first photo after Chrome starts takes 20–30 s). All three beat targets we set before running the eval.
- **A privacy design you can check yourself.** The Proof page shows the exact request body and states what its request
  counter covers.
- **Anti-doxxing by design:** Tell doesn't help you locate other people's photos.
  - No GPS means no distance, no place and no reasoning shown.
  - The guessed coordinates are never displayed.
  - Dev-only test aids that could probe the hidden guess never ship.
- **Honest evaluation.** We published the attacker's failures and our own false clues next to the wins: 0.30 false
  clues per photo for the whole image and 1.13 for the close-ups, on partial grading.

## What we learned

- Hybrid AI isn't only about cost or speed. **Privacy decides the direction of the fallback.** Pixels must never fall
  back to the cloud (`ONLY_ON_DEVICE`), and text may fall back to the device (`PREFER_IN_CLOUD`). The mode flag is a
  security boundary: choose it per call, verify `inferenceSource`, and enforce it with a test.
- A fallback model isn't the same test. On the same photo, the on-device stranger landed 11 km to 166 km away, where the
  cloud one landed 157–352 m away, so the UI has to say which one answered.
- A cloud model's self-reported confidence isn't a measurement. When the device holds the ground truth, let the device judge.
- Splitting "seeing" from "knowing" works. A small on-device model is good at reading text in pixels, and a large cloud
  model is good at knowing where "Presidente Carranza, Coyoacán" is.
- Measure first. The eval harness found the over-confidence, the false clues from close-ups and the quota limits before
  we designed a single screen.
- Without grounding, the stranger is weaker than a real one: 0 of 12 guesses landed within 100 m, and 4 of 12 within
  1 km. So today Tell *under*-states the risk on photos with a clear name.

## What's next for Tell

- **Maps grounding** for photos with GPS: built, display rules tested, waiting for a paid tier. A grounded stranger is
  closer to a real one, so Tell's warning would be closer to the real risk.
- **iOS on real phones:** the port is built and verified in the Simulator; next is the physical iPhone test.
- **More than text:** faces of children, famous views, reflections in windows, visible screens.
- **Check before posting, everywhere:** a share-sheet step on mobile, and an optional browser extension that checks a
  photo before you upload it to a social site.
- **For families and schools:** a simple "first day of school" guide that runs the check on device.

## Built with

`firebase` · `firebase-ai-logic` · `gemini-nano` · `chrome-built-in-ai` · `gemini-api` · `gemini-4-hydrogen` ·
`firebase-app-check` · `recaptcha-enterprise` · `firebase-remote-config` · `firebase-authentication` · `cloud-firestore` ·
`firebase-hosting` · `react` · `typescript` · `vite` · `vitest` · `playwright` · `exifr` · `wikimedia-commons`

`apple-foundation-models` · `swiftui` · `swift` (the bonus iOS port; Apple's model does its on-device reading, `firebase-ai-logic` its cloud stranger)

Add `grounding-with-google-maps` only if Maps is switched on before submitting.

## Links

- Code: https://github.com/Jasekeee/tell
- Live demo: https://tell-hybrid.web.app
- Video: [update: public YouTube link]
