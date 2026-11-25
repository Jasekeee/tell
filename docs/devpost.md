# Devpost write-up (draft)

> Draft, Nov 26. Lines marked **[update]** depend on work still to come: the iOS app, and the with/without
> Maps run on Nov 27. Every number here comes from our own measurements (results/REPORT.md). Don't add any others.

**Project name:** Tell

**Tagline (≤ 60 chars):** See how close a stranger could get before you post.

**One-liner:** On-device AI reads your photo for location clues. Only the words go to a cloud "stranger".
Your device then measures how close it got, and helps you hide what gives it away.

---

## Inspiration

Most of us have posted a photo that says more than we meant: a house number by the door, a school crest
on a sweater, a street sign behind a kid on the first day of school. Strangers who geolocate photos for
fun or for worse don't need GPS data. They read the background.

The obvious fix, "upload your photo and we'll check it", is the wrong one. A privacy tool that sends your
photo to a server has already failed. We wanted the check to happen where the photo already is, and to
use the cloud only for what the device can't do: know the world well enough to play the stranger.

That split is exactly what hybrid inference is for.

## What it does

1. **You pick a photo.** Tell reads it **on your device** with Gemini Nano (Firebase AI Logic,
   `ONLY_ON_DEVICE`): the whole image, then four close-ups. Out come structured clues (house number, street
   sign, school crest, shop sign, landmark, plate, architecture, vegetation, window view), each placed on the photo.
2. **The stranger test.** Only the clue **text** goes to Gemini in the cloud (`ONLY_IN_CLOUD`), which plays an
   OSINT analyst and guesses where the photo was taken. No image, no position in the photo, no EXIF, no location.
3. **Your device checks the stranger.** Tell compares the guess with the photo's own GPS, on the device, and shows one
   number: *"The stranger's best guess landed 468 m from where this photo was taken."* The cloud never learns how right it was.
4. **Fix it.** Tap the clues to hide them (a flat grey fill, not a blur). Tell reads the photo again, runs the stranger
   again, and shows the real difference. Save a clean copy with all location data stripped.
5. **Proof, not promises.** The "See what was sent" page shows:
   - **0 network requests** while your photo was being read;
   - the exact lines of text sent to the cloud;
   - where each step ran (`on_device` / `in_cloud`, straight from the SDK).

If your browser has no on-device model, Tell doesn't quietly fall back to the cloud. It stops and says:
*"We won't upload your photo."*

## How we built it

- **Web app:** Vite + React + TypeScript, Firebase JS SDK 13.4.0.
- **On device:** Gemini Nano in Chrome through **Firebase AI Logic** with `InferenceMode.ONLY_ON_DEVICE`. Clue
  extraction is constrained to a JSON Schema (`onDeviceParams.promptOptions.responseConstraint`). Four close-up
  tiles are cut from the full-resolution original, so small signs stay readable.
- **In the cloud:** `gemini-4-hydrogen` through **Firebase AI Logic** (Gemini Developer API) with
  `ONLY_IN_CLOUD`, thinking level LOW (71 s → 9.8 s on ambiguous clues with the same answer), JSON schema output, and
  optional **Grounding with Google Maps**.
- **App Check** with reCAPTCHA Enterprise and limited-use tokens on every AI request.
- **Remote Config** for the model, grounding, thinking level and thresholds, so we can change the stranger without
  shipping an update.
- **Anonymous Auth + Firestore Lite** for one anonymous count per finished check: the measured level, clue counts and timings.
  Strict create-only rules accept nothing else.
- **Firebase Hosting** with security headers (no referrer; no geolocation, camera or microphone permissions).
- **iOS [update]:** SwiftUI, with **Apple Foundation Models** reading the photo on the device and Firebase AI Logic
  playing the stranger, under the same rules. It is a Share Extension flow: Photos → Share → Tell.
- **An evaluation harness** before any UI: 29 public Wikimedia Commons photos from 23 countries with known camera
  positions. A dedicated Chrome with Nano is driven over the DevTools protocol, and each run saves after every step and resumes.

## Challenges we ran into

- **The `PREFER_ON_DEVICE` trap.** The "prefer" mode falls back to the cloud when the local model is missing. For us
  that would mean silently uploading the photo exactly when the user can't tell. We use `ONLY_ON_DEVICE` for
  everything with pixels, discard any result whose `inferenceSource` isn't `on_device`, and count requests independently.
- **Our own request counter caught the SDK.** The first build reported one "network request" per photo. It was the
  SDK turning the image into a bitmap with `fetch("data:image/jpeg;base64,…")`. We proved it's local by forcing the
  browser offline (the `data:` fetch still worked, https failed), and now the Proof page shows it as "in-browser only".
- **The stranger lies about how sure it is.** Without grounding, it claimed "street level" for photos that were
  hundreds or thousands of kilometres off. One claim was **2,132 km** off, and **all 6** "street"/"door" claims were wrong. So we
  made a rule: **the device verifies the cloud.** Every level and distance on screen is measured on the device, and the
  model's own claim appears only on the Proof page, labelled "The stranger thought…".
- **Blur isn't hiding.** A blurred blue rectangle still says "blue street sign" to a model. Tell hides with flat grey boxes.
- **Undocumented setup.** Chrome 158 also needed "On-device AI" switched on in `chrome://settings/system`, which the
  docs don't mention. Automating Chrome with Playwright's default flags blocked the model download, so we attach over CDP instead.
- **Free-tier reality.** At 5 requests per minute per model, with daily caps, the app needed a model fallback chain and a calm
  "daily limit" state that still lets you hide what the device found.
- **When there's nothing left, small models invent.** After hiding everything, Nano once "found" the two example clues
  from our own instructions. We filter those out now.
- **Maps attribution vs anti-doxxing.** Maps-grounded answers must show their sources, and those sources are places
  near the guess. For someone else's photo that would turn Tell into a locator. So Maps grounding is used only for photos
  with GPS, which are likely your own, and this is hard-coded.

## Accomplishments that we're proud of

- **0 network requests in all 44 on-device reading runs** (110 of 110 Nano calls reported `on_device`).
- **77% of key text** (street names and numbers) read correctly on the device, **2.9 s** for the whole photo and **8.9 s**
  for the close-ups (medians), against targets set before we ran the eval.
- **A privacy design you can check yourself.** The Proof page shows the exact request body, and nothing in it is a promise.
- **Anti-doxxing by design:** Tell can't be used to locate other people's photos.
  - No GPS means no distance, no place and no reasoning shown.
  - The guessed coordinates are never displayed.
  - Dev-only test aids that could probe the hidden guess never ship.
- **Honest evaluation.** We published the attacker's failures and our own false clues next to the wins.

## What we learned

- Hybrid AI isn't only about cost or speed. **Privacy decides where each call is allowed to run**, and the mode flag is a
  security boundary: use `ONLY_*`, and verify `inferenceSource`.
- A cloud model's self-reported confidence isn't a measurement. When the device holds the ground truth, let the device judge.
- Splitting "seeing" from "knowing" works. A small on-device model is good at reading text in pixels, and a large cloud
  model is good at knowing where "Coyocán + Presidente Carranza" is.
- Measure first. The eval harness found the overconfidence, the false clues from close-ups and the quota limits before
  we designed a single screen.

## What's next for Tell

- **Maps grounding by default** for photos with GPS **[update with the Nov 27 numbers]**.
- **iOS everywhere:** Share → Tell from Photos, on the device with Apple Foundation Models **[update]**.
- **More than text:** faces of children, famous views, reflections in windows, visible screens.
- **Check before posting, everywhere:** a share-sheet step on mobile, and an optional browser extension that checks a
  photo before you upload it to a social site.
- **For families and schools:** a simple "first day of school" guide that runs the check on device.

## Built with

`firebase` · `firebase-ai-logic` · `gemini-nano` · `gemini-api` · `gemini-4-hydrogen` · `grounding-with-google-maps` ·
`firebase-app-check` · `recaptcha-enterprise` · `firebase-remote-config` · `firebase-authentication` · `cloud-firestore` ·
`firebase-hosting` · `chrome-built-in-ai` · `apple-foundation-models` **[update: only if the iOS app ships]** · `swiftui` **[update]** ·
`react` · `typescript` · `vite` · `vitest` · `playwright` · `exifr` · `wikimedia-commons`

## Links

- Code: https://github.com/Jasekeee/tell (**make it public before submitting**)
- Live demo: **[update after the Hosting deploy]**
- Video: **[update]**
