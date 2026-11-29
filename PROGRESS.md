# Tell — Progress

Deadline: **Nov 30, 2026, 2:00 PM PT** (Dec 1, 03:00 UTC+5). Internal: code-complete by Nov 28 evening,
Nov 29 video and polish, Nov 30 buffer.
Resume protocol: read CLAUDE.md, then this file, then `git log --oneline | head`.

## STATUS (updated Nov 29, 19:30 UTC+5): FINAL VIDEO, SUBMIT TONIGHT

Feature freeze: **Nov 29, 18:00 Almaty**. After that only bug fixes, then the video is re-recorded. Quota/Maps skipped (owner, Nov 28).

| Area | Done | Now |
|---|---|---|
| P0 Hide bug (web) | ✅ live | Root cause: rough model regions padded 50–100%, boxed across all reads, compounding "Hide more". Now: finer mask, clue box + 18%, snap to the sign's pixels (only adds), brush + undo, ≤ 25% by default on all 24 test photos (Zlín 60% → 24.5%, sign and "32" covered, re-check → Safe to post on real Nano) |
| P0 Premium design (web) | 85% live | Landing page live (judge fixes done: no-AI visitors get "See a real check", real result under the hero, sourced numbers); tool screens unified (type scale, Result, Proof, states). Now: Fix/After polish + QA fixes |
| P1 Brand & copy | ✅ | `docs/copy.md`, README hero, Devpost text, meta tags + new social image |
| P1 iOS parity | 85% | Same hide spec (golden tests), brush, neutral copy, 69 unit + 10 UI tests green, install steps in NEEDS JAKE 1. Now: compact header, welcome copy |
| QA #1 + #2 (hosted, Nano Chrome) | ✅ fixed | #1: on-device fallback overwrote a cloud answer; "no guess" at 0,0 shown as 5,728 km; sign-in request racing into reading; empty re-check spent a call. #2: rough sign read not hidden (1 of 3 runs), telemetry after an App Check 403, failed attempts unlabelled, duplicate sent lines, no feedback on slow sample load. All fixed, tested, live |
| Judge #6 (whole entry) | ✅ fixed | Tech 4 · Design 4 · Impact 3 · Idea 4. Fixed: real-run walkthrough for browsers without on-device AI, a partial read is never "Safe to post", clue type labels, no-GPS photos send nothing (never "Safe to post"), iOS framed as a bonus port |
| Judge #5 (live landing) | ✅ fixed | Tech 4 · Design 3 · Impact 3 · Idea 4 → top 5 fixed and live. Next judge after the QA fixes |
| Judge #8 (14:30) | ✅ fixed, live (58a52f1) | Tech 4 · Design 4 · Impact 3 · Idea 4. Fixed: one consistent capture on the current build (192 m, 3 lines, one tag each → Safe to post); hero/diagram use that run's real lines; Back stays in the site; a picked photo without the model gets the refusal first. Hide (door): white signs snap, each box carries only its own number (web + iOS). Today's cloud use: 8 requests; hydrogen hung 3 times (30 s timeout → next model) |
| Judge #7 (13:30) | ✅ fixed, live (fdf6417) | Tech 4 · Design 4 · Impact 3 · Idea 4. Fixed: walkthrough unreadable/cropped → clean 3:2 captures at full width (new Nov 29 run: 111 m → Safe to post; offline 128 km); new step "No location data: nothing sent" (the door sample opens it); hero ring ends at the measured 111 m; Safe to post explained; eval counts explained; "a floor" line; README gallery + test counts current; a hung cloud try skips to the next model. Later (after freeze, if time): dark-mode screenshots, privacy-diagram spacing |
| Final real run (Nov 29, 13:20) | ✅ live | Zlín on the final design: cloud 117 m (gemini-4-hydrogen) → hide 2 clues → nothing readable left, nothing sent → Safe to post; offline 143 km on the device, labelled. Walkthrough + landing use these shots; ranges now 117–352 m (9 online runs). Fixed: a hung cloud try waits 30 s, not 60 s; clue tags above boxes; preview grey = saved grey. The hosted site refused the automated browser again (bot check, 139 km on-device fallback), so NEEDS JAKE 6 matters for judges. Final judge running |
| Nov 29 10:30 check | ✅ | Web 117 tests + tsc + lint green; iOS 80 unit tests green; git history scan: no keys, tokens or private files; rules checklist re-ticked (the Devpost rules page blocks automated reading, so NEEDS JAKE 5.7). No new photos or footage yet. Next: 13:17 fresh real run → new walkthrough screenshots + numbers, then the final judge |
| Demo video (final) | ✅ ready (1b30da9) | `videos/final/tell-demo-final.mp4` 2:38.8, 1080p30, generated sound bed, burned-in captions + srt (33 cues), thumbnail 491 m. Takes Nov 29 18:00–18:15: cloud 491 m (hydrogen, 3 lines) → hide → nothing sent → Safe to post; offline 123 km on device; iOS Simulator 346 m; 3 cloud checks. Reviews #1 (4·4·3·4) and #2 (4·3·3·4) fixed. Next: owner watches, uploads to YouTube, sends link |

<details><summary>Earlier status notes</summary>

Status as of Nov 28, 14:00:

**Nov 28, later: whole-entry judge #4** (video v7 + live site without Nano + docs): Tech 4 · Design 3 · Impact 3 · Idea 4, "strong
Best Web/Chrome contender, probably top 5 there". Fixed right away: the refusal page (what most judges see) now shows 4 large, current
screenshots (293 m, numbered sent lines, Safe to post, 166 km offline); every doc placeholder resolved except the video link;
test counts, number ranges, cold-start note. Video v8 (edit-only: trademark wording, repo + license on the end card, shorter phone part).
Needs you: the YouTube link (embed on that page), the public repo (the GitHub link is a 404 until then), and a personal-feel photo (item 6).

**Nov 28:** draft-v6 recorded (Safe to post reached, 2 cloud calls). No new photos and no "billing on" yet. Judge on v6: 4/4/3/4 → fixed: Proof page numbers match the result screen, the stranger's self-contradicting claim is called out (web + iOS), captions/crops; draft-v7.

**Nov 27, 13:15:** free quota reset. Video Phase 2 done: `videos/draft-v4.mp4` (2:24), fix step reaches "Safe to post", online iOS Simulator take (347 m). About 6 cloud calls used.
**Nov 27, 14:00:** a fresh judge reviewed draft-v4 (Tech 4 · Design 3 · Impact 4 · Idea 4). The main problems were clue boxes beside the clues, cropped headings, a blurry offline clip, tiny iOS text, and two captions claiming things not shown. Fixed in the app (live): the clue boxes now cover the area Tell hides. Accessibility check (axe) clean on all 18 screens, light and dark. Draft-v5 is being recorded with the rest. No new photos in `~/tell/photos/` yet, and no "billing on" yet, so the Maps test waits (NEEDS JAKE 4).

| Area | Done | Next |
|---|---|---|
| Web app (live) | 92% | Keyboard path in Fix mode, design polish at 1080p |
| Hosting | ✅ https://tell-hybrid.web.app | Redeploy after each fix (pre-approved) |
| Hybrid inference | ✅ new | Stranger test falls back to Gemini Nano via the SDK (`PREFER_IN_CLOUD`) |
| README, Devpost text, rules checklist | 90% | Hybrid, iOS (Simulator-verified), privacy rules done. Left: video URL, iPhone status, Maps numbers |
| Demo video draft | 96% | `videos/draft-v8.mp4` (2:16 incl. an 8 s placeholder card for your phone shot): Nov 28 take, 293 m → hide → "No guess" → **Safe to post** → saved; offline 166 km; no brand names on screen; repo + Apache-2.0 on the end card. Left: your phone shot, your voice, upload to YouTube (public) |
| iOS app | 85% | Simulator-verified: Apple on-device reading, cloud stranger + on-device fallback, exact hide boxes, 49 tests. Judge #2 fixes done. Needs your iPhone |
| Maps switch (Friday) | ✅ ready | Billing first (you), then the 16-call test (me) |

**Judge review #3, whole entry (Nov 26, late):** Tech 5 · Design 4 · Impact 4 · Idea 5, "top 10% as it stands, strong
Best Web/Chrome contender". Fixed right away: browsers without Gemini Nano are told up front, and the refusal screen shows a
real run (3 screenshots) + repo link; social preview image. In progress (video): readable UI (zoom), open on the photo, the
parent scenario, pacing, a draft computer voice-over (placeholder for yours). After the quota resets (Nov 27, 13:00 your
time): re-record so the fix step reaches "Safe to post", plus an online iOS Simulator take. (Reminder set in this Claude
session; if you close it, tell me "continue" next time.)

**iOS judge review (Nov 26):** Tech 3 · Design 4 · Impact 4 · Idea 4 → fixed: on-device stranger fallback, failed reads never "safe", image-capability check with a text-only path (important for your iPhone's smaller model), printed coordinates never sent, Proof duplicates, accessibility.
**Automated security reviews:** 5 findings on the privacy filters (iOS Vision fallback text, printed GPS coordinates) — all fixed fail-closed, with tests.

**Judge review #1 (fresh reviewer, Nov 26):** Tech 4 · Design 4 · Impact 3 · Idea 5. Fixed since:
- "Never uses the SDK's hybrid routing": the stranger test (text only) now uses `PREFER_IN_CLOUD`. Offline, the SDK runs it on
  Gemini Nano, the UI labels it, and it never says "Safe to post" on that weaker test. Verified live: online 246 m (cloud), offline 11–103 km (on device).
- Hide missed the house number: wider default margin, and "Hide more" pre-fills a bigger area.
- Proof-page wording, copy bugs, and Zlín (with a measured distance) is now the main sample.

**Live check (Nov 26, Gemini Nano Chrome, real site):** reading 0 network requests; no-model browser → honest refusal; offline → clues
plus the on-device stranger. App Check works on the hosted domain, but sometimes refuses this automated Chrome (see NEEDS JAKE 2).

</details>

## NEEDS JAKE (numbered, simple steps)

Nothing blocks the work right now. In order of when it matters:

1. **iOS on your iPhone (~30 min, only when you have time; full steps in `docs/ios-setup.md`).**
   1. Open `ios/Tell.xcodeproj` in Xcode and wait for packages (3 min).
   2. Xcode → Settings → Accounts → + → sign in with your Apple ID (free is fine) (3 min).
   3. Target Tell → Signing & Capabilities → Team "(Personal Team)"; keep bundle ID `com.jasekeee.tell` (3 min).
   4. Plug in the iPhone → Trust. iPhone Settings → Privacy & Security → Developer Mode On (it restarts). Check the on-device AI (Apple Intelligence) is ready (5 min).
   5. Pick your iPhone at the top of Xcode → ▶ Run (5–10 min the first time).
   6. iPhone: Settings → General → VPN & Device Management → your Apple ID → Trust, then ▶ Run again (1 min).
   7. App Check: nothing to do (the debug token is already set up). If you see a "403", tell me.
   8. Check (5 min): the sample shows a distance, "See what was sent" shows on-device + cloud, Hide greys only the clues. Re-run from Xcode every 7 days (free Apple ID limit).
2. **3–5 photos at public places (~30 min walk).** Shop fronts with Latin-script names, street signs, building numbers on public buildings.
   **No brand logos in the photo you'll film** (the rules forbid third-party trademarks in the video). Camera setting: Formats → **Most Compatible** (JPEG),
   Location on. AirDrop them to the Mac and drop them in `~/tell/photos/`. I'll test them.
   **Why it matters (judge, Nov 28):** Impact scored 3/5 because the video only shows a public street sign, so the harm never feels personal.
   One photo that *feels* personal but is taken at a public place lifts it. Ideas: a coffee cup on a café's outdoor table with the street sign or
   building number behind it; a bike locked outside a numbered building; a "first day" style shot at a public library or park entrance (no people's faces, no children).
   Not your own home: the video would show where you live.
3. **Real iPhone footage + optional voice-over (~30 min).** The shot list is in docs/video.md. Put files in `~/tell/videos/inbox/` with the names the video script asks for.
4. **Before filming in the Gemini Nano Chrome:** that Chrome profile has crypto-wallet extensions installed (they load on every page). Turn them off in `chrome://extensions` (in the Chrome window that opens from `npm run eval:chrome`) or tell me to record without them.
5. **Submission (owner chose tonight, Nov 29; steps + every Devpost field in `docs/submission-checklist.md` → "Tonight"). Older plan, same order (~1.5 h; the hard deadline is Dec 1, 03:00 Almaty = Nov 30, 2:00 PM PT. Aim to finish by Nov 30, 22:00 Almaty).**
   1. Watch the final video I leave in `~/tell/videos/` (the name will be in STATUS). Tell me anything to change (10 min).
   2. Optional: record your voice-over and/or the iPhone shot (item 3) and drop them in `~/tell/videos/inbox/`. I rebuild the video with them (30 min).
   3. Upload the video to YouTube as **Public** (not Unlisted), English title, length ≤ 3:00. Copy the link (10 min).
   4. Paste the YouTube link to me. I put it into the app, the README and `docs/devpost.md`, then redeploy (10 min, me).
   5. GitHub → Jasekeee/tell → Settings → Change visibility → **Public** (2 min).
   6. Open the repo page: the right-hand "About" box must show **Apache-2.0 license**. Tell me "public", and I re-check every README link (5 min).
   7. Open https://firebasehybridaihackathon.devpost.com/rules once yourself: the site blocks my automated reader, so my checklist (`docs/submission-checklist.md`) is from Nov 26. Tell me if anything looks new (5 min).
   8. Devpost → the hackathon → **Enter a Submission**: copy the fields from `docs/devpost.md`; platform **Web/Chrome** (add iOS only if it ran on your iPhone); video link; repo link; "Try it out": https://tell-hybrid.web.app. Then **Submit** (20 min).
6. **Optional, 3 min: make Google's bot check less strict.** On the live site, Google's security check (App Check with reCAPTCHA)
   sometimes refuses my automated test browser. Tell then runs the weaker on-device stranger, clearly labelled. Real visitors usually pass,
   but judges might hit it too. Firebase console → tell-hybrid → **App Check** → **Apps** → "Tell Web" → **reCAPTCHA Enterprise** → the
   **risk score threshold** (default 0.5) → set it to **0.3** → Save. Tell me "threshold done".
7. **Decision: judging week (Dec 10–16) cloud limit.** Google's free tier allows only **20 stranger tests per day** on the main
   model for the whole project (web + iPhone + all judges), then smaller daily caps on two backup models. After that, Tell still
   works but the stranger runs on the device (weaker, clearly labelled). Options: (a) accept that; (b) keep a billing account on
   tell-hybrid during judging with a $5 budget alert (cost is likely cents). This is your money, so your call. **My recommendation: (b) if you can.**
8. **Still open, optional:** the 5-photo false-clue check by eye (`results/manual-check.md`).

(Dropped Nov 28: the billing / Maps steps, because you skipped quota and Maps; the "recorded run" decision, because the no-AI page now shows real screenshots; the old video-v8 review, because the video is re-recorded after the freeze.)

## History
- Nov 26 night: P1 Maps sources display, P2 16-call test script, README, Devpost draft, video script, iOS plan (see Done below).

## Current phase
**Phase 2 in progress (Nov 25).** Phase 0 done: verdict GO WITH CHANGES (results/REPORT.md); the false-clue check is
manual on 5 photos (results/manual-check.md). Design approved with feedback (applied). The web app UI is built in
`src/app/` (dev: recorded attacker results, no cloud calls). Backend is live (anonymous Auth, Firestore rules,
Remote Config v1). Code is on GitHub (private). Still to do in Phase 2: Hosting + App Check in prod.

## Phases
- [x] Phase 0: fix the 3 bugs, automate a Nano-enabled Chrome, build the eval dataset and harness, write REPORT.md with a verdict
- [x] Phase 1: design system and 4–6 key screens for web and iOS. **Gate: user approves screenshots.**
- [ ] Phase 2: production web app with /lab debug panel, Firestore telemetry, anonymous Auth, Remote Config, Hosting deploy
- [ ] Phase 3: iOS SwiftUI app (Foundation Models + Firebase AI Logic)
- [ ] Phase 4: Maps grounding switch (Nov 27, after billing)
- [ ] Phase 5: submission package (README, Devpost text, video script, compliance check)

## Done
- Nov 23: spike built (Vite + React + TS, firebase 13.4.0). App Check works with reCAPTCHA Enterprise
  plus a debug token. The cloud attacker works on `gemini-4-hydrogen` with thinking set to LOW.
- Nov 24: fixed the 3 bugs from the first manual test:
  - The request counter counted the SDK's own `data:` URL fetch. It's now classified as in-browser,
    proven by an offline test.
  - The "garbage clue" was that same `data:` URL printed by the counter.
  - Added the manual ground-truth field, which is DEV-only.

- Nov 24: eval automation works. Chrome 158 runs with a dedicated profile, and Playwright attaches
  over CDP (see CLAUDE.md). The broker reports all criteria true, and Nano is downloading (~1%/min).
- Nov 24: harness committed (eba4bf4): runner, text matcher (19 tests), eval-only cloud grader, and the
  report generator with pre-registered criteria.

- Nov 25: first full eval run in the user's Chrome. On-device data was saved for 20/22 photos.
  - Key-text recall 78% (merged), full 2.9 s, tiles 8.8 s, 0 network requests, always on_device.
  - Cloud: hydrogen daily free quota ran out after ~7 photos; the grader hit 180 s timeouts.
  - Fixes (93b74b4): saves after every step, auto-resume after reload, quick 10-photo mode,
    90 s on-device / 60 s cloud timeouts, model fallback on quota, on-device context-overflow retry.
- Nov 25: Phase 1 design. Orienteering-map identity (paper, contours, magenta overprint circle).
  Tokens are AA-checked in both themes, with 7 web and 4 iOS screens in light and dark, and the ring motion respects reduced motion.

- Nov 25: eval done. REPORT.md says GO WITH CHANGES:
  - Key text 77% (full + tiles), 2.9 s / 8.9 s, 0 requests.
  - The attacker's own level was too confident on 7 of 10 photos (e13 claimed "street", was 2,132 km off).
  - Maps estimate in results/maps-estimate.md.
- Nov 25: Phase 2 UI (commit 88c2355 on branch phase2, built in a git worktree so the eval never reloaded):
  - welcome, reading (live chips), result, hide (12x12 grid, flat grey), re-check, after, full-page proof, calm states;
  - device-measured verdicts only; early stranger test while tiles run;
  - fallback chain plus daily-limit state; self-hosted fonts; samples (illustrated front door, Zlín).

- Nov 25: backend live. Owner enabled Anonymous sign-in and created Firestore (default, nam5, production mode).
  Deployed firestore.rules (create-only anonymous counts) and Remote Config template v1 (same values as code).
  Verified in the eval Chrome: anonymous signUp 200, App Check 200, Remote Config fetch returns all 9 values.
  Local `.env.local` now has VITE_REMOTE_CONFIG=1 and VITE_TELEMETRY=1.
- Nov 25: GitHub. History scanned: no keys, tokens or .env.local ever committed (only the public project ID and auth
  domain). Author email rewritten to the GitHub noreply address; personal paths removed from design scripts.
  Private repo github.com/Jasekeee/tell created, main pushed, description + topics set, license detected as Apache-2.0.
  Push to GitHub after each milestone.

## Next
- Nov 27: iOS Xcode setup with the owner (docs/ios-setup.md). Billing via the quota account (option A), the 16-call test,
  then the Maps decision.
- **Nov 30, before submitting: switch github.com/Jasekeee/tell to PUBLIC** (Settings → Danger Zone → Change
  visibility), then check that the About section shows "Apache-2.0 license".
- Owner: manual false-clue check on 5 photos (results/manual-check.md).
- Phase 2 remaining:
  - first real telemetry write (needs one live check, `?live=1`; free quota permitting);
  - Firebase Hosting deploy with reCAPTCHA Enterprise App Check (ask before deploy);
  - record real fixtures for the door sample.
- Details for the billing switch and Maps test: see "Friday Nov 27" below.
  Maps only for photos with GPS (display-rule conflict).
- Phase 3: iOS. The Share Extension ("Share → Tell") is the primary flow.

## Friday Nov 27: billing switch (plan only, nothing done yet)

The hackathon quota account arrives on Nov 27. It is a separate Google account with billing set up and lasts about 4 days (until about Dec 1).

**Decision (Nov 26, owner): A, keep tell-hybrid.** B is the fallback only.
- With A we only borrow the billing. The project, website, database and settings stay in your own account.
  When the quota ends, we unlink billing and the app keeps working on the free tier (no Maps) while judges try it.
  With B, everything would live in an account that disappears right after the deadline, and the demo link could die during judging.
- A takes about 15 minutes. B takes about 60–90 minutes and has more places to break: new web app, new reCAPTCHA key,
  App Check, debug token, AI Logic, Auth, Firestore, new `.env.local`, and a new re-test.
- A's risk: temporary hackathon accounts are often locked to their own organisation, so they may not be able to link
  billing to an outside project. Step A1 checks this in 2 minutes. If it's blocked, use B.

Fact (Cloud Billing docs, checked Nov 26): the person who links needs **Billing Account User** (or Administrator) on
the billing account **and** **Owner** (or Project Billing Manager) on the project.

### Option A: keep tell-hybrid (~15 min)
1. **Check the quota account (2 min).** In a separate Chrome profile or an Incognito window, sign in with the quota account and
   open console.cloud.google.com/billing. Note the billing account name, check it says **Active**, and note the
   credit amount and end date. Look for any "can only be used with…" restriction.
2. **Give access, one of two ways:**
   - **A-1 (recommended):** as your Gmail, open Firebase console → tell-hybrid → ⚙ Project settings → **Users and
     permissions** → **Add member** → enter the quota account's email → role **Owner** → Add. Then accept the invite email in the quota account.
   - A-2: as the quota account, open Billing → Account management → **Add principal** → enter your Gmail → role **Billing
     Account User**. This is often blocked by the organisation's rules. That's fine: use A-1.
3. **Link billing.** As whoever now has both permissions, open Firebase console → tell-hybrid → the **Spark** label at
   the bottom left → **Upgrade** → **Blaze** → pick the quota billing account.
   - A "permission" or "constraint … violated" error means the organisation blocks it. Stop and switch to B.
4. **Budget alert:** Billing → Budgets & alerts → $5, email alerts on.
5. **Check (me):** Firebase shows Blaze, and one live check without Maps still works (App Check, AI Logic, sign-in).
6. **Before the quota ends (Nov 30 after submitting, or by Dec 1):**
   - set `attacker_grounding` back to `none`;
   - unlink billing, so the project goes back to Spark at a moment we choose and not in the middle of judging;
   - remove the quota account's Owner role.
   Auth, Firestore, Remote Config, Hosting and App Check all work on Spark.

### Option B: new project in the quota account (~60–90 min, fallback only)
1. Quota account: Firebase console → **Add project** (for example `tell-hybrid-q`), Analytics off. Upgrade it to Blaze with the quota billing account.
2. Register a web app called "Tell Web", then copy its config.
3. **AI Logic:** Build → AI Logic → Get started → **Gemini Developer API**.
4. **App Check:**
   - In Google Cloud console (new project), go to Security → reCAPTCHA → **Create key** (Web; domains `localhost` plus the new
     `*.web.app` / `*.firebaseapp.com`).
   - In Firebase, go to App Check → register the web app with that key → **Manage debug tokens** → add a token.
   - Enforce App Check for AI Logic.
5. **Auth:** turn on Anonymous.
6. **Firestore:** Create database → Standard → `(default)` → nam5 → production mode.
7. **Me:**
   - keep the current `.env.local` as `.env.tell-hybrid.local` (gitignored) and write a new `.env.local`;
   - run `firebase login:add` for the quota account;
   - deploy the rules and Remote Config with `--project <new>`;
   - add a `.firebaserc` alias, keeping `tell-hybrid` as the default;
   - run one live check.
8. Caveat: the new project disappears with the quota account. tell-hybrid stays untouched as the long-lived version
   (free tier, no Maps). The judges' link should point to tell-hybrid.

### After billing is active (either option)
**Prep before Friday:** ✅ P1 and P2 done Nov 26 (commits 6848737, 6831dbd). The Maps terms question is settled (the owner decided it's fine, Nov 26).
- **P1, a blocker: show Maps sources.** Today the app has no place where Maps sources appear. Google's rules require the
  sources right after the answer, viewable in one click, with the unmodified "Google Maps" label (`translate="no"`).
  - They are shown only for photos with GPS.
  - Photos without GPS never use Maps (`grounding_gps_only` = true), so the anti-doxxing rule holds.
- **P2: the 16-call test script.** It covers 8 photos (e20, e14, e09, e12, e13, e11, e06, e22), each run twice on `gemini-4-hydrogen`,
  once with Maps and once without. It reuses the saved on-device clues and runs through Firebase AI Logic in the eval Chrome.
  For each call it records:
  - the device-measured distance;
  - the stranger's claimed level;
  - latency;
  - whether Maps was really called;
  - the number of sources.

  It writes `results/maps-test.md`. Design: `results/maps-estimate.md` §5.

**Friday, once billing is on:**
1. Re-check the pricing page: grounded requests (5,000 free per month, then $14/1,000) and token cost on the paid tier.
2. Run the 16 calls (~10–15 min). The paid tier lifts the 5-per-minute limit. Expected cost about $0 (8 of the 5,000 free grounded requests).
3. Decide by the numbers. Switch only if:
   - Maps brings the guess clearly closer on the strong-name and street photos (e20, e14, e09, e12);
   - it adds no confident wrong matches (e13, e11);
   - the control photo (e22) doesn't change much.
4. Switch the flag: Firebase console → **Remote Config** → `attacker_grounding` → `googleMaps` → **Publish changes**.
   Keep `grounding_gps_only` = true, and mirror the change in `remoteconfig.template.json`.
   It reaches the app within ~1 min in dev and ~1 h in production (fetch interval).
5. Live check:
   - Zlín (GPS): Maps sources are visible.
   - The door sample (no GPS): no grounding and no sources.
6. Rollback at any time: set `attacker_grounding` back to `none` → Publish.

## Blockers
- (none)

## Decisions
- Nov 26: **Maps terms: the owner decided it's fine.** On Friday, after the billing switch: run the 16-call test, then
  **turn Maps on in the app if it helps accuracy**, by the pre-set rule (closer on e20/e14/e09/e12, no new confident wrong
  matches on e13/e11, actually used). Pre-approved: publishing `attacker_grounding = googleMaps` to Remote Config when the rule passes.
- Nov 26: iOS on the owner's iPhone 16 Pro Max (iOS 27), with a **free Apple ID**. App Check uses the debug provider, there is no
  App Attest, and the 7-day profile means rebuilding before filming.
- Nov 26: film the video at a public place, never at home.
- Nov 26 plan: the owner reviews the web app, then the Hosting deploy (ask first), then iOS.
- Nov 25: **the device verifies the cloud.** Levels and distances shown come only from the device's GPS-vs-guess
  check; the attacker's claim is shown only on the proof page ("The stranger thought…"). No GPS: show the clues
  found and say Tell can't measure, never a level or place.
- Nov 25: "safe to post" = the device re-check finds no strong clue left AND (with GPS) the guess lands ≥5 km away.
- Nov 25: hiding = flat neutral grey (#5f6361), not blur/mosaic: a blurred blue blob still says "blue street sign".
- Nov 25: re-test with merged clues only if the closer look adds new strong clues (speed).
- Nov 25: the front-door sample is an original illustration (fictional names, no people), so it has no GPS and
  can't be measured. Zlín is the measurable sample. The owner provides their own photo for the video.
- Nov 23: skip billing until ~Nov 27. The attacker runs ungrounded on the free tier until then.
- Nov 23: attacker thinking LOW (71 s → 9.8 s on ambiguous clues, same answer).
- Nov 23: free tier is 5 requests/min per model. The eval must throttle and spread load across models.
- Nov 25: NO billing for now (user). Work within the free tier. The grader is optional; hallucinations get a manual check on 5 photos.
- Nov 25: never edit src/ or Vite config while an eval runs (a reload wipes the page).
- Nov 25: the ring "map" is a drawn distance scale, not real map tiles. Tiles would send the user's location to a map server.
- Nov 24: manual ground truth is DEV-only. If it shipped, it would act as a distance oracle that leaks the attacker's guess.
