# Demo video: 3-minute script and shot list (draft)

> Draft, Nov 26. Recording is planned for Nov 29. Total: **2:57** (limit 3:00; the build refuses anything over 2:59).
> **Rule: every number on screen or in the voice-over comes from a real take.** Each such number is written below as
> **[from real take]**. Say and show only the number the app showed in that take, never a number from this draft.
> No EXAMPLE stamps, dev banners or test data may appear.
>
> The edit itself lives in **`video/edl.json`** (one entry per segment below, same ids). The script, the captions and the
> timings here match that file. If you change one, change the other.

## How the video gets built

1. **Draft now, footage later.** `node video/assemble.mjs` builds the whole video from `video/edl.json`. Every shot
   that hasn't been filmed yet shows a loud placeholder card: what to film, how many seconds, and where to put the file.
   While anything is missing, every frame carries a small **DRAFT** stamp (top left).
2. **Drop in footage.** Put each recording in `videos/inbox/` with the name the placeholder shows, for example
   `videos/inbox/shot06-iphone-airplane.mov` (.mov, .mp4, .m4v or .webm). Run `node video/assemble.mjs` again and it is
   used automatically. Each slot keeps its length: longer footage is trimmed (set `"in"` in `edl.json` to start later),
   shorter footage holds its last frame. Footage is always fitted inside the frame, never cropped, so a "Google Maps"
   sources line in a recording can't be cut off.
3. **Fill the numbers.** In `video/edl.json` → `"vars"`, type each number exactly as the app showed it in the take you
   used (`hook_distance`, `proof_requests`, `after_distance`). Until then they show as **[from real take]**.
   `record-web.mjs` saves what the screen said next to each take (`videos/inbox/<shot>.take.json`).
4. **Voice.** Record it separately. Either one file for the whole video, `videos/inbox/voiceover.m4a`, or one file
   per segment, `videos/inbox/vo/s01.m4a`, `vo/s02b.m4a`… (placed at that segment's start). Without voice the video
   has a silent track.
5. **Final check.** `node video/assemble.mjs --final` refuses to build while any shot or number is missing.

| Command | What it does |
|---|---|
| `node video/assemble.mjs` | Builds `videos/draft-v0.mp4` (captions burned in), `-silent.mp4` (no audio), `-clean.mp4` (no burned captions, captions as a switchable track) and `draft-v0.srt` |
| `node video/assemble.mjs --frames` | Also saves one still per segment in `videos/frames/` for checking by eye |
| `node video/assemble.mjs --cards-only` | Only redraws the cards (fast design check), in `videos/build/png/` |
| `node video/record-web.mjs --list` | Lists the scripted web shots |
| `node video/record-web.mjs --url <site> --shot shot01-web-hook --photo <photo>` | Records one web shot (see below) |
| `node video/record-web.mjs --url <site> --shot take --photo <photo>` | One continuous take through the whole web flow, with time markers, so several segments can be cut from the same take (same numbers everywhere) |
| `video/record-sim.sh shot07-iphone-online` | Records the iOS Simulator (Ctrl+C to stop) with a clean 9:41 status bar |

**How web recording works.** `record-web.mjs` attaches to the Chrome that has Gemini Nano (started with
`npm run eval:chrome`, port 9333). It never starts its own Chrome. It opens a **new tab**, records only that tab's page
(no address bar, no DevTools, no other tabs, no desktop), closes the tab when done, and leaves everything else alone.
The page is shown at 110% zoom in a 1920×1080 frame. It refuses to record if a dev banner is on screen. A small grey
dot shows where the mouse is, because the recording doesn't include the system cursor.
All video files stay in `videos/`, which git ignores.

## Before recording (checklist)

- **Which photo:** use **your own photo with GPS, taken at a public place** (a street corner with a sign, a shop front, a
  school gate *from the street*), **not your home**. Everyone who watches the video sees the photo, so a home photo would
  dox you, which is the exact thing Tell is about. Good: a photo by a street sign, plus a house number on a public
  building. Check the faces: no children's faces unless they're yours and you're fine showing them.
- **Which build:** the deployed site (production build: no dev switches, real cloud calls). Fallback: `npm run dev`,
  then `http://localhost:5173/?live=1`. The `?live=1` flag is needed in dev, otherwise recorded results are replayed
  (and `record-web.mjs` will refuse, because the dev banner shows).
- **Which browser:** Chrome with Gemini Nano. The eval Chrome works (`npm run eval:chrome`). Keep DevTools closed: in
  dev the console prints the App Check debug token. (The scripted recording only captures the page, but a screen
  recording of the whole Mac would capture DevTools.)
- **Billing:** on, so the quota isn't hit mid-take. If Maps is switched on, the result shows the
  "Google Maps" sources. Leave them in the shot (required).
- **iPhone [if the iOS app is ready]:** Focus mode on (no notifications), 100% battery icon, Airplane mode off at the
  start, screen recording from Control Center. AirDrop the recordings to the Mac and rename them as the placeholders say.
- **Voice:** record it separately, with a quiet room and the phone mic close. Read the lines below at an easy pace:
  the captions are timed to them.
- Do one full dry run. Then record each shot 2–3 times.

## Script (2:57)

Times are positions in the finished video. "Captions" are the burned-in subtitles; they are the voice lines.

### 0:00–0:19 · The hook (the wow moment)
**s01 · 0:00–0:14 · web · `shot01-web-hook`.** Tell's welcome screen. Choose your photo. Numbered tags pop onto the
street sign and the house number, and the magenta ring shrinks down to the level the device measured.

**Voice:** "This is a photo I almost posted. My laptop just read it, offline, and a stranger with nothing but the
words in it got within **[from real take]** of where I was standing."

**s01b · 0:14–0:19 · card.** "A stranger got within **[from real take]** of where I was standing. Measured on this
device." Pill: *Photo: never uploaded.*

**Voice:** "The photo never left this device."

### 0:19–0:41 · Why this is hard, and the idea
**s02 · 0:19–0:25 · web · `shot02-web-ring`.** The welcome ring shrinking from Country to Door.

**Voice:** "You don't need GPS to find someone. A house number, a school crest, a street sign is enough."

**s02b · 0:25–0:41 · card.** Two panels. *On this device: Seeing* (`InferenceMode.ONLY_ON_DEVICE`). *In the cloud:
Knowing the world* (`[street_sign] …`, `[house_number] …`). Between them: *words only · no photo, no GPS*.

**Voice:** "But a privacy checker that uploads your photo has already failed. So Tell splits the work. **Seeing**
happens on the device: Gemini Nano, through Firebase AI Logic, in on-device-only mode. **Knowing the world** happens in
the cloud, but the cloud only ever gets the words."

### 0:41–1:27 · The web demo, step by step
**s03 · 0:41–0:55 · web · `shot03-web-reading`.** The reading screen. Steps light up: *Reading the whole photo, on this
device*, then *Looking closer at 4 parts*. Clue chips appear live.

**Voice:** "It reads the whole photo, then looks closer at four parts, all on the device. The moment it has clues, a
stranger, Gemini in the cloud, gets only this text and tries to find the place."

**s04 · 0:55–1:11 · web · `shot04-web-result`.** The result: the clue list on the left, the verdict and ring on the
right. The mouse moves over each clue.

**Voice:** "And here's the important part: **my device checks the stranger**. It compares the guess with the photo's
real location, locally. Whatever the stranger claims, Tell doesn't take its word. It measures."

*(Changed from the first draft: "The stranger said it was sure" was a claim about a take we haven't recorded.)*

**s05 · 1:11–1:27 · web · `shot05-web-proof`.** Click **See what was sent**. Hold on the huge number, then scroll to
"Sent to the cloud" (the text lines) and "Every step, and where it ran" (`on_device` / `in_cloud`).

**Voice:** "Don't trust me, check. **[from real take]** network requests while my photo was read. These are the exact
lines that went to the cloud. Every step is labelled by the SDK itself: on device, or in the cloud."

*(Say the number the Proof page shows in the take. It is expected to be zero; say it only if the screen says so.)*

### 1:27–1:55 · The airplane-mode moment
**s06 · 1:27–1:47 · iPhone · `shot06-iphone-airplane`.** Swipe down and turn on **Airplane mode** so the icon shows. In
Photos, pick a photo, then Share → Tell. Clues appear. The stranger step shows the calm **"You're offline"** state.
This must be a real iPhone recording: the Simulator can't show Airplane mode.

**Fallback if the iOS app isn't in the video** (set `"ios": false` in `video/edl.json`; this swaps in `s06w`/`s07w`
and drops the Apple lines): record the **whole Mac screen** (Cmd+Shift+5) as `shot06-web-offline`, turn Wi-Fi off from
the menu bar so it's visible, pick the photo. Clues still appear, and the stranger step says you're offline. The voice
then starts "No internet." instead of "Airplane mode."

**Voice:** "Airplane mode. It still reads everything, because the reading never needed the internet. Only the stranger
test needs a connection, and it would get words, not pixels."

**s07 · 1:47–1:55 · iPhone · `shot07-iphone-online`** (fallback `shot07-web-online`). Airplane mode off. The stranger
test runs. No voice.

### 1:55–2:23 · Fix it
**s08 · 1:55–2:23 · web · `shot08-web-fix`.** Click **Hide [from real take] clues**. Grey boxes cover the sign and the
number. Click **Hide … parts and check again**: it reads again, the stranger tries again, and the dashed ring shows
where the guess was before. Then **Save cleaned photo**, only if the take really says *Safe to post*
(`record-web.mjs --save` clicks it).

**Voice:** "Hide what gives it away. Not a blur: a blurred blue sign still says 'blue street sign'. Tell reads it
again, the stranger tries again… and now its best guess lands **[from real take]** away." *(pause)* "Save it: the grey
stays, and all the location data goes."

### 2:23–2:41 · Under the hood (one fast screen)
**s09 · 2:23–2:41 · card.** *The `PREFER_ON_DEVICE` trap*: a three-row table. `PREFER_ON_DEVICE` (highlighted): falls
back to the cloud, photo included, when the local model is missing; not used anywhere in Tell. `ONLY_ON_DEVICE`: every
call that touches pixels; no local model, Tell refuses ("We won't upload your photo."). `ONLY_IN_CLOUD`: the stranger
test, clue text only. Footer: any reading whose `inferenceSource` isn't `on_device` is thrown away.

**Voice:** "One trap we designed around: the 'prefer on-device' mode silently uses the cloud when the local model is
missing. For a privacy tool, that's a leak. Tell uses on-device-only, discards any answer that didn't come from the
device, and refuses rather than uploading. Same rules on iPhone, with Apple's on-device model." (Drop the last
sentence if the iOS app isn't in the video.)

### 2:41–2:57 · Close
**s10 · 2:41–2:47 · web · `shot10-web-welcome`.** The welcome screen, still.

**Voice:** "Tell. See how close a stranger could get, before you post."

**s10b · 2:47–2:57 · card.** The logo, *Tell*, the tagline, and *Firebase AI Logic · Gemini Nano · Apple Foundation
Models · #BuildHybridAI* (Apple Foundation Models is dropped automatically when `"ios": false`). Fades out.

## Shot list (for recording order)

| Seg | Time | Device | File in `videos/inbox/` | Action | Must be visible | Length |
|---|---|---|---|---|---|---|
| s01 | 0:00 | Web | `shot01-web-hook` | Pick your public-place photo | Tags popping, ring, big number | 14 s |
| s01b | 0:14 | Card | — | — | The number [from real take] | 5 s |
| s02 | 0:19 | Web | `shot02-web-ring` | Let the welcome animation play | Country → Door | 6 s |
| s02b | 0:25 | Card | — | — | Device / cloud split | 16 s |
| s03 | 0:41 | Web | `shot03-web-reading` | Pick the photo again | Live chips, "on this device" | 14 s |
| s04 | 0:55 | Web | `shot04-web-result` | Hover over the clues | Verdict, "measured on this device", Maps sources if on | 16 s |
| s05 | 1:11 | Web | `shot05-web-proof` | Scroll slowly | The request count [from real take], sent lines, on_device / in_cloud table | 16 s |
| s06 | 1:27 | iPhone (or Mac) | `shot06-iphone-airplane` (`shot06-web-offline`) | Airplane mode ON first | The airplane icon, clues appearing, the offline state | 20 s |
| s07 | 1:47 | iPhone (or Mac) | `shot07-iphone-online` (`shot07-web-online`) | Airplane mode OFF | Stranger test runs | 8 s |
| s08 | 1:55 | Web | `shot08-web-fix` | Hide, check again, save | Grey boxes, dashed "before" ring, new distance [from real take] | 28 s |
| s09 | 2:23 | Card | — | — | PREFER_ON_DEVICE row | 18 s |
| s10 | 2:41 | Web | `shot10-web-welcome` | — | Headline | 6 s |
| s10b | 2:47 | Card | — | — | Logo, tagline | 10 s |
| | | | | | **Total** | **2:57** |

Shots s01, s03, s04, s05 and s08 can all come from one `--shot take` recording (set the same `"file"` and different
`"in"` start times in `edl.json`, using the markers in its `.take.json`). Then every number in the video comes from the
same take.

## Don'ts

- Never show a photo of your home or your street, or a child's school gate with the name readable *after* the demo.
  The video itself is a post.
- Never show DevTools, `.env.local`, the Firebase console with keys, or the App Check debug token.
- Never say a number that isn't on screen in that take.
- Don't cut out the "Google Maps" sources line if it's on screen: Google's rules require it next to grounded answers.
  (The build never crops footage. Don't trim a segment's `"in"`/length so that the sources are skipped either.)
- Never submit a video with the DRAFT stamp or a placeholder card in it: build the final one with `--final`.
