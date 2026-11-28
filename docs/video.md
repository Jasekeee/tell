# Demo video: 3-minute script and shot list

> **draft-v7, Nov 28.** One fresh web take (numbered Proof lines) reaching "Safe to post", plus the offline shot from the same
> session. Includes the 8 s real-iPhone placeholder card. Total **2:26.8** (limit 2:55). **The voice is a placeholder** (macOS TTS).
> **Rule: every number on screen or in the voice-over comes from a real take.** Numbers live in `video/edl.json` →
> `"vars"`, each with a note saying which take and which screen it was read from. An empty var shows as
> **[from real take]** and puts a DRAFT stamp on every frame.
>
> The edit itself lives in **`video/edl.json`** (one entry per segment below, same ids). The script, the captions and the
> timings here match that file. If you change one, change the other.

## The takes

| Take | Where | What it gave | Numbers on screen (from its `.take.json`) |
|---|---|---|---|
| `take7` | `localhost:5173/?live=1`, zoom 1.5 (Nov 28) | Result, Proof (numbered sent lines), hide, check again, **Safe to post**, save | Cloud stranger **293 m** (District; gemini-4-hydrogen). Proof **0** requests; **7 lines** sent. After hiding: **No guess**, **Safe to post** on the first check. About 3 calls. |
| `take07-offline` | `tell-hybrid.web.app`, zoom 1.5, this tab offline (Nov 28, same session) | On-device stranger result | **166 km**, Stranger test `on_device` Gemini Nano, nothing sent. No cloud call. |
| `take6` (draft-v6, superseded) | `localhost:5173/?live=1`, zoom 1.5 (Nov 28) | Reading, result (ring held), Proof, hide, check again, **Safe to post**, Save cleaned photo, Saved | Cloud stranger **337 m** (District; gemini-4-hydrogen). Proof **0** requests; **3 lines** sent. After hiding: **No guess**, **Safe to post** on the first check. 2 checks. |
| `sim04-ondevice` | iPhone 17 Simulator, rebuilt app (label fix), `-cloudOff YES` (Nov 28) | Proof 'Every step' card | Reading rows `on_device`, "Apple Foundation Models (on device)". No cloud call. |
| `take3` (draft-v5, superseded) | `localhost:5173/?live=1`, zoom 1.5, new clue boxes (Nov 27) | Reading, result (ring held after it settles), Proof, hide, check again, After | Cloud stranger **352 m** (District; answered by gemini-3.5-flash-lite, the app's free-tier fallback). Proof **0** requests; **6 lines** sent. After hiding: **No guess**, but **2 clues** still readable ("Clues still readable", **not** "Safe to post"). |
| `take04-offline` | `tell-hybrid.web.app`, zoom 1.5, assets pre-cached then this tab offline (Nov 27) | On-device stranger result | **69 km** (Region), Stranger test `on_device` Gemini Nano, nothing sent. No cloud call. |
| `take2` (draft-v4, superseded: old clue boxes) | `http://localhost:5173/?live=1`, CSS zoom 1.5, no cursor dot (Nov 27) | Welcome, reading, result, Proof page, hide → check again → **Safe to post** on the first check → Save cleaned photo | Cloud stranger **157 m**. Proof **0** requests while reading; **6 lines** sent. After hiding: **No guess**, "Safe to post". 2 checks (≈3–4 calls). |
| `sim03-online` | iPhone 17 Simulator, `-devSample e02` only, real cloud (Nov 27) | Online result measured on the phone; Proof with `in_cloud` stranger | Cloud stranger **347 m** (District), measured on the phone; 5 lines sent. ≈2 calls. |
| `take01-dev` (no longer used) | `http://localhost:5173/?live=1` (dev server, real cloud calls, App Check debug token) | Welcome, reading, result, clues, Proof page, hide + check again, After screen | Cloud stranger **318 m** (District). Proof: **0** network requests while reading; **3 lines** of text sent. After hiding: **No guess**, but **1 clue** can still be read, so the app said "Clues still readable", **not** "Safe to post". |
| `sim01-picker`, `sim02-ondevice` | iPhone 17 Simulator, iOS 27.2, `-cloudOff YES` (+ `-devSample e02`) | Photo picker; Apple on-device reading; on-device stranger; Proof `on_device` rows; Hide boxes | On-device stranger 8860 km (on screen only). Proof: nothing sent in the last check, 5 lines stayed on the device. |
| `take02-hosted-offline` | `https://tell-hybrid.web.app/`, this tab offline (CDP) | Offline reading, the on-device stranger, Proof step table | On-device stranger **84 km** (Region). Proof table: Stranger test · `on_device` · Gemini Nano (in Chrome). "nothing was sent". |

Both takes use the app's own **"Try a sample photo"**: the public Zlín street photo from Wikimedia Commons (CC BY 4.0;
its credit is on screen in every shot). So the voice says "a real street photo from Zlín", not "a photo I almost
posted". If the owner re-films with their own public-place photo, change those two lines back.

Why two places: the dev server sends the sample photo with `Cache-Control: no-cache`, so offline the browser can't
load it and nothing happens (the offline half of `take01-dev` timed out on the welcome screen and is not used). The
hosted site caches it, and offline needs no App Check, so the offline take was recorded there. The online takes stay on
dev, because the hosted site can refuse this CDP-driven Chrome in App Check (then the stranger silently falls back to the
device).

Cloud use for both takes: 3 stranger checks started by the script (first result, check again, the hosted warm-up), at least 30 s apart. The app may make more than one call per check (its model fallback chain); the check-again one took over a minute.

## iOS Simulator block

**iOS Simulator block (i1a–i5).** Recorded on the iPhone 17 Simulator (iOS 27.2) with `video/record-sim-take.sh`: a
throwaway UI-test driver in `video/sim-driver/` taps the installed app by bundle id (nothing in `ios/` changed). Launch
switches: only `-cloudOff YES` and `-devSample e02`, which show no DEV pill or banner (checked frame by frame); no cloud
request was made. Every iOS frame carries a small **"iOS Simulator"** tag, because footage that claims to be an iPhone
must be real. The owner's real-iPhone Airplane-mode shot (`s06i`) is an optional slot: it joins the video
automatically once `videos/inbox/shot06-iphone-airplane.mov` exists. The on-device stranger on iOS landed 8860 km off
(shown on screen in i3; not said in the voice, because there's no .take.json for Simulator takes).
The picker take's scripted tap landed while the picker was still loading, so no photo was picked: i1a/i1b use only
the welcome → picker part, and i2 onwards come from the on-device take.

## How the video gets built

1. `node video/assemble.mjs` builds the whole video from `video/edl.json`. A segment whose footage file is missing shows
   a loud placeholder card (what to film, how long, where to put the file). While anything is missing, every frame
   carries a small **DRAFT** stamp (top left).
2. **Footage** goes in `videos/inbox/` under the segment's `"file"` name (.mov, .mp4, .m4v or .webm). Several segments
   can cut from one take with different `"in"` start times. Each segment keeps its length: longer footage is trimmed,
   shorter footage holds its last frame. Footage is fitted inside the frame, never cropped, so a "Google Maps" sources
   line can't be cut off.
3. **Numbers:** `video/edl.json` → `"vars"`, copied from the take's `.take.json` (`snaps[]` = what the screen said at each
   key moment).
4. **Voice:** one file for the whole video, `videos/inbox/voiceover.m4a`, or one per segment,
   `videos/inbox/vo/s01a.m4a`, `vo/s02b.m4a`… (placed at that segment's start). Without voice there's a silent track.
5. **Badges:** a segment can carry a burned-in label (`"badge"`), used for "Offline · no network in this browser tab".
6. **Zoom:** a web segment can carry `"crop"` (`{x, y, w, h}` or pan `keys: [{t, x, y}]`, in 1920x1080 source pixels).
   The cropped area fills the top 1920x880 of the frame; the 200 px band below holds the captions, so they never cover
   the app. 1.5x by default; a few segments use about 1.35x so a whole column fits.
7. **Draft voice:** `node video/assemble.mjs --tts` makes a PLACEHOLDER voice-over from the captions with macOS `say`
   (Ava Premium), one clip per caption at its start, sped up at most 1.3x if it would run into the next line:
   `videos/inbox/voiceover-draft-tts.m4a`. The owner's own `videos/inbox/voiceover.*` always replaces it.
8. `node video/assemble.mjs --final` refuses to build while any shot or number is missing.
9. `node video/doc-table.mjs` regenerates the script table below from the edit list.

| Command | What it does |
|---|---|
| `node video/assemble.mjs --frames` | Builds `videos/draft-v1.mp4` (captions burned in), `-silent.mp4`, `-clean.mp4` (captions as a switchable track), `draft-v1.srt`, and one still per segment in `videos/frames/` |
| `node video/assemble.mjs --cards-only` | Only redraws the cards (fast design check), in `videos/build/png/` |
| `node video/record-web.mjs --shot take` | The whole online web story in one tab on `localhost:5173/?live=1` (the default URL), with markers |
| `node video/record-web.mjs --launch --no-cursor --shot welcome-card\|refusal --url https://tell-hybrid.web.app/` | A throwaway headless Chrome (no Nano, no cloud call): the sample card, or the refusal screen |
| `node video/record-web.mjs --shot hybrid --offline-only --url https://tell-hybrid.web.app/` | One unrecorded online warm-up check, then this tab offline: reading + on-device stranger + Proof table |
| `video/record-sim.sh <name>` | Records the iOS Simulator (Ctrl+C to stop) with a clean 9:41 status bar |

**How web recording works.** `record-web.mjs` attaches to the Chrome that has Gemini Nano (`npm run eval:chrome`, port
9333), never starts it, opens a **new tab**, and records only that tab's page through CDP: no address bar, no DevTools,
no console, no other tabs, no desktop. Offline is emulated for that tab only. It closes its tab at the end and touches
nothing else. It refuses dev banners, keeps cloud checks it starts ≥ 30 s apart, saves a partial take if the flow fails,
and lists anything on the page that isn't the app (extensions). In both takes the only extra elements were Firebase App
Check's own invisible reCAPTCHA host and iframes; nothing from the wallet extensions appeared. A grey dot shows the
mouse, because screencast frames don't include the system cursor.

## Before re-recording (checklist)

- **Photo:** the app sample is safe to show. If you use your own: a public place, never your home, no children's faces.
- **Where:** online shots on `http://localhost:5173/?live=1` (dev server running); offline shot on the hosted site.
- **DevTools closed:** dev prints the App Check debug token in the console. (The scripted recording only captures the
  page, but a whole-screen recording would capture DevTools.)
- **Quota:** free tier, about 5 calls a minute, shared. A full `take` starts 2 cloud checks, `hybrid --offline-only` 1.
- **iPhone (later):** Focus mode on, Airplane mode shown on screen. Set `"iphone_shot": true` in `edl.json` to add the
  10 s `s06i` slot (the video then runs 2:56).
- **Voice:** quiet room, phone mic close. Read the lines below at an easy pace: the captions are timed to them.

## Script (2:26.8)

Generated from `video/edl.json` by `node video/doc-table.mjs`. "Voice" = the burned-in captions (and the draft TTS).
Numbers come from the takes' `.take.json` (see the takes table above).

| Seg | Starts | Length | Footage | What's on screen | Voice |
|---|---|---|---|---|---|
| s01b | 0:00 | 6.9 s | take7 from 58 s · zoom 1.50x | The result appearing: clue boxes, 293 m; the ring settles by 0:02 and is held. | A real street photo from Zlín, in Czechia. A stranger got only the words in it, and got within **293 m** of where it was taken. |
| s01c | 0:06.9 | 5 s | card (number) |  | Missed street level (100 m); inside the 1 km district ring. |
| s02w | 0:11.9 | 6 s | welcome-card from 1.5 s · zoom 1.98x | The welcome page's 'First day of school' sample card: a front door, a house number, a school bag (the parent scenario). | You don't need GPS to find someone. A house number or a street sign can be enough. |
| s02b | 0:17.9 | 8 s | card (split) |  | A privacy checker that uploads your photo has already failed. So the seeing happens on the device, and only the words go to the cloud. |
| s03 | 0:25.9 | 4.4 s | take7 from 5.2 s · zoom 1.50x | The reading screen starting: whole photo, on this device. | It reads the whole photo, then four closer parts, all on the device. |
| s03b | 0:30.3 | 7 s | take7 from 49.5 s · zoom 1.50x | Later in the same reading: chips found, the stranger test running (cloud, text only). | Then a stranger, Gemini in the cloud, gets only this text and tries to find the place. |
| s04 | 0:37.3 | 4.5 s | take7 from 60.4 s · zoom 1.50x | The result after the ring has settled. | My device checks the stranger, against the photo's real location, right here. |
| s05 | 0:41.8 | 14 s | take7 from 65.8 s · zoom 1.50x | Proof page: 0, the sent lines, the step table (on_device / in_cloud). | Don't trust me, check. **0** network requests while the photo was read. These are the exact lines that went to the cloud. Every step is labelled by the SDK: on device, or in the cloud. |
| s06 | 0:55.8 | 3.8 s | take07-offline from 44.8 s · zoom 1.50x · badge "Offline" | OFFLINE (hosted, this tab offline): the on-device stranger result, ring settled, 'nothing was sent'. | Offline? The stranger runs on the device: weaker, and nothing is sent. |
| s07 | 0:59.6 | 9 s | card (compare) |  | Online, the cloud stranger knows far more of the world. Different runs: **166 km** on the device, **293 m** in the cloud. |
| s08a | 1:08.6 | 12 s | take7 from 84.7 s · zoom 1.50x | 'Hide what gives it away' with the grey areas (margins around each clue), then 'Checking again with the hidden parts'. | Hide what gives it away. Flat grey, not a blur: nothing left to recognise. Tell hides a margin around each clue: the on-device reader only knows roughly where it is. |
| s08b | 1:20.6 | 17 s | take7 from 109.2 s · zoom 1.50x | End of the re-check → After: 'No guess', dashed ring of the old guess → 'Safe to post' → 'Save cleaned photo' → 'Saved.' | Tell reads it again, the stranger tries again… and now it can't place it at all. Nothing strong is left: Safe to post. Save it: the grey stays, and the location data is removed. |
| i1 | 1:37.6 | 2.5 s | sim01-picker from 35.2 s · zoom 1.50x · badge "iOS Simulator" | iOS Simulator: the system photo picker, cropped to the two Zlín photos (no stock images, no system banner). | On iPhone, pick a photo from the library. |
| i2 | 1:40.1 | 5.5 s | sim02-ondevice from 10 s · zoom 1.50x · badge "iOS Simulator" | iOS Simulator: 'Reading your photo on this device', steps on the device. | Read on the phone, with Apple's Vision text recognition (also on device) where the model declined. |
| i3 | 1:45.6 | 4.6 s | sim03-online from 75.5 s · zoom 1.50x · badge "iOS Simulator" | iOS Simulator, online (Nov 27): the cloud stranger's distance (347 m), measured on the phone; held silently 2 s. | Its stranger test goes through Firebase AI Logic too. |
| i4 | 1:50.2 | 4 s | sim04-everystep-still from 0 s · zoom 1.50x · badge "iOS Simulator" | iOS Simulator: Proof page 'Every step, and where it ran' (a held still from sim04-ondevice at 78.5 s; the live recording bounced mid-scroll): reading rows on_device, Apple Foundation Models (on device). | The phone's proof page labels each step: the reading ran on device. |
| i5 | 1:54.2 | 4 s | sim02-ondevice from 95 s · zoom 1.50x · badge "iOS Simulator" | iOS Simulator: Hide, grey boxes over the text Apple's Vision found. | The grey boxes come from Apple's Vision, on the device. |
| s06i | 1:58.2 | 8 s | shot06-iphone-airplane | OWNER'S SLOT (real iPhone, not the Simulator). Only in the video once videos/inbox/shot06-iphone-airplane.* exists. Airplane mode ON so the icon shows; Photos → Share → Tell; clues appear. | And on a real iPhone, in Airplane mode. |
| s09 | 2:06.2 | 10 s | card (modes) |  | One trap: “prefer on-device” silently uses the cloud when the local model is missing. Anything with pixels runs on-device only. Only the text-only stranger may fall back. |
| s09r | 2:16.2 | 3 s | refusal from 2.2 s · zoom 2.00x | The refusal screen in a browser with no on-device model: 'This browser can't read photos on the device… We won't upload your photo.' | No local model? Tell refuses rather than uploading. |
| s10 | 2:19.2 | 3.6 s | shot02-web-ring from 5 s · zoom 1.50x | Welcome screen, still, ring settled on Door (zoom 1.5 test recording, Nov 27, no clicks). | Tell. See how close a stranger could get, before you post. |
| s10b | 2:22.8 | 4 s | card (end) |  |  |

## Don'ts

- Never show a photo of your home or your street, or a child's school gate. The video itself is a post.
- Never show DevTools, `.env.local`, the Firebase console with keys, or the App Check debug token.
- Never say a number that isn't on screen in that take. Don't say "Safe to post": this take didn't.
- Don't cut out the "Google Maps" sources line if it's ever on screen (grounding was off for these takes).
- Never submit a video with the DRAFT stamp or a placeholder card in it: build the final one with `--final`.
