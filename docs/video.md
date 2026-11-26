# Demo video: 3-minute script and shot list

> **draft-v2, Nov 26.** Total **2:50.5** (limit 3:00; the build refuses anything over 2:59). Built from two web takes and two
> iOS Simulator takes, all recorded on Nov 26 (below). Voice-over not recorded yet: the captions are the voice lines.
> **Rule: every number on screen or in the voice-over comes from a real take.** Numbers live in `video/edl.json` →
> `"vars"`, each with a note saying which take and which screen it was read from. An empty var shows as
> **[from real take]** and puts a DRAFT stamp on every frame.
>
> The edit itself lives in **`video/edl.json`** (one entry per segment below, same ids). The script, the captions and the
> timings here match that file. If you change one, change the other.

## The takes in draft-v1

| Take | Where | What it gave | Numbers on screen (from its `.take.json`) |
|---|---|---|---|
| `take01-dev` | `http://localhost:5173/?live=1` (dev server, real cloud calls, App Check debug token) | Welcome, reading, result, clues, Proof page, hide + check again, After screen | Cloud stranger **318 m** (District). Proof: **0** network requests while reading; **3 lines** of text sent. After hiding: **No guess**, but **1 clue** can still be read, so the app said "Clues still readable", **not** "Safe to post". |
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
6. `node video/assemble.mjs --final` refuses to build while any shot or number is missing.

| Command | What it does |
|---|---|
| `node video/assemble.mjs --frames` | Builds `videos/draft-v1.mp4` (captions burned in), `-silent.mp4`, `-clean.mp4` (captions as a switchable track), `draft-v1.srt`, and one still per segment in `videos/frames/` |
| `node video/assemble.mjs --cards-only` | Only redraws the cards (fast design check), in `videos/build/png/` |
| `node video/record-web.mjs --shot take` | The whole online web story in one tab on `localhost:5173/?live=1` (the default URL), with markers |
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

## Script (2:50.5; 2:58.5 once the owner's iPhone slot is filled)

Generated from `video/edl.json`; keep the two in sync. "Voice" = the
burned-in captions. Numbers come from the takes' `.take.json` (see the table above).

| Seg | Starts | Length | Footage | What's on screen | Voice |
|---|---|---|---|---|---|
| s01a | 0:00.0 | 3 s | take01-dev from 7.5 s | Welcome screen; the pointer goes to 'Try a sample photo' and clicks. | This is a real street photo from Zlín, in Czechia. |
| s01b | 0:03.0 | 8 s | take01-dev from 22.2 s | End of the reading, chips filled in, then the result: tags, the big distance number, the ring shrinking. | My laptop is reading it right now, on the device. Then a stranger with only the words in it got within **318 m** of where it was taken. |
| s01c | 0:11.0 | 5 s | card (number) |  | The photo never left this device. |
| s02 | 0:16.0 | 6 s | take01-dev from 0.75 s | Welcome screen loading: the ring shrinks from Country to Door. | You don't need GPS to find someone. A house number, a school crest, a street sign is enough. |
| s02b | 0:22.0 | 12 s | card (split) |  | But a privacy checker that uploads your photo has already failed. So Tell splits the work. Seeing happens on the device: Gemini Nano, in on-device-only mode. Knowing the world happens in the cloud, but the cloud only gets the words. |
| s03 | 0:34.0 | 10.6 s | take01-dev from 9.6 s | The reading screen from the start: steps light up, clue chips appear live. | It reads the whole photo, then four closer parts, all on the device. As soon as it has clues, a stranger, Gemini in the cloud, gets only this text and tries to find the place. |
| s04 | 0:44.6 | 9.6 s | take01-dev from 30.2 s | The result; the pointer moves over each clue. | Here's the important part: my device checks the stranger. It compares the guess with the photo's real location, right here. Whatever the stranger claims, Tell measures. |
| s05 | 0:54.2 | 12.6 s | take01-dev from 39.6 s | Proof page: the big 0, 'Sent to the cloud' lines, then the step table (on_device / in_cloud). | Don't trust me, check. **0** network requests while the photo was read. These are the exact lines that went to the cloud. Every step is labelled by the SDK: on device, or in the cloud. |
| s06a | 1:06.8 | 9 s | take02-hosted-offline from 0.5 s · badge "Offline · no network in this browser tab" | OFFLINE (this tab). Welcome, 'Try a sample photo', the reading starts on the device. | Now, no internet at all. It still reads everything, right here on the device. The reading never needed the internet. |
| s06b | 1:15.8 | 10.5 s | take02-hosted-offline from 17.5 s · badge "Offline · no network in this browser tab" | OFFLINE. End of the reading, then the result with the green note: the stranger ran on this device; 'nothing was sent'. | And the stranger? The cloud can't be reached, so Firebase AI Logic's hybrid mode runs it on Gemini Nano, on the device. Text only, and nothing is sent. |
| s06c | 1:26.3 | 7 s | take02-hosted-offline from 32 s · badge "Offline" | OFFLINE. Proof page step table: 'Stranger test · on_device · Gemini Nano (in Chrome)'. | The SDK itself reports where it ran: on device. It's a weaker stranger: it lands **84 km** away. |
| s07 | 1:33.3 | 9 s | card (compare) |  | Online, the cloud stranger knows far more of the world. Same photo: **84 km** on the device, **318 m** from the cloud. |
| s08a | 1:42.3 | 8 s | take01-dev from 54.3 s | Result → 'Hide 4 clues' → grey areas → 'Hide the grey areas and check again'. | Hide what gives it away. Not a blur: a blurred blue sign still says “blue street sign”. |
| s08b | 1:50.3 | 13.5 s | take01-dev from 126 s | End of the re-check, then the After screen: 'No guess', the dashed ring of the earlier guess, 'Clues still readable'. | Tell reads it again, the stranger tries again… and now it can't place it at all. But **1 clue** can still be read, so Tell says: hide a little more. |
| i1a | 2:03.8 | 2.2 s | sim01-welcome-1080 from 6.6 s · badge "iOS Simulator" | iOS Simulator: Tell welcome, tap "Choose a photo". | On iPhone, the same rules. |
| i1b | 2:06.0 | 2.5 s | sim01-picker-1080 from 10.2 s · badge "iOS Simulator" | iOS Simulator: the photo picker, "Location Included". | Pick a photo, location included. |
| i2 | 2:08.5 | 4 s | sim02-ondevice-1080 from 10 s · badge "iOS Simulator" | iOS Simulator: reading steps "On this device". | Apple's on-device model reads it. |
| i3 | 2:12.5 | 6 s | sim02-ondevice-1080 from 29 s · badge "iOS Simulator" | iOS Simulator: on-device stranger result, the note "the cloud couldn't be reached", neutral distance. | With no cloud, the stranger runs on the iPhone too. Nothing is sent. |
| i4 | 2:18.5 | 4 s | sim02-ondevice-1080 from 70 s · badge "iOS Simulator" | iOS Simulator: Proof page, every step on_device. | Every step says where it ran: on device. |
| i5 | 2:22.5 | 4 s | sim02-ondevice-1080 from 95 s · badge "iOS Simulator" | iOS Simulator: Hide, grey boxes over the text Vision found. | The grey boxes come from Apple's Vision, on the device. |
| s06i | optional | 8 s | shot06-iphone-airplane | OWNER'S SLOT (real iPhone, not the Simulator). Only in the video once videos/inbox/shot06-iphone-airplane.* exists. Airplane mode ON so the icon shows; Photos → Share → Tell; clues appear. | And on a real iPhone, in Airplane mode. |
| s09 | 2:26.5 | 13 s | card (modes) |  | One trap we designed around: “prefer on-device” silently uses the cloud when the local model is missing. For a privacy tool, that's a leak. Pixels only ever go to on-device-only; only the text-only stranger may fall back. No local model? Tell refuses rather than uploading. |
| s10 | 2:39.5 | 4 s | take01-dev from 3 s | Welcome screen, still. | Tell. See how close a stranger could get, before you post. |
| s10b | 2:43.5 | 7 s | card (end) |  |  |

**iOS Simulator block (i1a–i5).** Recorded on the iPhone 17 Simulator (iOS 27.2) with `video/record-sim-take.sh`: a
throwaway UI-test driver in `video/sim-driver/` taps the installed app by bundle id (nothing in `ios/` changed). Launch
switches: only `-cloudOff YES` and `-devSample e02`, which show no DEV pill or banner (checked frame by frame); no cloud
request was made. Every iOS frame carries a small **"iOS Simulator"** tag, because footage that claims to be an iPhone
must be real. The owner's real-iPhone Airplane-mode shot (`s06i`) is an optional slot: it joins the video
automatically once `videos/inbox/shot06-iphone-airplane.mov` exists. The on-device stranger on iOS landed 8860 km off
(shown on screen in i3; not said in the voice, because there's no .take.json for Simulator takes).
The picker take's scripted tap landed while the picker was still loading, so no photo was picked: i1a/i1b use only
the welcome → picker part, and i2 onwards come from the on-device take.

## Don'ts

- Never show a photo of your home or your street, or a child's school gate. The video itself is a post.
- Never show DevTools, `.env.local`, the Firebase console with keys, or the App Check debug token.
- Never say a number that isn't on screen in that take. Don't say "Safe to post": this take didn't.
- Don't cut out the "Google Maps" sources line if it's ever on screen (grounding was off for these takes).
- Never submit a video with the DRAFT stamp or a placeholder card in it: build the final one with `--final`.
