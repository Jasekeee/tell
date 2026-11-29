# Demo video: the final film (Nov 29)

> **Final, Nov 29, Almaty.** `videos/final/tell-demo-final.mp4`: **2:31.3**, 1920x1080, 30 fps, H.264 (CRF 10), silent
> audio track, captions burned in (brand type) and also in `videos/final/tell-demo-final.srt`. Thumbnail:
> `videos/final/thumbnail-1280x720.png`. One frame per second for reviewers: `videos/final/frames/tNNN.png` (NNN = second).
> **No voice, no music.** All footage is new from Nov 29 (no older takes are reused).
> **Rule: every number on screen comes from a real take** (or the README "Measured live" table it cites). Numbers live in
> `video/edl.json` → `"vars"`, each with a note naming its source. An empty var shows as **[from real take]** and puts a
> DRAFT stamp on every frame; `--final` refuses to build then.

## The takes (Nov 29)

| Take | Where | Numbers on screen (from its `.take.json` / `.marks.tsv`) | Cloud calls |
|---|---|---|---|
| `final` | `localhost:5173/?live=1`, eval Chrome (Gemini Nano available), `--zoom 1.25 --scale 1.5` (2880x1620 capture), 18:01 | Reading `on_device` Gemini Nano (in Chrome) 21.5 s + 6.9 s; Proof **0** requests while reading (28.5 s); **3 lines** sent; stranger `gemini-4-hydrogen` `in_cloud` 8.0 s claimed "Street level, within about 500 m"; device measured **491 m** (District). Hide → check again: nothing readable left, stranger not asked → **Safe to post** → saved (EXIF-free copy). | 1 |
| `final-offline` | `https://tell-hybrid.web.app/`, assets pre-cached, then this tab offline (CDP), 18:05 | Reading `on_device`; stranger test `on_device` Gemini Nano (in Chrome) 6.8 s + 5.7 s (the SDK's fallback); **123 km** (Country); "The stranger ran on this device: nothing was sent." | 0 |
| `refusal-final` | hosted site, throwaway headless Chrome (no on-device model), a picked photo, 18:07 | "This browser can't read photos on the device … We won't upload your photo." | 0 |
| `sim-final` | iPhone 18 Pro Max Simulator (iOS 27.2), `-devSample e02` only (no pill/banner), ~18:14 | Reading on the phone 3.5 s + 7.1 s; stranger in the cloud via Firebase AI Logic, 2 lines, 40.8 s; **346 m** measured on the phone; numbered hide covers (the .mov's last frames). | 1 |
| (unused) `sim-final.try1` (inbox/old), `sim-fix` | Simulator | First try 347 m, lost its hide screen; `sim-fix` = `-cloudOff YES` hide screen, not used. | 1 / 0 |

Cloud checks in total: **3** (≥ 30 s apart). Stat-card numbers: README "Measured live" table (eleven online runs, Nov 26–29,
111–352 m; offline Nano fallback 11–166 km over seven runs) plus this video's takes (491 m: twelve runs, **111–491 m**; 123 km:
eight offline runs, still **11–166 km**).

## Arc

| Time | Part | What it shows |
|---|---|---|
| 0:00–0:20 | Hook (no logo first) | The photo being read on the device, chips appearing → ring shrinks → zoom on **491 m** "measured on this device" → title card |
| 0:20–0:42 | Who and why | Parents / sellers and renters / anyone posting from home; our own stat (twelve runs, 111–491 m); the split: seeing on the device, words to the cloud |
| 0:42–1:31 | How it works | 1 reads on device (Gemini Nano, `ONLY_ON_DEVICE`), 0 network requests · 2 the exact sent lines, Gemini via Firebase AI Logic · 3 the device checks the cloud ("claimed street level", measured 491 m: district) and the SDK-labelled step table · the `PREFER_ON_DEVICE` trap card · refusal screen · 4 offline: on-device stranger 123 km, labelled weaker, never "Safe to post" |
| 1:31–1:54 | Fix it | Tight numbered grey covers → check again → "Nothing sent … Safe to post" → Save cleaned photo → "Saved" (location data removed) |
| 1:54–2:16 | Proof + phone | Proof after hiding (every step, both checks, timings); the iPhone app (Simulator, labelled): reading, 346 m, numbered covers |
| 2:16–2:31 | Close | "Measured on the device" results card; Built with Firebase AI Logic; end card: tell-hybrid.web.app · github.com/Jasekeee/tell · Apache-2.0 |

## How the video gets built

1. Takes: `node video/record-web.mjs --shot final --zoom 1.25 --scale 1.5 --save` (eval Chrome on CDP :9333, never launched by
   the script; only its own new tab is captured, so no browser chrome, tabs or DevTools). `--shot final-offline --zoom 1.25
   --scale 1.5 --url https://tell-hybrid.web.app/`. `--launch --no-cursor --shot refusal-final --zoom 1.25 --photo
   public/samples/zlin-street-sign.jpg --url https://tell-hybrid.web.app/`. `video/record-sim-take.sh sim-final testFinal`
   (`SIM_NAME` defaults to "iPhone 18 Pro Max"; two Simulators can be booted, so the device is always named).
2. `node video/assemble.mjs --final --frames` builds `videos/tell-demo-final.mp4` (+ `-silent`, `-clean` with a soft subtitle
   track, `.srt`) from `video/edl.json`. Segments start at a take **marker** (`"mark"` + `"off"` seconds), so a re-take only
   needs new vars and a crop check. Crops are in 1920x1080 units; 2880x1620 takes are cropped at full resolution, so zooms stay
   sharp. Captions sit in the bottom 200 px band, never over the app.
3. `node video/thumbnail.mjs` → `videos/final/thumbnail-1280x720.png` (number from `vars.hook_distance`).
4. Copy the mp4 + srt to `videos/final/`, and `ffmpeg -i videos/final/tell-demo-final.mp4 -vf fps=1 -start_number 0
   videos/final/frames/t%03d.png`.
5. `node video/doc-table.mjs` regenerates the script table below from the edit list.

Pipeline notes: a parked cursor (bottom-right corner) is hidden; screencast frames arrive ~1 s late against the markers, so
segments end ≥ 1 s before the take's next scroll. simctl writes variable-frame-rate files with no frames while the screen is
still, so a Simulator take can look shorter than its markers; the last screen is still in the file. The old draft TTS voice was
moved to `videos/inbox/old/` so the film stays silent. The previous edit (draft-v8) is kept as `video/edl-v8.json`.

## Script (2:31.3)

Generated from `video/edl.json` by `node video/doc-table.mjs`. "Voice" = the burned-in captions (and the draft TTS).
Numbers come from the takes' `.take.json` (see the takes table above).

| Seg | Starts | Length | Footage | What's on screen | Voice |
|---|---|---|---|---|---|
| h1 | 0:00 | 5.5 s | final at "first chip" -2.5 s | Hook: the Zlín photo being read on the device, clue chips appearing. | You turned off location. |
| h2 | 0:05.5 | 5 s | final at "result" | Result: the ring shrinks onto the measured distance. | Your photo still tells. |
| h3 | 0:10.5 | 5 s | final at "result" +4.5 s · zoom 2.13x | Zoom on the number: 'The stranger's best guess landed N m from where this photo was taken, measured on this device'. | A stranger got within **491 m**, from three lines of text in it. |
| h4 | 0:15.5 | 4.5 s | card (title) |  |  |
| w1 | 0:20 | 8 s | card (who) |  | A house number or a street sign can be enough. Tell finds them before a stranger does. |
| w2 | 0:28 | 7.5 s | card (stat) |  | Every run, it landed within a few hundred metres. |
| x0 | 0:35.5 | 7 s | card (split) |  | So the seeing happens on your device. Only the words go to the cloud. |
| a1 | 0:42.5 | 6.5 s | final at "reading screen" +3 s · zoom 1.55x | Reading screen: 'Reading the whole photo · On this device', 'Looking closer at 4 parts'. | 1 · Read on your device: Gemini Nano, ONLY_ON_DEVICE. |
| a2 | 0:49 | 4.2 s | final at "proof" +0.8 s · zoom 1.75x | Proof: '0 network requests while reading your photo'. | 0 network requests while it reads. Tell counts them. |
| b1 | 0:53.2 | 5.5 s | final at "sent lines" · zoom 2.13x | Proof: 'Sent to the cloud', the numbered lines exactly as sent. | 2 · Only these words go to Gemini in the cloud, through Firebase AI Logic. No photo. No GPS. |
| c1 | 0:58.7 | 6.2 s | final at "stranger said" +0.2 s · zoom 2.34x | Proof: 'What the stranger said, and what your device measured'. | 3 · Your device checks the cloud. The stranger claimed **street level**. The device measured **491 m**: district level. |
| c2 | 1:04.9 | 4.3 s | final at "steps table" +0.2 s · zoom 1.28x | Proof: 'Every step, and where it ran (reported by the SDK)'. | Every step says where it ran, as the SDK reports it. |
| m1 | 1:09.2 | 9.5 s | card (modes) |  | “Prefer on-device” would quietly upload the photo when the model is missing. So pixels are on-device only. Only the text-only stranger may fall back. |
| r1 | 1:18.7 | 3.5 s | refusal-final from 6 s · zoom 1.92x | A browser with no on-device model: the refusal screen, 'We won't upload your photo.' | No local model? Tell refuses instead of uploading. |
| d1 | 1:22.2 | 6 s | final-offline at "result" · zoom 1.88x · badge "Offline" | OFFLINE (hosted site, this tab offline): the on-device stranger's result. | 4 · Offline, the photo is still read on the device. The stranger falls back to Gemini Nano, on the device. |
| d2 | 1:28.2 | 3.6 s | final-offline at "offline proof" +8.6 s · zoom 1.28x · badge "Offline" | OFFLINE Proof: 'Every step': Stranger test on_device, Gemini Nano. | Labelled on-device and weaker: it never says “Safe to post”. |
| f1 | 1:31.8 | 8 s | final at "fix screen" +0.3 s · zoom 2.00x | Hide screen: tight grey covers on the sign and the number, each tagged with its clue number, 'Hidden'. | Fix it: hide only the clues. Flat grey covers, each tagged with its clue number. |
| f2 | 1:39.8 | 5.5 s | final at "check again" -0.8 s | 'Hide and check again' → 'Checking the photo as you'll post it'. | Tell reads it again and asks the stranger again. |
| f3 | 1:45.3 | 4.5 s | final at "after" · zoom 1.60x | After: 'No guess', 'Safe to post'. | Nothing readable left, so nothing is sent. Safe to post. |
| f4 | 1:49.8 | 4.5 s | final at "saved" -1.6 s · zoom 1.60x | 'Save cleaned photo' → 'Saved'. | Save it: the grey stays, the location data is removed. |
| p1 | 1:54.3 | 6.5 s | final at "steps after" +0.2 s · zoom 1.23x | Proof after hiding: every step, both checks, timings and tries. | The proof page keeps every step, where it ran, and how long it took. |
| i1 | 2:00.8 | 5 s | sim-final at "reading" +8 s · badge "iPhone app (Simulator)" | iPhone app (Simulator): 'Reading your photo on this device'. | The same flow in the iPhone app (Simulator): read on the phone, |
| i2 | 2:05.8 | 5.5 s | sim-final at "result" +1.5 s · badge "iPhone app (Simulator)" | iPhone app (Simulator): the result, measured on the phone. | the stranger through Firebase AI Logic, measured on the phone, |
| i3 | 2:11.3 | 4.5 s | sim-final from 70.1 s · badge "iPhone app (Simulator)" | iPhone app (Simulator): the numbered hide boxes. | and the same numbered covers. |
| e1 | 2:15.8 | 9.5 s | card (results) |  | Built with Firebase AI Logic: Gemini Nano on the device, Gemini in the cloud. |
| e2 | 2:25.3 | 6 s | card (end) |  |  |

## Don'ts

- Never show a photo of your home or your street, or a child's school gate. The video itself is a post.
- Never show DevTools, `.env.local`, the Firebase console with keys, or the App Check debug token.
- Never put a number on screen that isn't in a take (or the README table it cites). Say "Safe to post" only where the take's screen said it (the final take did, after hiding).
- Don't cut out the "Google Maps" sources line if it's ever on screen (grounding was off for the Nov 29 takes).
- Never submit a video with the DRAFT stamp or a placeholder card in it: build the final one with `--final`.
