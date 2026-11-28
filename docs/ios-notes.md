# iOS: verified API notes (researched Nov 24, 2026; re-verify before relying on them)

## Key change: Firebase iOS SDK 13 removed the hybrid wrapper
- Release notes 13.0.0 (Oct 7, 2026) removed `GenerativeModelSession`, `SystemLanguageModel`, `HybridModel`.
  The Firebase "hybrid/ios" doc pages are **stale**; ignore them.
- **On-device**: call Apple `FoundationModels` directly. `LanguageModelSession(model: SystemLanguageModel.default)`
  runs on device only and has no fallback.
  - **Never** use `PrivateCloudComputeLanguageModel` on the pixel path, because it runs on Apple's servers.
- **Cloud**: Firebase AI Logic, SPM `firebase-ios-sdk`, products `FirebaseAILogic` and `FirebaseAppCheck`.
  The old `FirebaseAI` product is gone. Latest version is 13.2.0 (Nov 16, 2026).
- There is no `inferenceSource`. Our own badge comes from which model we injected.
  `SystemLanguageModel.default.variant` is `.core3` or `.coreAdvanced3` on iOS 27.
- Minimum: Xcode 27 / iOS 27 for Foundation Models with image input. Firebase 13 needs Xcode 26.2+ and Swift 6.2.3.

## On-device image → JSON
```swift
@Generable struct ClueList { @Guide(description: "...") var clues: [Clue] }
let session = LanguageModelSession(model: .default) { "instructions…" }
let r = try await session.respond(generating: ClueList.self, options: GenerationOptions(samplingMode: .greedy)) {
  "List location clues…"
  Attachment(cgImage, orientation: .up)   // iOS 27: Attachment(CGImage | CIImage | CVPixelBuffer | imageURL)
}
```
- Context window: Apple docs disagree (4096 tokens vs 4–8K/8K). **Read `SystemLanguageModel.default.contextSize`
  at runtime, and only after `.available`.** Use `tokenCount(for:)`.
- Max image size and per-image token cost are not documented. The framework scales images itself.
- The schema counts against the context window.
- Availability states:
  - `.available`
  - `.unavailable(.deviceNotEligible | .appleIntelligenceNotEnabled | .modelNotReady)`
- Errors: `LanguageModelError.contextSizeExceeded / .rateLimited / .guardrailViolation / .unsupportedCapability`.
- Vision OCR complements this:
  - `RecognizeTextRequest` (iOS 18+).
  - iOS 27 adds `OCRTool()` for `LanguageModelSession(tools:)`. It is not available in the Simulator.

## Cloud attacker (classic API, matches web)
```swift
let ai = FirebaseAI.firebaseAI(backend: .googleAI(), useLimitedUseAppCheckTokens: true)
let model = ai.generativeModel(modelName: "gemini-4-hydrogen",
  generationConfig: GenerationConfig(responseMIMEType: "application/json", responseSchema: schema,
                                     thinkingConfig: ThinkingConfig(thinkingLevel: .low)),
  tools: [.googleMaps()])   // never pass toolConfig.retrievalConfig location
let r = try await model.generateContent(prompt)
// Maps sources: r.candidates.first?.groundingMetadata?.groundingChunks → chunk.maps (title, url, placeID)
```
- Gemini 4 models reject `minimal` thinking with a 400. Use `.low`.
- `.vertexAI()` was removed; it's now `.agentPlatform(location:)`.

## App Check
- Release builds: `AppAttestProvider` through an `AppCheckProviderFactory`, with the entitlement environment set
  to **production**.
- Debug builds: `AppCheckDebugProviderFactory()`, set before `FirebaseApp.configure()`. The token prints as
  `[AppCheckCore][I-GAC004001] App Check debug token: '…'`.
  - Pass it through the scheme env var `AppCheckDebugToken` (not committed; xcuserdata/xcconfig is gitignored).
  - In the Simulator (13.2.0+), the SDK auto-reads `firebase appcheck:debugtokens:create` output.

## Share Extension
- Foundation Models inside app extensions, and their memory limits: **not documented** (one forum anecdote reports >500 MB).
- Plan: the extension saves the image to an App Group and opens the main app. **No inference runs in the extension.**

## Re-verified Nov 26, 2026 (changes since Nov 24)
- Still current: firebase-ios-sdk **13.2.0** (Nov 16); products `FirebaseAILogic` + `FirebaseAppCheck`; Xcode 26.2+, Swift 6.2.3, iOS 15+.
  13.0.0 also renamed `Tool` → `GenerativeModel.Tool` (`[.googleMaps()]` still compiles). Maps chunk fields on iOS:
  `.maps.title`, `.maps.url` (decoded from `uri`), `.maps.placeID`.
- **New and important, `GeminiLanguageModel` (preview):** `ai.geminiLanguageModel(name:)` plugs Gemini into Apple's
  `LanguageModelSession` (supports `@Generable`, streaming, image `Attachment`s from 13.2.0). Swapping `.default`
  for it would **upload the photo with no other code change**. Treat it like `PrivateCloudComputeLanguageModel`:
  never on the pixel path, and enforce that with a test.
  https://firebase.google.com/docs/ai-logic/apple-foundation-models-framework/get-started
- The old "hybrid/ios" pages (`HybridModel`) are still online with no removal notice. Still ignore them.
- More `LanguageModelError` cases on iOS 27: `refusal`, `timeout`, `unsupportedTranscriptContent`, `unsupportedGenerationGuide`,
  `unsupportedLanguageOrLocale`; plus `SystemLanguageModel.Error.assetsUnavailable`. Keep a `@unknown default`.
- iOS 27: Apple Intelligence is on by default and can't be turned off, so `.appleIntelligenceNotEnabled` is mostly pre-27.
- Devices: Core model on iPhone 15 Pro, all iPhone 16 and 17. Core Advanced on iPhone Air, 17 Pro, 18 Pro and iPhone Duo. Macs: M1 or later.
- **App Attest needs a paid Apple Developer Program membership.** With a free account, only the debug provider works.
  The capability adds `com.apple.developer.devicecheck.appattest-environment = development`, which must be changed to `production`.
  App Attest does not work in app extensions or in iOS apps running on a Mac.
- Limited-use App Check tokens live for 5 minutes. App Check is re-enforced permanently on **Jan 21, 2027**.
- `GoogleService-Info.plist`: Firebase calls it non-secret, but advises against committing it to open-source repos. We gitignore it.
- Still undocumented: Foundation Models in the iOS 27 Simulator (forum: needs a Mac with Apple Intelligence on, not a VM),
  image size and per-image token cost, and memory limits in extensions.

## Verified while building the app (Nov 26, evening; Xcode 27.2, iOS 27.2 Simulator, macOS 27.2.1, M4 Pro)
- **Foundation Models runs in the iOS Simulator on this Mac.** `SystemLanguageModel.default.availability == .available`,
  `contextSize` 8192, `variant.displayName` "AFM 3 Core Advanced". Image `Attachment(cgImage)` + `@Generable` works.
  The very first request after launch once failed with `LanguageModelError -1`; one retry fixed it (now built in).
- **Apple's guardrail declines some real photos.** On the Zlín street-sign photo (e02), every request whose image contains
  the "Třída Tomáše Bati" sign fails with `guardrailViolation` ("Response may contain sensitive or unsafe content"), with the
  web prompt, a privacy-framed rewording, and `Guardrails.permissiveContentTransformations` alike. The other quarters read fine
  ("32", "Zlín-město"). Tell handles it on the device: that part's text is read with Vision `RecognizeTextRequest`.
- **Vision `RecognizeTextRequest`** (on device) gives exact text boxes. Tell snaps text clues to them (`region = "box:x,y,w,h"`),
  so the default grey boxes cover the real house number instead of a coarse 3x3 cell. The positions never leave the phone.
- **Firebase 13.2.0 has a `Firestore` package trait** (on by default). Turning it off (`traits: []` in `ios/project.yml`;
  XcodeGen 2.49 writes `traits = ()` into the pbxproj) stops SPM from fetching gRPC/Abseil (~250 MB). It still downloads the
  `FirebaseFirestoreInternal` binary (33 MB) because that binary target lives in the Firebase package itself.
- **App Check debug token without the console:** `POST https://firebaseappcheck.googleapis.com/v1/projects/tell-hybrid/apps/{APP_ID}/debugTokens`
  with `{displayName, token}` and the Firebase CLI's OAuth access token returned 200. iOS app id: `1:360674585239:ios:5e9d74a752c96896b617d2`.
  The token is passed to the app as Info.plist key `TellAppCheckDebugToken` (from gitignored `ios/Secrets.xcconfig`), and the app
  sets the `FIRAAppCheckDebugToken` environment variable before `FirebaseApp.configure()`. The same token works on a real iPhone.
- `firebase apps:create IOS` timed out while polling but still created the app. Run `apps:list` before retrying.
- **Privacy rule for the Vision fallback (security review, Nov 26):** fallback lines are raw text and can be private (the guardrail
  often fires on letters, screens, documents). They carry `origin = .visionFallback`; only a house number or a short street-name
  line (≤ 6 words, ≤ 40 chars, starts/ends with a street word, no 5+ digit run, no "@") may be sent. The filter sits in
  `StrangerRequest(clues:)` (the only place the prompt is built) and in the engine. Every other line stays on the device, is shown
  as "Not sent" and can be hidden, and the Proof screen lists it under "Read on this device, not sent". Tests: `FallbackPrivacyTests`.

## Hybrid, read modes and fail-closed rules (Nov 26, night; judge feedback)
- **Hybrid stranger = explicit on iOS.** Firebase AI Logic on iOS has **no `InferenceMode` / `PREFER_IN_CLOUD`** (13.0 removed the
  hybrid wrapper). So Tell does the hybrid step itself (`Stranger.askWithFallback` → `LocalStranger`): cloud models first; when the
  cloud can't answer (offline, daily limit, App Check refused) the SAME `StrangerRequest.prompt` runs on
  `LanguageModelSession(model: SystemLanguageModel.default)` with a `@Generable LocalGuess`. Text only; it gets nothing but
  `req.prompt`. Labelled `on_device` in the steps, result and proof page; neutral colour; never "Safe to post". "Nothing was sent"
  only when every cloud attempt failed with "not connected" (a dropped connection counts as possibly delivered). Mirrors the web's
  PREFER_IN_CLOUD fallback and LocalStrangerNotice copy. `GeminiLanguageModel` stays banned (source-scan test).
- **Image capability:** `SystemLanguageModel.default.capabilities.contains(.vision)` (API verified in the iOS 27.2 SDK:
  `LanguageModelCapabilities.Capability.vision`). Three modes in `ClueReader.mode`: `.image` (normal), `.textOnly` (no image input,
  e.g. the Core model: Vision text + a text-only Foundation Models pass that sorts the lines), `.visionOnly` (no Apple Intelligence:
  Vision alone). Tell never dead-ends while Vision works. Text-only lines keep `origin = .visionFallback`, so the strict send rule applies.
- **Incomplete reads:** a part with no clues and a note (too long, declined with no Vision text, an error) is listed in
  `Analysis.incompleteParts`. Then nothing looks green and "Safe to post" can't appear; the screen says which part wasn't read.
- **Coordinates fail closed** (mirrors web `d4e2857` + `b5834b5`): NFKC, matched as written AND with decimal commas as dots; single
  precise decimal, pairs, N/S/E/W, DMS, lat/lon/gps words, plus codes; two or more lone fragments (any order) are all held back.
  They are never sent, always a strong clue, and `Analysis.withheld > 0` blocks "Safe to post" ("Coordinates still readable").
- **Request monitor scope:** `NetWatch` only sees requests made through `URLSession.shared` (Firebase AI Logic uses it on a device;
  the Simulator uses a private ephemeral session it can't see). The proof page shows a count only when it saw the stranger's own request.
- Missing `GoogleService-Info.plist` → `NotConfiguredError` → a calm "not set up" screen (no crash).

## Hide areas (Nov 28: the "Hide covers nearly the whole photo" bug)
- **Root cause on iOS** (before `e306c41`): clues without a Vision box fell back to the model's 3x3 cell dilated by 1–2 cells of
  a 12x12 grid (a whole-photo read became 6x8 cells = 33% of the photo), Vision's exact boxes were snapped OUT to that grid, every
  clue group was bounding-boxed (`fillBox`), and `TextLocator.box` unioned every matching line anywhere in the photo (a second
  "32" stretched the box across the photo). Measured with the recorded reads: door 27.8%, Zlín 41.7%, five coarse clues 82.6%.
- **Now iOS follows `docs/hide-spec.md` exactly** (`Regions.swift`, `ClueView.swift`): 96x96 cell mask, `hideRect` = read + 18% per
  side, whole-photo reads hide nothing by default (dashed "roughly here", brush it), union of areas (never a bounding box),
  "Hide more" derived from the mask (+4 cells per side per press, max 32 per side), `brushRect` Small 8 / Large 16, one Undo step
  per stroke, "Hidden" label per 4-connected patch at least 7x3 cells. `HideSpecTests` checks every case in
  `ios/TellTests/hide-cases.json` (a copy of `src/app/hide-cases.json`; **re-copy it whenever the web regenerates it**).
- **Grouping parity:** `isNewClue` mirrors the web's `norm`/`tokens` (NFD, marks removed, lengths in UTF-16 units: NFD splits
  Hangul into jamo, so "스타벅" counts 7 like in JavaScript). iOS's extra `sameWords` folding only applies when one side is a Vision
  fallback line, so model-only clues group exactly as the spec says (it differed on e05 and e06 before).
- **iOS snapping = Vision on the device** (spec section 4, rule 1: only ever adds). `TextLocator.scan` runs an accurate and a fast
  `RecognizeTextRequest` plus `DetectRectanglesRequest`. The fast pass is needed: the accurate pass read the door's gold "27" as a
  Korean syllable and missed "St Aldwyn's". A clue's text gets one compact box (never a union of far-apart matches); lines printed on
  the same plate join it ("32" + "REVOLUČNÍ"), ignoring junk like a door knob read as "•1"; a detected rectangle that holds the text,
  is at most 6x its area (16x for a partial match) and at most 10% of the photo becomes the box ("sign:"), so a door is never a sign.
  The model's own cell is kept in `Clue.modelRegion`; `reads` = own fine reads + Vision boxes, `cellReads` = own fine reads.
  Default hidden with Vision: door 17.4%, Zlín 23.0% (web with its colour snap: 23.1%).
- **Brush on the phone is off by default** (the web's is on): with it on, a drag over the photo paints instead of scrolling the
  page, and the UI walkthrough's swipe painted a grey column. Off: a tap dabs once, a drag scrolls. `testBrushAndUndo` covers it.
- **Spec round 3 (`2a118dc`), ported:** `Grid.tidyCells` (a touching group becomes its bounding rectangle when that adds
  <= 30 %), `Grid.tidyWithin` (accepted smallest-first while the default mask stays <= 25 %), `Grid.areaCells` for each
  Hide-more step, outlines merged at IoU >= 0.6 (`tagGroups`, numbers side by side), and weak reads that say part of a strong
  clue (`wordsInside`, the web's `sameWords`) fold into its members instead of "Also noticed". The golden test also checks
  `members`, `outlines` and `lowRisk` for all 24 photos.
- `-devGoTo` needed a 0.7 s delay: two screen changes in one run-loop turn rendered only the first (it silently stayed on Result).
