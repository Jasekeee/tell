# iOS app: what's done, and your steps to run it on your iPhone

> Updated Nov 26 (evening). Claude built the app; you only do the steps that need your Apple ID and your iPhone.
> Budget: **about 25 minutes** the first time, most of it waiting for Xcode.

## What's already done (no action needed)

- **The app** is in `ios/` (`ios/Tell.xcodeproj`). It is SwiftUI, for iOS 27, bundle ID `com.jasekeee.tell`.
  It does the same thing as the web app:
  1. You pick a photo with the normal iPhone photo picker (or a sample photo). Its GPS is read on the phone.
  2. **Apple Foundation Models** (the Apple Intelligence model on the iPhone) reads the clues from the photo, on the phone.
     If there is no on-device model, the app stops and says "We won't upload your photo."
  3. Only the clue **words** go to the cloud stranger (Gemini `gemini-4-hydrogen` through Firebase AI Logic).
  4. The phone measures how far the stranger's guess is from the photo's GPS. Without GPS it shows the clues and "can't measure".
  5. You hide clues with grey squares, Tell checks again, and you can save a copy without location data into Photos.
  6. "See what was sent" shows where each step ran and the exact text that went to the cloud.
- **Firebase:** the iOS app "Tell iOS" is registered in project `tell-hybrid`. Its config file `ios/GoogleService-Info.plist`
  is on this Mac and is gitignored (never goes to GitHub).
- **App Check:** a debug token for the app is already registered in Firebase and saved in `ios/Secrets.xcconfig`
  (gitignored). Every Debug build carries it, on the Simulator **and on your iPhone**, so you do **not** need to copy a token
  from the Xcode console.
- **Tests:** 47 automatic checks, including "the photo path only ever uses Apple's on-device model" and "the cloud request
  has no image and no coordinates", plus 9 screen walkthroughs (they tap through every screen and take screenshots).
  All pass on the Simulator.
- **Tested on the Mac's iPhone Simulator (Nov 26):** Apple's on-device model really runs there. The whole loop worked:
  pick a photo (system picker, GPS read from the file), read clues on the device, a real stranger test through Firebase
  (478 m away on the Zlín photo), hide, check again, proof page. Not tested yet: your real iPhone.
- **Two things Apple does that the web didn't:**
  - Apple's model sometimes refuses part of a photo for "safety" (it refused the Zlín street sign). Tell then reads the
    text in that part with Apple's text recognizer, which also runs on the phone. The proof page says when this happened.
  - Tell also uses that text recognizer to draw the clue boxes exactly around the text, so "Hide" covers the right spot.
- **Share sheet extension:** not built. The in-app photo picker does the same job and works on a free Apple ID.
- **Slow-internet workaround:** Firebase's code is kept as local copies in `ios/.spm-mirrors/` (gitignored), so Xcode
  doesn't have to download ~1 GB again. Don't delete that folder before Nov 30.

## Your steps (once)

### Step 1: open the project (3 min)
1. In Finder, open your `tell` folder → `ios` → double-click **`Tell.xcodeproj`**. Xcode opens.
2. Wait until the bar at the top stops saying "Resolving packages" / "Fetching". With the local copies this takes about a minute.

### Step 2: sign in with your Apple ID (5 min)
1. In the left sidebar, click the blue **Tell** icon at the very top.
2. In the middle, under **TARGETS**, click **Tell**. Then click the **Signing & Capabilities** tab.
3. Leave **Automatically manage signing** ticked.
4. **Team:** open the menu → **Add an Account…** → sign in with your Apple ID → close the Settings window →
   open the Team menu again and pick **"Your Name (Personal Team)"**.
5. **Bundle Identifier** must read exactly `com.jasekeee.tell`. Don't change it.
   Picking your team changes one project file (`project.pbxproj`). That's fine. Just tell Claude, so it doesn't regenerate the
   project afterwards (that would undo your team choice).
6. If a red message says the bundle ID "cannot be registered", tell Claude (it would mean someone else already took that ID).

### Step 3: prepare the iPhone (5 min)
1. Connect the iPhone to the Mac with the cable. On the iPhone, tap **Trust This Computer** and enter your passcode.
2. iPhone: **Settings → Privacy & Security → Developer Mode → On**. The iPhone restarts; after the restart tap **Turn On**.
   If you don't see "Developer Mode", do Step 4 once first (Xcode makes it appear), then come back.
3. iPhone: **Settings → Apple Intelligence & Siri**: make sure it says the model is ready (not "Downloading").
4. iPhone: **Settings → General → Language & Region**: iPhone Language should be **English** (Apple's on-device model works best
   in English, and Tell's screens are English).

### Step 4: run Tell on the iPhone (5–10 min the first time)
1. At the top of Xcode, next to the ▶ button, click the device name and pick **your iPhone** (under "iOS Device").
2. Press **▶ Run** (or ⌘R). The first build takes a few minutes.
3. If the iPhone says **"Untrusted Developer"**: iPhone **Settings → General → VPN & Device Management →** your Apple ID →
   **Trust** → **Trust**. Then press ▶ Run again in Xcode.
4. Tell opens. Tap **Try a sample photo** first, then **Choose a photo** with one of your own photos.

### Step 5: quick check on the iPhone (5 min)
- In the photo picker, the button at the bottom must say **"Location Included"**. If you switch it off, iOS removes the
  location from the photo before Tell gets it, and Tell can only say "can't measure".
- The step list should say **On this device** for reading, and the proof page ("See what was sent") should show
  **on_device** for the reading rows and **in_cloud** for the stranger test. If you ever see a striped yellow "DEV" banner,
  tell Claude: that is a test mode and must not be in the video.
- A photo taken with the iPhone camera (location on) should show a distance in metres or km.
- A screenshot or a downloaded image (no GPS) should show the clues and "Tell can't measure this photo".
- If the stranger test fails with an "App Check" or "403" message, see "If something goes wrong" below.

## Good to know
- **Free Apple ID:** the app stops opening after **7 days**. Just press ▶ Run in Xcode again with the iPhone connected.
- **Free tier:** the stranger test allows about 5 checks per minute, and `gemini-4-hydrogen` only **20 per day** for the
  whole project (web and iPhone together; it ran out on Nov 26 evening). After that Tell switches to the next free model
  by itself, and the proof page shows which model answered. Each photo uses 1–2 checks, plus 1–2 more after hiding.
  The daily limit resets at midnight Pacific time (noon in Almaty).
- **Release / App Store builds** would need App Attest, which needs the paid Apple Developer Program. We don't need it:
  Debug builds from Xcode are what you film.

## If something goes wrong
- **The proof page says "Vision text recognition (on device)"**: Apple Intelligence is off or still downloading
  (Settings → Apple Intelligence & Siri). Tell still reads the text on the phone, but finds fewer kinds of clues.
- **A grey box "The cloud didn't answer, so this stranger ran on your device"**: no internet, or today's free limit is used up.
  The weaker on-device stranger answered instead. Check again later; this result is never called "safe".
- **Stranger test fails with App Check / 403 / "unauthenticated":** the debug token may have been removed. Fix (5 min):
  1. In Xcode's bottom console, search for `App Check debug token` and copy the code between the quotes
     (it only prints if `ios/Secrets.xcconfig` is missing).
  2. Firebase console → **tell-hybrid** → **Security → App Check → Apps** → **Tell iOS** → **⋮ → Manage debug tokens →
     Add debug token** → name `my iPhone` → paste → **Save**.
  3. Or ask Claude to register a new one; it can do that without the console.
- **Xcode says packages failed to resolve:** File → Packages → **Reset Package Caches**, then wait. If the internet is slow
  this can take long; ask Claude.

## For Claude (technical notes)
- Project spec: `ios/project.yml` (XcodeGen). After changing it run `cd ios && xcodegen generate`. The generated
  `Tell.xcodeproj` is committed. `ios/Tell.xcodeproj/project.xcworkspace/xcshareddata/swiftpm/configuration/mirrors.json`
  (gitignored) points SPM at `ios/.spm-mirrors/*` (shallow clones at the exact tags Firebase 13.2.0 needs).
- Build/test: `export DEVELOPER_DIR=/Applications/Xcode.app/Contents/Developer; cd ios;
  xcodebuild test -project Tell.xcodeproj -scheme Tell -destination 'platform=iOS Simulator,name=iPhone 17'`.
- Dev-only launch arguments (Debug builds only, loud banners, stripped from Release by `EXCLUDED_SOURCE_FILE_NAMES` and `#if DEBUG`):
  `-standIn YES` (recorded clues instead of Foundation Models), `-recorded YES` (recorded stranger results, no cloud call),
  `-devSample door|e02`, `-devGoTo fix|after|proof`, `-devState nomodel|download|limit|offline|error|notconfigured`,
  `-cloudOff YES` (no cloud request at all: the on-device stranger answers), `-failPart YES` (top-right quarter fails: incomplete
  read), `-noVision YES` (pretend the model has no image input: Vision text + text-only sorting).
  Example: `xcrun simctl launch booted com.jasekeee.tell -devSample e02 -recorded YES -devGoTo proof`.
- Screenshots: `xcrun simctl io booted screenshot <file>.png`, or the walkthroughs:
  `TEST_RUNNER_TELL_SHOTS=<dir> xcodebuild test … -only-testing:TellUITests` (add `TEST_RUNNER_TELL_LIVE=1` for the one test
  that makes a real cloud call; `testPickerWithGps` needs `xcrun simctl addmedia booted <gps-tagged.jpg>` first).
- Package resolution here uses `-clonedSourcePackagesDirPath ~/Library/Developer/Xcode/DerivedData/Tell-*/SourcePackages`
  with `-derivedDataPath ios/build/dd` (gitignored).
