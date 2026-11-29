# Submission checklist (#BuildHybridAI 2026)

## Tonight (Nov 29): submit in this order

The hard deadline is **Nov 30, 2:00 PM PT = Dec 1, 03:00 at UTC+5**. Submitting tonight leaves a full day of buffer:
Devpost lets you edit a submission until the deadline.

1. **Watch** `videos/final/tell-demo-final.mp4` (about 3 min). Tell me anything to change.
2. **YouTube** (10 min): follow `videos/final/youtube.md` (title, description, tags, thumbnail, subtitles). Visibility
   **Public**. Copy the link and paste it to me.
3. **Me** (10 min): I put the link into the site, the README and `docs/devpost.md`, check, then redeploy and push.
4. **GitHub** (2 min): github.com/Jasekeee/tell → Settings → General → bottom "Danger Zone" → Change visibility →
   **Public** → confirm.
5. **Check the repo while logged out** (3 min): open it in a private window. The About box on the right must show
   **Apache-2.0 license**. The README must show pictures.
6. **Rules page** (3 min): open https://firebasehybridaihackathon.devpost.com/rules yourself (it blocks my reader) and
   check that "What to Submit" still asks for: text description, public repo with license, public YouTube video
   ≤ 3 min, platform choice. Tell me if it asks for anything else.
7. **Devpost** (15 min): the hackathon page → **Enter a Submission**. Fill the fields from the table below. Save.
8. **Submit**, then reload the hackathon page and check it says your project is submitted.

### Devpost fields, ready to paste

| Field | Paste this |
|---|---|
| Project name | `Tell` |
| Elevator pitch / tagline | `See how close a stranger could get before you post.` |
| About the project (the story) | Everything in `docs/devpost.md` from "## Inspiration" to the end of "## What's next for Tell" (Devpost accepts the same Markdown headings) |
| Built with | `firebase, firebase-ai-logic, gemini-nano, chrome-built-in-ai, gemini-api, firebase-app-check, recaptcha-enterprise, firebase-remote-config, firebase-authentication, cloud-firestore, firebase-hosting, react, typescript, vite, swiftui` |
| Try it out links | `https://tell-hybrid.web.app` and `https://github.com/Jasekeee/tell` |
| Video demo link | the public YouTube link from step 2 |
| Image gallery | `public/run/nov29b/1-result-192m.jpg`, `3-after.jpg`, `4-proof.jpg` (or the thumbnail) |
| Platform | **Web/Chrome** and **iOS** (owner's decision, Nov 29). Say plainly in the form that the iOS demo was recorded in the iOS Simulator (the Devpost "Platform" row in `docs/devpost.md` has the wording) |
| New or existing | New, built during the submission period (first commit Nov 23, 2026), with an AI coding assistant |
| Code repository | `https://github.com/Jasekeee/tell` (public from step 4) |
| Testing instructions | the "Testing instructions" quote in `docs/devpost.md` |
| Anything else the form asks | tell me the question; I'll write the answer |

Never paste keys, tokens or passwords into the form.

---

## Reference: requirement checks (Nov 26, see the dated rows)

Checked against the official pages on **Nov 26, 2026**:
- Official Rules: https://firebasehybridaihackathon.devpost.com/rules (sections 4, 5, 6, 7, 8)
- Overview ("What to Build", "What to Submit", "Judging Criteria"): https://firebasehybridaihackathon.devpost.com/
- Dates: https://firebasehybridaihackathon.devpost.com/details/dates

**Deadline: Nov 30, 2026, 2:00 PM PT (22:00 UTC).** After that the Devpost submission can't be changed, and
"commits pushed to the code repository after the Submission Period ends will not be evaluated" (Rules §7).
Judging runs Dec 10 to Dec 16, 2026. Winners are announced around Dec 21.

Status key: **done** = verified in the repo today · **pending (who)** = still to do · **risk** = could cost us.

## A. What to build (Rules §6 "What to Create", Overview "What to Build")

| # | Requirement (rules wording, shortened) | Status | Evidence / what's left |
|---|---|---|---|
| A1 | A Gen AI app built with **Firebase AI Logic** | done | `src/extract.ts` (on device), `src/attack.ts` (cloud), both through `firebase/ai` |
| A2 | At least one platform. **Web (Chrome): Gemini Nano via Firebase AI Logic**. (iOS: Apple Foundation Models via Firebase AI Logic.) Multi-platform preferred | done: Web + iOS (Nov 29) | Web: `InferenceMode.ONLY_ON_DEVICE` with Gemini Nano in Chrome. iOS (`ios/`): SwiftUI, Apple Foundation Models on device, Firebase AI Logic iOS SDK 13.2 stranger with an explicit on-device fallback. 80 unit tests + 10 UI walkthroughs pass (Nov 29); verified in the iOS Simulator with the real Apple model and live cloud calls (478, 347, 346 m). Shown in the video, labelled Simulator. Not yet run on a physical iPhone, and the form says so |
| A3 | **App Check** with Firebase AI Logic (debug tokens accepted) | done | `src/firebase.ts`: reCAPTCHA Enterprise, limited-use tokens; debug token in dev builds only |
| A4 | Encouraged: other Firebase products (Remote Config, Firestore, Authentication) | done | `src/app/backend.ts`: Remote Config, Anonymous Auth, Firestore Lite; `firestore.rules`; `remoteconfig.template.json` |
| A5 | All AI inference through Firebase AI Logic, real runtime calls | done | No other model SDK in `package.json`. The eval grader (`src/eval/cloudGrade.ts`) also uses Firebase AI Logic |
| A6 | Show hybrid on-device + cloud behaviour and explain the choices | done (updated Nov 26) | Pixels: `ONLY_ON_DEVICE`. Stranger test (clue text only): `ONLY_IN_CLOUD` chain, then `PREFER_IN_CLOUD` + `onDeviceParams`, so **the SDK itself falls back to Gemini Nano** when the cloud can't answer (offline, daily limit, App Check refused). The result is labelled from `inferenceSource` and never called "Safe to post". A source-scan test enforces the boundaries (no `PREFER_ON_DEVICE`; `PREFER_IN_CLOUD` only in `src/attack.ts`). Explained in README "Privacy decides the direction of the fallback", with the live Nov 26 measurements (cloud 246 m; on-device fallback 103 km, 11 km and 132 km offline, 74–80 km when App Check refused, all labelled `on_device`). This answers the judge review's "never uses the SDK's hybrid routing" |

## B. Rules for the project (Rules §6)

| # | Requirement | Status | Evidence / what's left |
|---|---|---|---|
| B1 | **Functionality:** installs and runs consistently, and works as shown in the video and text | pending (owner) | Docs checked against the code on Nov 26. Owner: one full run on the live URL after the deploy, and again after any Friday change (Maps) |
| B2 | **New or significantly updated** project; disclose pre-existing code; AI coding assistants allowed | done | New project: first commit Nov 23, 2026, after the Nov 11 start. No pre-existing code. Built with an AI coding assistant (allowed). Say "new project, built during the submission period" in the Devpost form |
| B3 | **Third-party integrations** used under their terms | done | Wikimedia Commons photos (licenses + authors in `eval/dataset.json`; the Zlín sample is CC BY 4.0, credited in the app and README). Fonts: Atkinson Hyperlegible and Barlow Semi Condensed (OFL, via Fontsource). Google Maps grounding display rules: `src/app/maps.ts`, `src/app/MapsSources.tsx` |
| B4 | **Testing access:** a link to a working project, free and without restriction, **until the Judging Period ends (Dec 16, 2:00 PM PT)**. Credentials needed if private | pending (deploy, owner) | Live URL: Firebase Hosting deploy in progress. No login needed (anonymous). **risk:** see section E: the free-tier daily limit, the App Check domain list, and keeping the project alive through Dec 16 |
| B5 | **No production API keys, live Google Cloud secrets, confidential data or PII** in the repo, form or testing instructions | done (repo) · pending (owner: form) | `.env.local` is gitignored. A scan of the full git history on Nov 26 found no API keys, reCAPTCHA keys or debug tokens. The Firebase web config only ships inside the built site, which is normal for Firebase web apps. Owner: don't paste keys or tokens into the Devpost form |
| B6 | **English:** the app supports English, and all materials are in English | done | UI, README, Devpost text and video script are English |
| B7 | **IP:** original work, owned by the entrant, no third-party rights violated; open source used under its licenses | done | Apache-2.0 repo; dependencies are standard npm packages |
| B8 | Not developed with financial or preferential support from Google or Devpost | pending (owner confirms) | The optional hackathon quota account (Rules §5) is part of the contest, not "support" |
| B9 | Team: all members on Devpost; a Representative for teams | pending (owner) | Solo entry: just register on Devpost and join the hackathon |
| B10 | Eligibility: age of majority; not resident in an excluded country (Brazil, Quebec, Crimea, Russia, Italy, Syria, Sudan, Belarus, Cuba, Iran, North Korea, OFAC list); not a Google/Devpost employee or family | pending (owner confirms) | Owner to confirm |

## C. What to submit (Rules §6 "Submission Requirements", Overview "What to Submit")

| # | Requirement | Status | Evidence / what's left |
|---|---|---|---|
| C1 | **Select at least one platform** for the submission | done (Nov 29) | **Web/Chrome + iOS.** The iOS app works in the iOS Simulator (80 unit tests, 10 UI walkthroughs, live cloud runs 478, 347 and 346 m) and is in the video, labelled "iOS app (Simulator)". No rule found that requires a physical device; the text says Simulator honestly |
| C2 | **Text description:** how Firebase AI Logic is used, features, value proposition | done | `docs/devpost.md`. All fields filled, video link included (Nov 29) |
| C3 | **Code repo URL (GitHub/GitLab)** with all source, assets and instructions; states the value proposition; **Firebase AI Logic imported and actually called at runtime** | done | https://github.com/Jasekeee/tell. README: hero, "Try it", "Run it", "Where Firebase is used" with line links to the calls |
| C4 | **Repo must be public** | pending (owner, Nov 30) | Private today. Make it public on Nov 30 **before** submitting. `results/REPORT.md` is tracked, so the README eval links work once public |
| C5 | **Open-source license file, detectable and visible in the About section** (Apache preferred) | done | `LICENSE` is the unmodified Apache-2.0 text. `gh repo view` reports `licenseInfo: apache-2.0`, so GitHub detects it. It shows in About once the repo is public |
| C6 | **Demo video:** shows the project working on its platform(s); **≤ 3 minutes** (only the first 3 are judged); **public on YouTube**; link in the form; English or English subtitles | pending (owner, Nov 29) | Script: `docs/video.md`. Upload as **Public**, not Unlisted. Check the length is ≤ 3:00 |
| C7 | Video and submission must not show third-party advertising, slogans, logos or trademarks, or violate anyone's privacy or publicity rights | pending (owner, while filming) | **risk:** shop signs and brand logos in your own demo photo. Pick a frame without brand logos, and no faces of other people. The "Google Maps" attribution is required by Google's terms and is fine |
| C8 | Strongly encouraged: **a URL to the project for testing; a hosted project** | done (Nov 26) | https://tell-hybrid.web.app is live (Firebase Hosting, App Check on the hosted domain verified end to end). Paste it in the Devpost "Try it out" link |
| C9 | Existing apps only: summary of what was built during the period | n/a | New project (B2) |
| C10 | Fill all required fields of the Devpost "Enter a Submission" page before the deadline | pending (owner) | Save a draft early (Rules §7 allows drafts), submit well before 2:00 PM PT |

## D. How it will be judged (Rules §8)

Stage One is pass/fail: all requirements above present, the project addresses the challenge and applies the
requirements. Stage Two scores **four equally weighted criteria, 1 to 5 each**. Ties are broken in this order:

| Criterion (rules wording) | Where we answer it |
|---|---|
| **Technological Implementation:** how well is it built, and how effectively does it use Firebase AI Logic hybrid inference? | README "Inference modes", "Privacy decides the direction of the fallback", "The device verifies the cloud", "Where Firebase is used", "Evaluation" |
| **Design:** a complete, coherent product experience, not just a technical proof of concept? | Full loop in the app: read → stranger test → measure → hide → re-check → save, plus calm states (no model, download, daily limit, offline) and the Proof page. Shown in the video |
| **Potential Impact:** a credible, specific case for a real problem for a real audience, addressed by what's demonstrated? | Audience: parents, sellers, people who post from home. Devpost "Inspiration" and "What it does" |
| **Quality of the Idea:** a creative, non-obvious use of Firebase AI Logic, with real understanding of the problem space? | Split by privacy ("seeing" on device, "knowing" in the cloud), the attacker-as-a-test idea, anti-doxxing design, our measured findings about attacker over-confidence |

Prizes: Grand Prize, two runner-ups, and **Best Web/Chrome**, **Best iOS** and **Best Android** ($3,000 each). One
submission can win one grand prize and up to one "Best of" prize. The overview says multi-platform apps get "strong
consideration" for the Grand Prize.

## E. Risks to watch before Nov 30

1. **Judges without Gemini Nano can't run the core loop live.** The live site needs desktop Chrome with Nano. Without it,
   judges see the honest "We won't upload your photo" screen. The rules allow judging from the video and text alone, so
   the video must show the whole loop clearly. The README "Try it" section tells judges exactly how to enable Nano.
2. **The free tier may run out during judging.** It allows 5 requests a minute per model, plus daily caps. Tell falls back
   across three models, the last one with the SDK's on-device fallback, and only then shows "Daily limit reached". The project has to stay usable **until Dec 16**: don't let a
   4-day quota account be the only thing keeping the judges' link working.
3. **App Check on the live domain.** Verified end to end on Nov 26. But limited-use tokens mean one reCAPTCHA assessment
   per AI call, and a fresh or automated browser is sometimes refused. The hybrid fallback then runs the stranger on the
   device (labelled), and the README tells judges to reload and try again. Record the video on `localhost:5173/?live=1`
   (see CLAUDE.md) so a refusal can't spoil a take.
4. **Repo visibility.** Private today. Make it public on Nov 30, then open it while logged out and check the README,
   the license in About, and the line links.
5. **iOS claims (updated Nov 29).** Submitted for Web/Chrome and iOS. The iOS app is verified in the Simulator only, and
   the Devpost text, README and video all say so. Its on-device reading uses Apple's Foundation Models framework directly
   (Firebase iOS SDK 13 removed the hybrid wrapper); its cloud stranger uses Firebase AI Logic. That's stated plainly too.
6. **Personal info in public files.** After the repo goes public, everything in it is public. `PROGRESS.md` line 3 names
   the owner's home city. The owner may want to remove that before making the repo public.
7. **Anti-doxxing wording.** The docs now say Tell "doesn't help you locate" other people's photos, not that it "can't be
   used" for that. Forged EXIF GPS unlocks the distance and the place reasoning, and that is stated under Limitations.
   Keep the video voice-over to the same wording.
8. **Printed coordinates and partial reads (added Nov 26).** Coordinates printed on a photo never go to the cloud and
   always block "Safe to post"; a partial read is never "safe". This is in the README privacy section and the Devpost
   Challenges. The web test count is 43 (`npm test`).
