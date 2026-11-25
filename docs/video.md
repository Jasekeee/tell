# Demo video: 3-minute script and shot list (draft)

> Draft, Nov 26. Recording is planned for Nov 29.
> **Rule: every number on screen or in the voice-over comes from a real take.** Where this script says
> `[N m]`, say the number the app showed in that take, and never a number from this draft. No EXAMPLE stamps, dev banners or test data may appear.

## Before recording (checklist)

- **Which photo:** use **your own photo with GPS, taken at a public place** (a street corner with a sign, a shop front, a
  school gate *from the street*), **not your home**. Everyone who watches the video sees the photo, so a home photo would
  dox you, which is the exact thing Tell is about. Good: a photo by a street sign, plus a house number on a public
  building. Check the faces: no children's faces unless they're yours and you're fine showing them.
- **Which build:** the deployed site (production build: no dev switches, real cloud calls). Hosting isn't
  deployed yet, so ask Claude first. Fallback: `npm run dev`, then `http://localhost:5173/?live=1`. The `?live=1` flag is
  needed in dev, otherwise recorded results are replayed.
- **Which browser:** Chrome with Gemini Nano. The eval Chrome works (`npm run eval:chrome`). Hide the bookmarks
  bar, use a clean profile, set zoom to 110%, and keep DevTools closed: the console prints the App Check debug token in dev.
- **Billing:** on (Nov 27), so the quota isn't hit mid-take. If Maps is switched on, the result shows the
  "Google Maps" sources. Leave them in the shot (required).
- **iPhone [if the iOS app is ready]:** Focus mode on (no notifications), 100% battery icon, Airplane mode off at the
  start, screen recording from Control Center.
- **Screen:** 1920×1080, 60 fps if possible. Record the voice separately, with a quiet room and the phone mic close.
- Do one full dry run. Then record each shot 2–3 times.

## Script (≈ 3:00)

### 0:00–0:20 · The hook (the wow moment)
**Shot 1 (web, full screen).** Tell's welcome screen. Click your photo. In under 3 seconds, numbered tags pop onto
the street sign and the house number, and the magenta ring shrinks from Country down to the real level.

**Voice:** "This is a photo I almost posted. My laptop just read it, offline, and a stranger with nothing but the
words in it got within **[N m]** of where I was standing. The photo never left this device."

**On screen:** the big number, then the text *"Photo: never uploaded."*

### 0:20–0:45 · Why this is hard, and the idea
**Shot 2 (simple animation or the welcome ring).** The ring shrinking from Country to Door.

**Voice:** "You don't need GPS to find someone. A house number, a school crest, a street sign is enough. But a privacy
checker that uploads your photo has already failed. So Tell splits the work. **Seeing** happens on the device: Gemini
Nano, through Firebase AI Logic, in on-device-only mode. **Knowing the world** happens in the cloud, but the cloud only
ever gets the words."

**On screen:** two labels. Device: *the photo*. Cloud: *"[street_sign] … [house_number] …" (text only)*.

### 0:45–1:25 · The web demo, step by step
**Shot 3 (web).** The reading screen. Steps light up: *Reading the whole photo, on this device*, then *Looking closer
at 4 parts*. Clue chips appear live.

**Voice:** "It reads the whole photo, then looks closer at four parts, all on the device. The moment it has clues, a
stranger, Gemini in the cloud, gets only this text and tries to find the place."

**Shot 4 (web).** The result: the clue list on the left, the verdict and ring on the right.

**Voice:** "And here's the important part: **my device checks the stranger**. It compares the guess with the photo's
real location, locally. The stranger said it was sure. Tell doesn't care what it says. It measures."

**Shot 5 (web, Proof page).** Click **See what was sent**. Hold on the huge **0**, then scroll to "Sent to the cloud"
(the text lines) and "Every step, and where it ran" (`on_device` / `in_cloud`).

**Voice:** "Don't trust me, check. Zero network requests while my photo was read. These are the exact lines that went
to the cloud. Every step is labelled by the SDK itself: on device, or in the cloud."

### 1:25–1:55 · The airplane-mode moment
**Shot 6 (iPhone, if ready).** Swipe down and turn on **Airplane mode** so the icon shows. In Photos, pick a photo, then
Share → Tell. Clues appear. The stranger step shows the calm **"You're offline"** state.

**Fallback (web):** turn Wi-Fi off from the macOS menu bar so it's visible. Pick the photo. Clues still appear, and the
stranger step says you're offline.

**Voice:** "Airplane mode. It still reads everything, because the reading never needed the internet. Only the stranger
test needs a connection, and it would get words, not pixels."

**Shot 7.** Airplane mode off. The stranger test runs.

### 1:55–2:25 · Fix it
**Shot 8 (web).** Click **Hide [N] clues**. Grey boxes cover the sign and the number. Click to check again: it reads
again, the stranger tries again, and the dashed ring shows where the guess was before.

**Voice:** "Hide what gives it away. Not a blur: a blurred blue sign still says 'blue street sign'. Tell reads it
again, the stranger tries again… and now its best guess lands **[N km]** away."

**On screen:** *"Safe to post"* **(only if the take really says it)**. Click **Save cleaned photo**: the grey parts stay,
and all location data is removed.

### 2:25–2:45 · Under the hood (one fast screen)
**Shot 9 (a slide, or the README table).** The inference-mode table, with one line highlighted:
*"PREFER_ON_DEVICE: falls back to the cloud when the local model is missing. Not here."*

**Voice:** "One trap we designed around: the 'prefer on-device' mode silently uses the cloud when the local model is
missing. For a privacy tool that's a leak. Tell uses on-device-only, discards any answer that didn't come from the
device, and refuses rather than uploading. Same rules on iPhone, with Apple's on-device model."

### 2:45–3:00 · Close
**Shot 10.** The welcome screen, then the logo and the tagline.

**Voice:** "Tell. See how close a stranger could get, before you post."

**On screen:** *Firebase AI Logic · Gemini Nano · Apple Foundation Models · #BuildHybridAI* (drop Apple
Foundation Models if the iOS app isn't in the video).

## Shot list (for recording order)

| # | Device | Screen | Action | Must be visible | Length |
|---|---|---|---|---|---|
| 1 | Web | Welcome → result | Pick your public-place photo | Tags popping, ring, big number | 20 s |
| 2 | Web | Welcome ring | Let the animation play | Country → Door | 10 s |
| 3 | Web | Reading | Pick the photo again | Live chips, "on this device" | 15 s |
| 4 | Web | Result | Hover over the clues | Verdict, "measured on this device", Maps sources if on | 15 s |
| 5 | Web | Proof | Scroll slowly | **0** requests, sent lines, on_device / in_cloud table | 20 s |
| 6 | iPhone (or web) | Photos → Share → Tell | Airplane mode ON first | The airplane icon, clues appearing, the offline state | 20 s |
| 7 | iPhone (or web) | Tell | Airplane mode OFF | Stranger test runs | 8 s |
| 8 | Web | Hide → after | Hide, check again, save | Grey boxes, dashed "before" ring, new distance | 30 s |
| 9 | Slide | README table | — | PREFER_ON_DEVICE line | 15 s |
| 10 | Web | Welcome | — | Tagline | 10 s |

## Don'ts

- Never show a photo of your home or your street, or a child's school gate with the name readable *after* the demo.
  The video itself is a post.
- Never show DevTools, `.env.local`, the Firebase console with keys, or the App Check debug token.
- Never say a number that isn't on screen in that take.
- Don't cut out the "Google Maps" sources line if it's on screen: Google's rules require it next to grounded answers.
