# Tell — Progress

Deadline: **Nov 30, 2026, 2:00 PM PT** (Dec 1, 03:00 Almaty). Internal: code-complete by Nov 28 evening,
Nov 29 video and polish, Nov 30 buffer.
Resume protocol: read CLAUDE.md, then this file, then `git log --oneline | head`.

## Current phase
**Phase 0 finishing + Phase 1 started (Nov 25).** Phase 0: quick eval (10 photos) running in the user's Chrome.
Provisional verdict on 20 photos of on-device data: GO, with 5/5 decided criteria passing and the hallucination check
pending. Phase 1: the design lives in `~/tell-design` (OUTSIDE the Vite root, so the eval never reloads). The review
page is `~/tell-design/gallery.html`. Gate: user approves screenshots.

## Phases
- [ ] Phase 0: fix the 3 bugs, automate a Nano-enabled Chrome, build the eval dataset and harness, write REPORT.md with a verdict
- [ ] Phase 1: design system and 4–6 key screens for web and iOS. **Gate: user approves screenshots.**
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

## Next
- User says "eval done", then `npm run report`, then write the verdict, then commit.
- The hallucination check is MANUAL on 5 photos (no billing; grader quota is limited).
- After "eval done": move `~/tell-design` into the repo as `design/`, and add it to Vite `server.watch.ignored`.
- Phase 2 (after design approval): build the UI with FIXTURE attacker responses (`design/fixtures/attacks.json`,
  real e02/e03/e05/e06). Make real cloud calls only when the user asks, or for a final check. Keep the model fallback, and show a
  "Daily limit reached, try again tomorrow" state that still lets you blur on-device clues.

## Blockers
- (none)

## Decisions
- Nov 23: skip billing until ~Nov 27. The attacker runs ungrounded on the free tier until then.
- Nov 23: attacker thinking LOW (71 s → 9.8 s on ambiguous clues, same answer).
- Nov 23: free tier is 5 requests/min per model. The eval must throttle and spread load across models.
- Nov 25: NO billing for now (user). Work within the free tier. The grader is optional; hallucinations get a manual check on 5 photos.
- Nov 25: never edit src/ or Vite config while an eval runs (a reload wipes the page).
- Nov 25: the ring "map" is a drawn distance scale, not real map tiles. Tiles would send the user's location to a map server.
- Nov 24: manual ground truth is DEV-only. If it shipped, it would act as a distance oracle that leaks the attacker's guess.
