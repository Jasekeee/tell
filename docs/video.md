# Demo video: the final film (Nov 29)

> **Final, Nov 29, Almaty, after two review rounds.** `videos/final/tell-demo-final.mp4`: **2:38.8**, 1920x1080, 30 fps,
> H.264 (CRF 10, ~1.7 Mb/s), AAC audio. Captions are burned in (brand type, at most ~3 words a second; `assemble.mjs` warns
> above that) and also in `videos/final/tell-demo-final.srt` (33 cues). Thumbnail: `videos/final/thumbnail-1280x720.png`
> (ring + 491 m). One frame per second for reviewers: `videos/final/frames/tNNN.png` (NNN = second).
> **No voice, no music.** **Audio = generated sound design**, synthesized by `video/assemble.mjs` with ffmpeg
> (`edl.json` → `"sound"`): a quiet sine pad (A, E, A, C#, E; slow swell, low-passed, fades in and out) plus four soft bell
> tones (the ring landing on 491 m, the title, "Safe to post", the end card), normalised to about -27 LUFS. No samples and no
> third-party audio, so no licence is needed.
> All footage is new from Nov 29 (no older takes are reused).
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

## Arc (final, after review round 2)

| Time | Part | What it shows |
|---|---|---|
| 0:00–0:18 | Hook (no logo first) | The photo (sign + number) being read on the device, panning to the clue chips → ring shrinks → **491 m** "measured on this device": "from two street signs and a house number", "Measured on the device against this public photo's known camera position." → 1.8 s title card |
| 0:18–0:41 | Who and why | Parents / sellers and renters / anyone posting from home; our own stat (twelve runs, 111–491 m); the split card; the landing page with the real click on **Try a sample photo** |
| 0:41–1:33 | How it works | 1 reads on device (Gemini Nano, `ONLY_ON_DEVICE`) · "Reading the photo sent nothing: zero requests." · 2 "The only request: these 3 lines of text, through Firebase AI Logic." · 3 one sentence each: "The stranger thought: Street level, within about 500 m." / "Measured on this device: 491 m … (District level)." · the `PREFER_ON_DEVICE` / `PREFER_IN_CLOUD` card · refusal screen · 4 offline: 123 km on Gemini Nano, its verdict area (no "Safe to post"), the all-`on_device` step table |
| 1:33–2:01 | Fix it | "Back to the online result: 491 m. Now fix it." with the click on **Hide 3 clues** → numbered covers → checklist + the click on **Hide and check again** → re-check ("Stranger test: Skipped. Not sent: nothing readable was left") → "Safe to post: no strong clue left. Tell checks words and signs only, not faces or views." (the app's own caveat) → Save cleaned photo → "Saved" |
| 2:01–2:12 | Proof | "After hiding: nothing sent"; every step of both checks, panned |
| 2:12–2:25 | iOS app (Simulator), bonus | "Bonus iOS app (shown in the Simulator): it reads on the device with the phone's built-in model," / "and only words go to the cloud stranger through Firebase AI Logic." (346 m on screen) / numbered covers |
| 2:25–2:38.8 | Close | "Measured on the device (web app, Zlín sample)": 111–491 m, 11–166 km, after hiding "Nothing sent"; Built with Firebase AI Logic: hybrid inference, on-device + cloud; end card (tell-hybrid.web.app, github.com/Jasekeee/tell · Apache-2.0, larger) |

Review fixes, round 1: accurate iOS wording (no brand), honest re-check caption, zoomed claim vs measurement, the offline
verdict area, no request-count lines in frame, letterboxed zooms, shorter static holds. Round 2: generated sound design, the
"only request" caption, the iOS caption over two cues, the app's own "Safe to post" caveat, the real clicks (Try a sample
photo, Hide 3 clues, Hide and check again), the "Back to the online result" bridge after the offline part, every caption at
≤ ~3 words a second, the claim and the measurement cropped at sentence boundaries, shorter cards. Not done: a held "raw request
body" (the take never expanded it, and re-taking would cost cloud calls).

Assembler options added tonight: `mark`/`off` (start at a take marker), full-resolution crops of 2880x1620 takes, crops of
any shape letterboxed on map paper (`maxScale` caps the zoom), `use` (take N seconds, then hold the last frame), `speed`,
`"sound"` (the generated audio), and a caption reading-speed warning.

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
moved to `videos/inbox/old/`, so only the generated sound design plays. The previous edit (draft-v8) is kept as `video/edl-v8.json`.

## Script (2:38.8)

Generated from `video/edl.json` by `node video/doc-table.mjs`. "Voice" = the burned-in captions (and the draft TTS).
Numbers come from the takes' `.take.json` (see the takes table above).

| Seg | Starts | Length | Footage | What's on screen | Voice |
|---|---|---|---|---|---|
| h1 | 0:00 | 3 s | final at "first chip" -0.5 s · zoom 1.75x | Opening: the Zlín photo (sign + house number) being read on the device, panning to the clue chips. | You turned off location. |
| h2 | 0:03 | 4.5 s | final at "result" | Result: the ring shrinks onto the measured distance. | Your photo still tells. |
| h3 | 0:07.5 | 9 s | final at "result" +4.5 s · zoom 2.13x | Zoom on 'The stranger's best guess landed 491 m from where this photo was taken, measured on this device'. | A stranger got within **491 m**, from two street signs and a house number. Measured on the device against this public photo's known camera position. |
| h4 | 0:16.5 | 1.8 s | card (title) |  |  |
| w1 | 0:18.3 | 6.5 s | card (who) |  | A house number or a street sign can be enough. Tell finds them before a stranger does. |
| w2 | 0:24.8 | 4.5 s | card (stat) |  | Every run, it landed within a few hundred metres. |
| x0 | 0:29.3 | 6.5 s | card (split) |  | So the seeing happens on your device. Only the words go to the cloud. |
| L | 0:35.8 | 4.8 s | final at "photo chosen" -3.9 s · zoom 1.92x | The landing page: the headline, then the real click on 'Try a sample photo' (a public street photo with a known camera position) → reading starts. | Try a sample photo: a public street photo with a known camera position. |
| a1 | 0:40.6 | 4.5 s | final at "first chip" -2.5 s · zoom 2.18x | Reading steps zoomed: 'Reading the whole photo · On this device' finishing (21.5 s), 'Looking closer at 4 parts'. | 1 · Read on your device: Gemini Nano, ONLY_ON_DEVICE. |
| a2 | 0:45.1 | 4 s | final at "proof" +0.8 s · zoom 1.75x | Proof: 'Zero network requests while reading your photo', counted over 28.5 s; requests with image data: 0. | Reading the photo sent nothing: zero requests. |
| b1 | 0:49.1 | 7 s | final at "sent lines" · zoom 2.13x | Proof: 'Sent to the cloud', the 3 numbered lines exactly as sent. | 2 · The only request: these 3 lines of text, through Firebase AI Logic. No photo. No GPS. |
| c1a | 0:56.1 | 4 s | final at "stranger said" +0.2 s · zoom 3.64x | Proof, zoomed on one sentence: 'The stranger thought: Street level, within about 500 m.' | 3 · It claimed: street level, about 500 m. |
| c1b | 1:00.1 | 5.2 s | final at "stranger said" +0.2 s · zoom 3.04x | Proof, zoomed on one sentence: 'Measured on this device: 491 m from the real place (District level).' | Your device measured: **491 m**, district level. The cloud never sees the real place. |
| m1 | 1:05.3 | 9 s | card (modes) |  | “Prefer on-device” would quietly upload the photo when the model is missing. Only the words-only stranger may fall back to Nano. |
| r1 | 1:14.3 | 4 s | refusal-final from 6 s · zoom 1.92x | A browser with no on-device model: the refusal screen, 'We won't upload your photo.' | No local model? Tell refuses instead of uploading. |
| d1 | 1:18.3 | 7.2 s | final-offline at "result" · zoom 1.88x · badge "Offline" | OFFLINE (hosted site, this tab offline): the on-device stranger's note and 123 km. | 4 · Offline, the photo is still read on the device. The stranger falls back to Gemini Nano, on the device. |
| d1b | 1:25.5 | 3.8 s | final-offline from 53.3 s · zoom 2.40x · badge "Offline" | OFFLINE: the verdict area: 'Hide 4 clues', 'See what was sent', 'The stranger ran on this device: nothing was sent.' No 'Safe to post'. | A weaker test, so it never says “Safe to post”. |
| d2 | 1:29.3 | 4 s | final-offline at "offline proof" +8.6 s · zoom 1.53x · badge "Offline" | OFFLINE Proof: 'Every step': all on_device, Gemini Nano (in Chrome), including both stranger tests. | Every step ran on the device, as the SDK reports it. |
| fb | 1:33.3 | 3.8 s | final at "back" +0.3 s | Back ONLINE: the 491 m result again, then the click on 'Hide 3 clues'. | Back to the online result: **491 m**. Now fix it. |
| f1 | 1:37.1 | 4.3 s | final at "fix screen" +0.5 s · zoom 2.00x | Hide screen zoomed: tight grey covers on the sign and the number, each tagged with its clue number, 'Hidden'. | Hide only the clues: each grey cover is tagged with its number. |
| f1b | 1:41.4 | 3.7 s | final at "check again" -3.2 s · zoom 2.18x | The checklist (1 32 REVOLUCI, 2 Třída Tomáše Bati, 3 Zlín-město) and the click on 'Hide and check again'. | Flat grey, not a blur. Then: Hide and check again. |
| f2 | 1:45.1 | 5.5 s | final at "check again" +0.5 s · zoom 2.18x | Re-check zoomed: 'Checking the photo as you'll post it'; reading on this device; 'Stranger test: Skipped. Not sent: nothing readable was left'. | Tell reads it again on the device. Nothing readable is left, so nothing is sent. |
| f3 | 1:50.6 | 6 s | final at "after" · zoom 1.60x | After: 'No guess', 'Safe to post'. | Safe to post: no strong clue left. Tell checks words and signs only, not faces or views. |
| f4 | 1:56.6 | 4.5 s | final at "saved" -1.6 s · zoom 1.60x | 'Save cleaned photo' → 'Saved'. | Save it: the grey stays, the location data is removed. |
| p0 | 2:01.1 | 4 s | final at "sent after" +0.2 s · zoom 2.46x | Proof after hiding, zoomed: 'After hiding: nothing sent. Nothing readable was left, so nothing was sent.' | The proof page records the second check too: nothing sent. |
| p1 | 2:05.1 | 7.5 s | final at "steps after" +0.2 s · zoom 1.48x | Proof after hiding: every step, both checks: on_device / in_cloud / none, Gemini Nano (in Chrome), gemini-4-hydrogen. | Every step says where it ran, as the SDK reports it: on_device or in_cloud. |
| i1 | 2:12.6 | 6 s | sim-final at "reading" +8 s · badge "iOS app (Simulator)" | iOS app (Simulator): 'Reading your photo on this device'. | Bonus iOS app (shown in the Simulator): it reads on the device with the phone's built-in model, |
| i2 | 2:18.6 | 4.4 s | sim-final at "result" +1.5 s · badge "iOS app (Simulator)" | iOS app (Simulator): the result, measured on the phone. | and only words go to the cloud stranger through Firebase AI Logic. |
| i3 | 2:23 | 2.8 s | sim-final from 70.1 s · badge "iOS app (Simulator)" | iOS app (Simulator): the numbered hide boxes. |  |
| e1 | 2:25.8 | 6.5 s | card (results) |  | Built with Firebase AI Logic: hybrid inference, on-device + cloud. |
| e2 | 2:32.3 | 6.5 s | card (end) |  |  |

## Don'ts

- Never show a photo of your home or your street, or a child's school gate. The video itself is a post.
- Never show DevTools, `.env.local`, the Firebase console with keys, or the App Check debug token.
- Never put a number on screen that isn't in a take (or the README table it cites). Say "Safe to post" only where the take's screen said it (the final take did, after hiding).
- Don't cut out the "Google Maps" sources line if it's ever on screen (grounding was off for the Nov 29 takes).
- Never submit a video with the DRAFT stamp or a placeholder card in it: build the final one with `--final`.
