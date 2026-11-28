# iOS app: what's done, and your steps to run it on your iPhone

> Updated Nov 28 (install steps rewritten for the owner's own iPhone; not run yet). Claude built the app; you only do the steps that need your Apple ID and your iPhone.
> Budget: **about 30–40 minutes** the first time, most of it waiting for Xcode and one iPhone restart.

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
- **Tests:** 69 automatic checks, including "the photo path only ever uses Apple's on-device model", "the cloud request
  has no image and no coordinates" and every hide case shared with the web app, plus 10 screen walkthroughs (they tap
  through every screen and take screenshots; one more makes a real cloud call and only runs on purpose).
  All pass on the Simulator.
- **Tested on the Mac's iPhone Simulator (Nov 26):** Apple's on-device model really runs there. The whole loop worked:
  pick a photo (system picker, GPS read from the file), read clues on the device, a real stranger test through Firebase
  (478 m away on the Zlín photo), hide, check again, proof page. Not tested yet: your real iPhone.
- **Two things Apple does that the web didn't:**
  - Apple's model sometimes refuses part of a photo for "safety" (it refused the Zlín street sign). Tell then reads the
    text in that part with Apple's text recognizer, which also runs on the phone. The proof page says when this happened.
  - Tell also uses that text recognizer (and its sign-shape finder) to add a box around the real text and sign, so "Hide"
    covers the right spot. Hiding follows the same rules as the web app (`docs/hide-spec.md`): only the clues' own areas
    are greyed out (about 15–25% of the photo), and clues Tell only knows roughly are left for you to brush over.
- **Share sheet extension:** not built. The in-app photo picker does the same job and works on a free Apple ID.
- **Slow-internet workaround:** Firebase's code is kept as local copies in `ios/.spm-mirrors/` (gitignored), so Xcode
  doesn't have to download ~1 GB again. Don't delete that folder before Nov 30.

## Your steps (once): put Tell on your iPhone

Total: **about 30–40 minutes** the first time, most of it waiting. Do the steps in order. Nothing here costs money,
and nothing here publishes anything. Claude does not run these steps for you, because they need your Apple ID and your phone.

**Before you start (1 min):** the iPhone 16 Pro Max is charged, on iOS 27, and you know its passcode. Have the USB-C cable.

### Step 1: open the project in Xcode (3 min)
1. In Finder, open your `tell` folder → `ios` → double-click **`Tell.xcodeproj`**. Xcode opens.
2. Wait until the top bar stops saying "Resolving packages" / "Fetching" (about 1 minute; the Firebase code is already on this Mac).

### Step 2: add your Apple ID to Xcode (3 min)
1. Xcode menu → **Settings…** → **Accounts** tab → the **+** button at the bottom left → **Apple ID** → sign in.
   A free Apple ID is enough. You do **not** need to join the paid Developer Program.
2. Close the Settings window.

### Step 3: let Xcode sign the app with your free account (3 min)
1. In the left sidebar, click the blue **Tell** icon at the very top.
2. In the middle, under **TARGETS**, click **Tell**, then the **Signing & Capabilities** tab.
3. Leave **Automatically manage signing** ticked. **Team:** pick **"Your Name (Personal Team)"**.
4. **Bundle Identifier** must read `com.jasekeee.tell`. If a red message says it "cannot be registered", change it to
   `com.jasekeee.tell.<your initials>` (only this one field) and tell Claude.
5. Picking your team changes one project file (`project.pbxproj`). That's fine; tell Claude so it doesn't regenerate the project.

### Step 4: get the iPhone ready (5 min, including a restart)
1. Connect the iPhone with the cable. On the iPhone tap **Trust This Computer** and enter your passcode.
2. iPhone: **Settings → Privacy & Security → Developer Mode → On**. The phone restarts; after the restart tap **Turn On** and
   enter the passcode. (If "Developer Mode" is missing, do Step 5 once, then come back: Xcode makes it appear.)
3. iPhone: **Settings → Apple Intelligence & Siri**: it must say ready, not "Downloading".
4. iPhone: **Settings → General → Language & Region**: iPhone Language **English** works best.

### Step 5: run Tell on the iPhone (5–10 min the first time)
1. At the top of Xcode, next to the ▶ button, click the device name and pick **your iPhone** (under "iOS Device").
2. Press **▶ Run** (⌘R). The first build takes a few minutes. Later builds take under a minute.
3. The first time, the iPhone refuses to open the app ("Untrusted Developer"). That's expected. Go to Step 6.

### Step 6: trust yourself as the developer, on the iPhone (1 min)
1. iPhone: **Settings → General → VPN & Device Management** → under "Developer App" tap your Apple ID → **Trust "…"** → **Trust**.
2. Back in Xcode press **▶ Run** again. Tell opens on the phone.

### Step 7: the App Check debug token (0 min normally, 5 min if needed)
A free Apple ID can't use Apple's App Attest, so Tell proves itself to Firebase with a **debug token** instead.
- **Normally nothing to do:** the token is already registered in Firebase and stored in `ios/Secrets.xcconfig` on this Mac
  (never on GitHub). Every build from Xcode carries it, on your iPhone too.
- **Only if the stranger test fails with "App Check", "403" or "unauthenticated":** in Xcode's bottom console, search for
  `App Check debug token` and copy the code between the quotes. Then Firebase console → **tell-hybrid** → **Security →
  App Check → Apps → Tell iOS → ⋮ → Manage debug tokens → Add debug token** → name `my iPhone` → paste → **Save**.
  Or just ask Claude to register a new one (it can do it without the console). Never paste the token into a chat, a
  screenshot or GitHub: it works like a password for the stranger test.

### Step 8: check that it works (5 min)
1. Tap **Try a sample photo** → the Zlín street sign. The step list should say **On this device** for reading.
2. The result shows a distance in metres. Tap **See what was sent**: the reading rows say **on_device**, the stranger test
   says **in_cloud**, and the sent text has no photo and no location. That proves the debug token works.
3. Tap **Hide**: only the sign and the house number turn grey (each box labelled "Hidden"), not most of the photo.
   Then **check again**: the clues should show as **Gone**.
4. **Choose a photo** → one of your own camera photos. In the picker, the bottom must say **"Location Included"**.
   You should see a distance. A screenshot (no GPS) should say "Tell can't measure this photo" instead.
5. If you see a striped yellow **DEV** banner anywhere, tell Claude: that is a test mode and must not be filmed.
6. Your iPhone 16 Pro Max has Apple's "Core" on-device model. If the proof page says the photo was read with
   **On-device text recognition**, that's expected: Tell then reads the text with Apple's text recognizer, still on the phone.

**Every 7 days** (free Apple ID): the app stops opening. Connect the phone and press ▶ Run in Xcode again (2 min).

## Good to know
- **Free Apple ID:** the app stops opening after **7 days**. Just press ▶ Run in Xcode again with the iPhone connected.
- **Free tier:** the stranger test allows about 5 checks per minute, and `gemini-4-hydrogen` only **20 per day** for the
  whole project (web and iPhone together; it ran out on Nov 26 evening). After that Tell switches to the next free model
  by itself, and the proof page shows which model answered. Each photo uses 1–2 checks, plus 1–2 more after hiding.
  The daily limit resets at midnight Pacific time.
- **Release / App Store builds** would need App Attest, which needs the paid Apple Developer Program. We don't need it:
  Debug builds from Xcode are what you film.

## If something goes wrong
- **The proof page says "On-device text recognition"**: Apple Intelligence is off or still downloading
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
