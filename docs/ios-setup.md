# iOS setup: exact steps for tomorrow (Nov 27)

> Written Nov 26 from the current docs. Sources are at the end, and API details are in `docs/ios-notes.md`.
> You do the steps that need your Apple ID, the Firebase console or a password. Claude writes all the Swift code.
> Budget about 60–90 minutes, most of it downloads.

## What we're building (and the one rule)

- **On the device:** Apple **Foundation Models** (iOS 27) reads the photo and returns clues as structured data.
  It uses `SystemLanguageModel.default` only.
- **In the cloud:** **Firebase AI Logic** (`gemini-4-hydrogen`) plays the stranger with the clue **text** only. It's the same as the web app.
- **Flow:** Photos → Share → **Tell**. The Share Extension only hands the photo to the app. All reading happens in the app.
- **The rule:** nothing that touches pixels may use a model that runs off the device. On iOS, two Apple and Firebase
  options look on-device-ish but are not:
  - `PrivateCloudComputeLanguageModel` runs on Apple's servers.
  - `GeminiLanguageModel` (Firebase, preview) plugs Gemini into Apple's `LanguageModelSession` and would upload the
    photo with no other code change.

  Neither may touch the photo. A test will check this.

## What you have, and what you need

| | Status |
|---|---|
| Mac | ✅ M4 Pro, macOS 27.2.1 (supports Apple Intelligence) |
| Xcode | ✅ 27.2 is installed, but it isn't the active developer tool yet (step 1) |
| iPhone | ❓ Needs Apple Intelligence on **iOS 27**: iPhone 15 Pro, any iPhone 16 or 17, iPhone Air or newer. And a cable. |
| Apple ID | ❓ **A free Apple ID is enough** to run Tell on your own iPhone. App Attest (the strict App Check mode) needs the paid Apple Developer Program ($99/yr). We don't need it for the hackathon: we use App Check's debug mode on your iPhone, the same as the web app on localhost. |

**Questions for you in the morning:** which iPhone model and iOS version do you have? Do you have a paid Apple Developer account?

## Step 1: make Xcode the active developer tool (2 min)
Type these into the Claude prompt, one at a time. They ask for your Mac password.
```
! sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
! sudo xcodebuild -license accept
```

## Step 2: download the iOS 27 platform (15–30 min, mostly waiting)
1. Open **Xcode**. If it offers to install extra components, click **Install**.
2. Go to **Xcode → Settings… → Components**. Next to **iOS 27**, click **Get** (several GB). The Simulator comes with it.
3. Keep Xcode open while it downloads, and do steps 3–5 in the meantime.

## Step 3: turn on Apple Intelligence on the Mac (for testing in the Simulator)
Go to **System Settings → Apple Intelligence & Siri**, turn it on and let the model download.
Apple staff on the forum say the Simulator uses the Mac's model, but this isn't officially documented. If the Simulator
says the model is unavailable, we test on the iPhone instead.

## Step 4: prepare the iPhone
1. **Settings → Apple Intelligence & Siri:** it should be on (it's always on in iOS 27), with the model downloaded.
2. Connect the iPhone to the Mac with the cable and tap **Trust This Computer**.
3. **Settings → Privacy & Security → Developer Mode → On.** The iPhone restarts; confirm **Turn On**.
   Developer Mode only appears after the iPhone has been connected to Xcode once. If it's not there yet, do this after step 6.

## Step 5: register the iOS app in Firebase (5 min)
1. Firebase console → **tell-hybrid** → ⚙ **Project settings** → **General** → **Your apps** → **Add app** → the **Apple (iOS+)** icon.
2. **Apple bundle ID:** `com.jasekeee.tell` ⚠️ **This is permanent.** Type it exactly.
3. **App nickname:** `Tell iOS`. Leave the App Store ID empty. Click **Register app**.
4. **Download `GoogleService-Info.plist`** and keep it in Downloads. Don't email it or upload it anywhere.
5. Click **Next** through the remaining steps (Claude does the code), then **Continue to console**.

## Step 6: create the Xcode project (10 min)
1. Xcode → **File → New → Project… → iOS → App → Next**.
2. Fill in:
   - **Product Name:** `Tell`
   - **Team:** your Apple ID. If you see "Add account…", choose it, sign in with your Apple ID, then pick "(Personal Team)".
   - **Organization Identifier:** `com.jasekeee`. The bundle identifier must then read exactly **`com.jasekeee.tell`**,
     matching step 5. If it shows `com.jasekeee.Tell` with a capital T, fix it after creating the project: target **Tell** → **General** → **Bundle Identifier**.
   - **Interface:** SwiftUI · **Language:** Swift · **Testing System:** Swift Testing · **Storage:** None
3. Click **Next**. First create a new folder called `ios` inside your `tell` folder (the **New Folder** button), then save inside `ios`.
   **Untick "Create Git repository on my Mac"**: the project already has one.
4. Click the blue **Tell** project icon → target **Tell** → **General** → **Minimum Deployments: iOS 27.0**.

## Step 7: add Firebase (5 min)
1. **File → Add Package Dependencies…**
2. Paste `https://github.com/firebase/firebase-ios-sdk` into the search box.
3. **Dependency Rule:** Up to Next Major Version, **13.2.0**. Click **Add Package** and wait.
4. In the product list, tick **only** `FirebaseAILogic` and `FirebaseAppCheck` (target: **Tell**). Click **Add Package**.
5. Drag `GoogleService-Info.plist` from Downloads into the **Tell** folder in Xcode's left sidebar. Tick **Copy items if
   needed** and the **Tell** target, then click **Finish**. The file is gitignored, so it never goes to GitHub.

## Step 8: add the Share Extension (5 min)
1. **File → New → Target… → iOS → Share Extension → Next.**
2. **Product Name:** `TellShare`. Click **Finish**. If asked "Activate 'TellShare' scheme?", click **Don't Activate**.
3. Target **TellShare** → **General** → **Minimum Deployments: iOS 27.0**.
4. **Shared folder between the app and the extension**, needed so the extension can hand over the photo:
   1. Target **Tell** → **Signing & Capabilities** → **+ Capability** → **App Groups** → **+** → `group.com.jasekeee.tell`.
   2. Target **TellShare** → the same steps, ticking the same group.

   If Xcode refuses App Groups on a free account, tell Claude. The fallback is a photo picker inside the app, without the Share sheet.

## Step 9: first run, and the App Check debug token (10 min)
1. Tell Claude "Xcode project ready". Claude adds the code, including the App Check debug setup.
2. At the top of Xcode, pick your iPhone as the run destination and press **▶ Run**.
   - With a free Apple ID, the iPhone may first say "Untrusted Developer". Go to
     **Settings → General → VPN & Device Management →** your Apple ID → **Trust**, then run again.
3. In Xcode's bottom console, find the line `App Check debug token: '…'` and copy the code between the quotes.
4. Firebase console → **Security → App Check → Apps →** `Tell iOS` → **⋮ → Manage debug tokens → Add debug token** →
   name it `my iPhone` → paste → **Save**.
   - If "Tell iOS" isn't listed under App Check yet, click it and register it with **App Attest** first. That is
     harmless, even unused on a free account.
5. Hand the token to Claude the same way as for the web app: copy it and say "token copied". Claude puts it in a
   private, gitignored settings file. It works like a password for the cloud stranger and is **never** committed.

## What Claude builds after that (no Apple ID needed)
- `TellApp.swift`:
  - `FirebaseApp.configure()` in an `AppDelegate`;
  - the App Check debug provider, set **before** configure;
  - `FirebaseAI.firebaseAI(backend: .googleAI(), useLimitedUseAppCheckTokens: true)`.
- `ClueReader.swift`: `LanguageModelSession(model: SystemLanguageModel.default)`.
  - a `@Generable` clue list, with the photo passed as an `Attachment(cgImage)`;
  - `GenerationOptions(samplingMode: .greedy)`;
  - an availability check that refuses honestly: "We won't upload your photo."
- `Stranger.swift`: the same prompt as the web app, with JSON schema output, `ThinkingConfig(thinkingLevel: .low)`
  and an optional `.googleMaps()` tool. It never sends a location.
- `Measure.swift` (haversine against the photo's GPS), `Hide.swift` (grey boxes, saving without location data), and the Proof screen.
- `TellShare`: saves the shared image into the App Group and opens Tell. **No AI runs in the extension.** App Attest doesn't
  work in extensions, and Apple doesn't document Foundation Models memory limits there.
- Tests:
  - the pixel path only ever uses `SystemLanguageModel`;
  - the stranger's prompt has no image or coordinates;
  - the verdicts are measured on the device.

## Sources (read Nov 26)
- Firebase iOS release notes (13.2.0, Nov 16): https://firebase.google.com/support/release-notes/ios
- Add Firebase to an Apple project: https://firebase.google.com/docs/ios/setup
- AI Logic on iOS: https://firebase.google.com/docs/ai-logic/get-started?platform=ios ·
  https://firebase.google.com/docs/ai-logic/app-check?platform=ios · https://firebase.google.com/docs/ai-logic/thinking?platform=ios
- Maps grounding on iOS: https://firebase.google.com/docs/ai-logic/grounding-google-maps?platform=ios
- Gemini in Apple's Foundation Models framework (preview, **not** for pixels): https://firebase.google.com/docs/ai-logic/apple-foundation-models-framework/get-started
- App Check debug provider: https://firebase.google.com/docs/app-check/ios/debug-provider · App Attest:
  https://firebase.google.com/docs/app-check/ios/app-attest-provider
- App Attest needs a paid membership: https://developer.apple.com/help/account/reference/supported-capabilities-ios
- Simulator and Foundation Models (forum, not official docs): https://developer.apple.com/forums/thread/787199
