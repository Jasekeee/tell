# Tell — Progress

Deadline: **Nov 30, 2026, 2:00 PM PT** (Dec 1, 03:00 Almaty). Internal: code-complete by Nov 28 evening,
Nov 29 video and polish, Nov 30 buffer.
Resume protocol: read CLAUDE.md, then this file, then `git log --oneline | head`.

## Morning summary (night of Nov 26, for the owner)

**Done overnight. Everything is committed and pushed to GitHub (private).**
1. **P1, Maps sources display.** When Maps grounding is used, the result, after-hiding and proof screens show
   "The stranger looked places up with Google Maps", its guess in its own words, and the source titles as links, each
   labelled "Google Maps" exactly as Google requires. This happens only for photos with GPS, and that rule is now
   hard-coded. The guessed coordinates are still never shown. 4 new tests; 33 pass. Checked in light and dark mode.
2. **P2, the 16-call test.** `node scripts/maps-test.mjs`, which writes `results/maps-test.md` with a suggested decision.
   The dry run works. A real call returned "quota exceeded" (yesterday's free quota), so the real run waits for billing on Friday.
3. **README.md for judges:** how it works (with a diagram), the inference-mode table, the PREFER_ON_DEVICE trap,
   "the device verifies the cloud", anti-doxxing, eval results, links to every place Firebase is called, setup, and limitations.
4. **docs/devpost.md:** a draft of the full write-up plus "Built with" tags. Lines marked **[update]** wait for iOS and the Maps numbers.
5. **docs/video.md:** a 3-minute script and shot list, covering the hook, the airplane-mode moment and the Proof page.
   ⚠️ Film with a photo taken at a **public place**, not your home: the video itself is a post.
6. **docs/ios-setup.md:** exact Xcode and Firebase steps for today. Nothing that needs your Apple ID was created.

**Needs you this morning:**
- **A decision before turning Maps on (new, important).** Google's Maps grounding terms say grounded results may be used
  "only … to display the Google Maps Grounded Results with the associated Google Maps Links to the end user". Tell uses the
  grounded answer to *measure a distance*. With P1 it now also shows the guess's place name and the sources next to it, for
  GPS photos only. Whether "a distance, plus the place name and sources" counts as displaying the result is a reading of the
  terms, not a certainty. My recommendation:
  - ask in the hackathon's official forum or Discord on Friday morning;
  - run the 16-call test anyway (it is evaluation);
  - switch Maps on in the app only if the answer is fine, or if you accept the risk;
  - if not, Tell stays ungrounded, and the write-up says Maps made the stranger X times stronger in our test.
- **iOS questions:** which iPhone model and iOS version, and do you have a paid Apple Developer account? (A free one is fine for the demo.)
- **iOS step 1** needs your password: `! sudo xcode-select -s /Applications/Xcode.app/Contents/Developer`
  (then follow `docs/ios-setup.md`).
- Still open: the 5-photo check by eye (`results/manual-check.md`).

**Small notes:**
- I started and then closed the separate test Chrome.
- The Remote Config template's descriptions changed (only the help text). It will go up with the next settings publish; nothing urgent.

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
