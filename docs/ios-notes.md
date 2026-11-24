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
