# Tell

Entry for Google's #BuildHybridAI 2026 hackathon (Firebase AI Logic hybrid inference).
Deadline: **Nov 30, 2026, 2:00 PM PT**. The owner is not a developer: explain decisions in plain
language and ask before anything irreversible (billing, deletions, pushes, publishing).

## Product
Before you post a photo, Tell shows how close a stranger could get to where it was taken, and helps
you fix it. The photo never leaves the device.

## Core loop
1. User picks a photo. An **on-device** model extracts location clues from pixels as structured JSON:
   house number, street sign, school crest, shop sign, landmark, plate, architecture, vegetation,
   window view. Each clue has a grid region. The photo is never uploaded.
2. Only the clue **text** goes to the **cloud** (Gemini via Firebase AI Logic, optionally grounded).
   The cloud plays the "attacker" and returns a precision level (country/city/district/street/door),
   a radius, and reasoning per clue. It never receives the photo or the user's coordinates.
3. The device compares the guess with the real EXIF GPS locally (haversine). The cloud never learns
   how right it was.
4. Fix: blur the riskiest regions, re-extract, re-attack, and show the precision drop.

## Non-negotiable rules
- All AI inference goes through **Firebase AI Logic only**. No other model APIs.
- Clue extraction uses **`InferenceMode.ONLY_ON_DEVICE`**. Never use `PREFER_ON_DEVICE` for anything
  that touches pixels, because it silently falls back to the cloud. If no local model is available,
  refuse honestly: "We won't upload your photo."
- Defence in depth: discard any extraction result whose `inferenceSource !== "on_device"`.
- The stranger test (clue TEXT only) is the one hybrid call: cloud chain `ONLY_IN_CLOUD`, last attempt
  `PREFER_IN_CLOUD` so the SDK falls back to Nano when the cloud can't answer (offline, limit, App Check).
  The UI labels an on-device stranger from `inferenceSource` and never says "Safe to post" on it.
  A source-scan test enforces: no `PREFER_ON_DEVICE` anywhere, `PREFER_IN_CLOUD` only in `src/attack.ts`.
- Anti-doxxing: never display the attacker's guessed coordinates. Show meters/map/place names/reasoning
  ONLY when the photo has EXIF GPS (likely the user's own photo). Otherwise show only the precision
  ladder.
- The "Manual ground truth (lat, lng)" field is a DEV-ONLY test aid and must never ship. If anyone can
  type coordinates and see the distance, they can probe for the attacker's hidden guess.
- The attacker prompt contains clue type + text only: no image, no region, no EXIF, no
  `toolConfig.retrievalConfig.latLng`.
- **The device verifies the cloud.** Every level/distance shown comes from the device's own check (EXIF GPS vs
  guess, haversine). Never display the attacker's self-reported precision as the result. It may appear only on the
  proof page as "The stranger thought…". Without GPS: show the on-device clues and "can't measure".
- No placeholder or illustrative numbers in anything that could reach the video. Dev fixture modes show loud
  banners and are stripped from production builds.
- No secrets in git. Firebase config, the reCAPTCHA key and the App Check debug token live in
  `.env.local` (gitignored). `results/` and `photos/` are gitignored because they hold private test data.
- English UI.

## Architecture (spike, Vite + React + TS, firebase@13.4.0)
- `src/firebase.ts`: app init from env, App Check (reCAPTCHA Enterprise; debug token in DEV only),
  `getAI(GoogleAIBackend, useLimitedUseAppCheckTokens: true)`
- `src/extract.ts`: on-device clue extraction (ONLY_ON_DEVICE, JSON Schema via
  `onDeviceParams.promptOptions.responseConstraint`), full image vs 2x2 tiles, latency, source guard
- `src/image.ts`: local decode → JPEG (Nano accepts only JPEG/PNG inline data), ≤1024px, 2x2 tiles
  cut from the original resolution
- `src/attack.ts`: cloud attacker (ONLY_IN_CLOUD; `hybrid` = PREFER_IN_CLOUD + on-device fallback), grounding switch, lenient JSON parse,
  `redactForDisplay`
- `src/config.ts`: `getAttackerConfig()` holds the model and grounding mode
  (`none | googleSearch | googleMaps`). It is the single place to move these to Remote Config later.
- `src/netwatch.ts`: records requests during extraction. Network requests (http/ws to another origin)
  must be 0. `data:`/`blob:` fetches are listed as "in-browser only": the Firebase SDK itself calls
  `fetch("data:image/jpeg;base64,…")` to turn the photo into an ImageBitmap for Chrome. On Nov 24 we
  confirmed a data: fetch still works with the browser forced offline, while https fails.
- `src/geo.ts`: haversine. `src/exif.ts`: exifr GPS. `src/results.ts`: results table export.
- Tests: `npm test` (vitest). Build: `npm run build`. Dev: `npm run dev` → http://localhost:5173

## Product app (Phase 2): `src/app/`
- `TellApp.tsx`: screens (welcome, reading, result, fix, after, proof, states). `engine.ts`: the pipeline (full
  pass → stranger test #1 while tiles run → re-test only if new strong clues), live attacker with the free-tier
  fallback chain, request classification for the proof page. `RingMap.tsx`: the signature ring.
  `regions.ts`/`clueview.ts`: clue cells on a 12x12 grid. `redact.ts`: flat-grey hide + EXIF-free save.
- Dev only: recorded attacker results by default (`?live=1` = real calls), `?device=mock` stand-in reader,
  `?state=limit|offline|nomodel|download`, `?theme=dark`. `/lab` = spike panel (dev only).
- Screenshots: `node <scratch>/flow.mjs` pattern (headless Chrome via playwright-core, `?device=mock`).
- App Check on the hosted site: limited-use tokens mean one reCAPTCHA assessment per AI call; the CDP-driven eval
  Chrome intermittently gets 403 (low score), and the SDK then locks App Check for that page. Record the video on
  `localhost:5173/?live=1` (debug token; looks identical to production, no dev pills).

## Automated evaluation (Phase 0)
- `npm run eval:chrome` starts a SEPARATE Chrome 158 with its own profile (`~/.tell-eval-chrome`), the
  Nano flags pre-set in its `Local State`, and CDP on :9333. The user's own Chrome is never touched.
  The first run downloads Gemini Nano into that profile (~1.5 h). Status:
  `LanguageModel.availability()` on the page.
- Don't let Playwright launch Chrome. Its default args (`--disable-component-update`, a
  `--disable-features` list) block the model download. Always attach with `connectOverCDP`.
- `chrome://on-device-internals` needs debug pages enabled first (button on `chrome://chrome-urls`).
- `npm run dev`, then `npm run eval` (resumable, `--only e01,e02`, `--force`), then `npm run report`.
  This writes `results/REPORT.md`.
- The eval dataset is `eval/dataset.json`: public Wikimedia Commons photos with camera coordinates and
  human-read `visibleText`. The photos themselves are gitignored; re-fetch them with
  `node scripts/fetch-eval-photos.mjs`.
- The cloud grader (`src/eval/main.ts`) sends PUBLIC eval photos to Gemini. It exists in the eval only
  and must never be imported by the product.

## Verified API facts (from docs + SDK .d.ts, Nov 23, 2026; re-verify before relying on them)
- `InferenceMode`: `PREFER_ON_DEVICE | ONLY_ON_DEVICE | PREFER_IN_CLOUD | ONLY_IN_CLOUD`.
  `result.response.inferenceSource` is `"on_device" | "in_cloud"`.
- `ONLY_ON_DEVICE` throws `API_NOT_ENABLED` / `UNSUPPORTED` when Nano is unavailable, and waits if it is
  downloading. `model.initializeDeviceModel(cb)` needs a user gesture.
- On-device limits: JPEG/PNG inline only, single-turn, ~9,216 tokens, no tools/grounding.
  Chrome desktop 139+ with `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` AND
  `chrome://settings/system` → "On-device AI" turned on. The docs omit the second; it was required on
  Chrome 158, Nov 24.
- Maps grounding: `tools: [{ googleMaps: {} }]`, response
  `groundingMetadata.groundingChunks[].maps.{uri,title,placeId}`. Display rules: sources right after
  the answer, viewable in one interaction, unmodified "Google Maps" attribution (`translate="no"`).
- Pricing: Gemini 3+ plain tokens are free on the free tier. **Search and Maps grounding are NOT
  available on the free tier.** The paid tier gets 5,000 free grounded requests/month, then $14/1,000.
- App Check for AI Logic was auto-enforced on Nov 2, 2026.
- Cloud model: `gemini-4-hydrogen` (stable, no billing required, supports Maps grounding).
- Free tier limit: **5 generateContent requests/minute per model** (observed 429, Nov 23) and **20 requests/day for gemini-4-hydrogen per project** (observed Nov 26; resets midnight PT). The chain then falls back to other models, then to on-device Nano.
- Attacker thinking: `thinkingConfig.thinkingLevel` (`MINIMAL|LOW|MEDIUM|HIGH`). Default model
  thinking took 71 s on ambiguous clues versus 9.8 s on LOW with the same answer, so LOW is the default.
  Clear clues (221B Baker St) gave door-level answers 8–13 m off in 6–9 s on hydrogen/3.8-flash/3.5-flash-lite.

## Project state
- Firebase project `tell-hybrid` (Spark). Web app "Tell Web" is registered. AI Logic uses the Gemini
  Developer API.
- Backend live (Nov 25): anonymous Auth, Firestore `(default)` in nam5 (create-only rules), Remote Config v1.
  Deploy with `npm run deploy:backend` (Firebase CLI is logged in). Hosting is deployed.
- GitHub: private repo `Jasekeee/tell`, push `main` after each milestone. Commits use the GitHub noreply email
  (repo-local git config). Make the repo PUBLIC on Nov 30 before submitting.
- Hosting live (Nov 26): https://tell-hybrid.web.app (`npm run deploy:hosting`, pre-approved by the owner for redeploys). index.html is no-cache.
- Plan: billing on Nov 27 (quota account, option A), 16-call Maps test, then Remote Config `attacker_grounding = googleMaps` if it helps.
- Maps decided (Nov 26): sources shown only for GPS photos (hard-coded in src/app/maps.ts); the owner accepted the terms.
