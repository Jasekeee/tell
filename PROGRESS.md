# Tell — Progress

Deadline: **Nov 30, 2026, 2:00 PM PT** (Dec 1, 03:00 Almaty). Internal: code-complete by Nov 28 evening,
Nov 29 video and polish, Nov 30 buffer.
Resume protocol: read CLAUDE.md, then this file, then `git log --oneline | head`.

## Current phase
**Phase 0: Fix and evaluate.** Gate: GO or GO WITH CHANGES in `results/REPORT.md`.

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

## Next
- Automate Nano-enabled Chrome for eval (dedicated profile, Playwright, system Chrome)
- Eval dataset: 25–30 public Wikimedia Commons photos with camera coordinates
- Eval harness and cloud grader (eval only), then results/REPORT.md

## Blockers
- (none)

## Decisions
- Nov 23: skip billing until ~Nov 27. The attacker runs ungrounded on the free tier until then.
- Nov 23: attacker thinking LOW (71 s → 9.8 s on ambiguous clues, same answer).
- Nov 23: free tier is 5 requests/min per model. The eval must throttle and spread load across models.
- Nov 24: manual ground truth is DEV-only. If it shipped, it would act as a distance oracle that leaks the attacker's guess.
