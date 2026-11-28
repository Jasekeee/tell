# Tell: copy deck

> Owner: brand/copy. Nov 28, 2026. Designers and engineers apply this text; the IDs (`L-…` landing, `A-…` app,
> `M-…` meta) are stable, so map them, don't renumber them.
>
> **Sources for every number:** `README.md`, `results/REPORT.md`, and the Nov 26–28 live runs on the public Zlín sample
> (screenshots in `public/run/nov28/`). The "Source" column says which. **Don't add, round or restyle a number**
> without changing its caption too. If a number can't carry its caption, leave it out.

## Voice

- **Calm, exact, a little dry.** We tell people something uncomfortable (a stranger could find this door), so the tone
  is a good doctor's, not an alarm. No exclamation marks.
- **Short words, short sentences.** "Hide", not "redact". "Phone or computer", not "endpoint".
- **Say what happens, not what it is.** "Reads your photo on this device", not "on-device AI inference".
- **No hype.** Never: revolutionary, magic, seamless, AI-powered, cutting-edge, game-changing, unlock, supercharge.
- **No third-party brand names in product copy.** Say "your browser's built-in AI", "the on-device model", "the
  cloud". Exceptions: setup steps that must name a real browser setting (see `L-FAQ-3`), the Proof page's model column
  (evidence, shown verbatim from the SDK), and the footer line "Built with Firebase AI Logic".
- **Two sentences we never weaken:** "Your photo never leaves this device." and "Your device checks the stranger's
  answer; the cloud never learns how close it got."
- **Never** imply the photo is uploaded, show or promise to show where the stranger guessed, or call a result safe
  that the device didn't measure.
- **Typography:** curly quotes and apostrophes (’ “ ”) in shipped UI; "m" and "km" with a space before them
  ("293 m"); no em dashes in headlines.

## Glossary (use these words, and only these)

| Say | Don't say | Why |
|---|---|---|
| the stranger | the attacker, the adversary, the AI | It's the person we are protecting you from. "Attacker" is for the README. |
| the stranger test | the attack, the analysis | A test you run on your own photo. |
| clue | finding, entity, leak | What a stranger would use. |
| hide | redact, blur, mask | We fill with flat grey; "blur" would be wrong. |
| reads (on this device) | scans, processes, analyses | Plain, and true. |
| measured on this device | verified, calculated | Says who measured and where. |
| location data | EXIF, metadata, geotag | Everyone knows "location". Say "GPS" only in brackets. |
| the on-device model / your browser's built-in AI | Gemini Nano, Chrome AI | Brand-free product copy. |
| Safe to post | Safe, Clean, Private | Only ever the result of the full check (see `A-AFT-H-SAFE`). |

---

# Part 1: Landing page

## Positioning

| ID | Copy |
|---|---|
| **L-POS** | **Tell shows you how close a stranger could get to where a photo was taken, before you post it, without your photo ever leaving your device.** |
| L-POS-SHORT | A privacy check for photos that never uploads the photo. |

Internal one-paragraph version (for the README, Devpost, the video voice-over):

> A house number by the door, a street sign behind the car, a school name on a backpack. Strangers don't need your
> GPS; they read the background. Tell reads your photo on your own device, sends only the words it found to a stranger
> in the cloud, and lets your device measure how close that stranger's guess landed. Then it helps you hide what gives
> the place away and checks again. The photo never leaves your device, and the cloud never learns how close it got.

## Hero

| ID | Copy | Notes |
|---|---|---|
| L-HERO-H1-A | **See how close a stranger could get.** | |
| L-HERO-H1-B | **Your photo knows where you live.** | Strongest hook, but a little ominous; better as a section line than an H1. |
| L-HERO-H1-C | **Check what your photo gives away, before you post it.** | Clear, but longer and less vivid. |
| **L-HERO-H1 (pick)** | **See how close a stranger could get before you post.** | It's the product in one line: who (a stranger), what (how close), when (before you post). It's already the app H1, the Devpost tagline and the video title, so judges see one consistent promise. Line break for the hero: "See how close a stranger could get / before you post." |
| L-HERO-SUB | House numbers, street signs, a school name on a backpack. Tell finds them on your device, lets a stranger guess the place from those words alone, and shows you how close it got. Then it helps you hide them. | Pairs with the ring animation. |
| L-HERO-TRUST | Your photo never leaves this device. | Small line under the buttons, with the device icon. The one promise to make visible without scrolling. |
| L-HERO-CTA-1 | **Check a photo** | Primary. Opens the file picker. (In the app the same button says "Choose a photo"; see `A-WEL-CTA-1`.) |
| L-HERO-CTA-2 | **Try a sample photo** | Secondary. Keep this exact text: the recording script clicks `^Try a sample photo$`. |
| L-HERO-CTA-NOTE | The sample is a real public street photo from Zlín, Czechia, with a known camera location, so you see a real measured distance. | Caption under the buttons or under the sample. |
| L-HERO-RING-CAP | From a few words in a photo, a stranger can go from a whole country to one front door. Each ring is ten times closer. | Caption for the shrinking ring (current app text; keep). |
| L-HERO-RING-ALT | A circle shrinking from country size down to a single front door | `aria-label` (current; keep). |
| L-HERO-FOR | For parents, sellers and anyone who posts from home. | Optional eyebrow above or below the H1. |

## How it works (3 steps)

| ID | Copy |
|---|---|
| L-HOW-H2 | **How a check works** |
| L-HOW-INTRO | One check takes three steps. Only one of them uses the internet, and it never sees your photo. |
| L-HOW-1-LABEL | On your device |
| L-HOW-1-H | **1. Tell reads your photo** |
| L-HOW-1-BODY | Your browser's built-in AI looks for anything a stranger could look up: house numbers, street and shop signs, school names, number plates, landmarks. It reads the whole photo, then takes a closer look at four parts. All of it happens on this device. |
| L-HOW-2-LABEL | In the cloud, words only |
| L-HOW-2-H | **2. A stranger tries to find the place** |
| L-HOW-2-BODY | Only the words go to a large model in the cloud, which plays a stranger and guesses where the photo was taken. It gets no photo, no location and no idea where in the picture each word was. You can read every line that was sent. |
| L-HOW-3-LABEL | Back on your device |
| L-HOW-3-H | **3. Your device checks the answer** |
| L-HOW-3-BODY | Your device compares the stranger's guess with the photo's own location data and shows the real distance. The cloud never learns how close it got. Then hide what gives it away, and Tell runs the whole check again. |
| L-HOW-4-OPT | **Then: hide and check again.** Tap a clue to cover it with flat grey (blur still shows a "blue street sign"). Tell reads the hidden version, asks the stranger again, and tells you if it's safe to post. Save a copy with the location data removed. |

`L-HOW-4-OPT` is optional: use it as a fourth tile, or fold its first two sentences into step 3 as above.

## The device checks the cloud (short section)

This is the idea judges remember. Give it its own band, after "How it works".

| ID | Copy | Source |
|---|---|---|
| L-VER-H2 | **We don't take the cloud's word for it.** | |
| L-VER-BODY | Ask a model how sure it is and it will often say "street level". So Tell never shows what the stranger *claims*. Your device holds the truth (where the photo was really taken), so your device does the grading. Every distance you see was measured on your device. | |
| L-VER-PROOF-NUM | **6 of 6** | REPORT.md, Finding 3 |
| L-VER-PROOF-CAP | times our stranger claimed "street" or "door" level in our evaluation, it was wrong. None landed within 100 m. One "street-level" guess was 2,132 km away. | REPORT.md Finding 3 (cloud stranger on 12 public photos, no map search; e13 = 2,132 km) |

## Your photo never leaves (privacy architecture)

| ID | Copy |
|---|---|
| L-PRIV-H2 | **Your photo never leaves this device.** |
| L-PRIV-SUB | Not to read it, not to check it, not to fix it. The only thing that goes online is a few lines of text, and you can see exactly which. |
| L-PRIV-1-H | **No model, no reading.** |
| L-PRIV-1-BODY | If your browser has no on-device model, Tell stops and tells you. It never quietly sends the photo to the cloud instead. |
| L-PRIV-2-H | **Every answer is checked for where it came from.** |
| L-PRIV-2-BODY | A reading result that didn't come from this device is thrown away. |
| L-PRIV-3-H | **Count the requests yourself.** |
| L-PRIV-3-BODY | After every check, "See what was sent" shows how many network requests left the page while your photo was being read, the exact text sent to the stranger, and where each step ran. |
| L-PRIV-4-H | **Built not to find other people.** |
| L-PRIV-4-BODY | Tell never shows where the stranger guessed. A photo without location data (probably not yours) never reaches the cloud at all: Tell shows the clues it found and the hide tool, and nothing else. |

### Diagram labels (`L-DIA-…`)

A simple left-to-right diagram: a large "your device" box, a small "cloud" box, two arrows between them.

| ID | Label | Where |
|---|---|---|
| L-DIA-DEVICE | **Your device** | Big box, left. Sub-label: "Photo stays here" |
| L-DIA-D1 | Your photo | Inside the device box |
| L-DIA-D2 | Its location data | Inside the device box |
| L-DIA-D3 | Reads the clues | Inside, step 1 |
| L-DIA-D4 | Measures the distance | Inside, step 3 |
| L-DIA-D5 | Hides clues, saves a clean copy | Inside, optional |
| L-DIA-CLOUD | **The stranger (cloud)** | Small box, right. Sub-label: "Guesses from words alone" |
| L-DIA-OUT | **Words only** | Arrow device → cloud |
| L-DIA-OUT-EX | house number: 32 · street sign: Třída Tomáše Bati · street sign: REVOLUČNÍ | Small mono text on the arrow. These are real lines sent in the Nov 28 Zlín run (`public/run/nov28/2-sent-lines.jpg`). Use them exactly, or none. |
| L-DIA-NOT | Not sent: the photo · its location · where each word sits in the photo | Struck-through or "×" items under the arrow |
| L-DIA-BACK | **A guess** | Arrow cloud → device |
| L-DIA-FOOT | The cloud never learns how close it got. | Under the diagram |
| L-DIA-ALT | Diagram: your photo and its location stay on your device. Only the words found in it go to a stranger in the cloud, which sends back a guess. Your device measures how close the guess is. | `alt` / `aria-label` for the whole figure |

## Real results

Every number below is from a real run. Keep each caption with its number. Section rule: the date or the test it
came from is always visible (small text is fine).

| ID | Number | Caption | Source |
|---|---|---|---|
| L-RES-H2 | | **Real runs, real numbers** | |
| L-RES-SUB | | Measured on the device, on a public street photo from Zlín, Czechia, and on 22 public photos from 20 countries. | |
| L-RES-1 | **293 m** | How close the cloud stranger got to where the Zlín photo was taken, from the words alone. Measured on the device, Nov 28. | Nov 28 run, `public/run/nov28/1-cloud-293m.jpg`; README |
| L-RES-1-SUB | 157–352 m | Across five online runs on the same photo, Nov 26–28 (246, 157, 352, 337 and 293 m). | README "Measured live" table |
| L-RES-2 | **No guess** | After hiding four clues with grey, the stranger couldn't place the same photo at all. Result: Safe to post. | Nov 28 run, `public/run/nov28/3-safe-to-post.jpg` |
| L-RES-3 | **0** | Network requests while the photo was being read, in all 44 reading runs of our evaluation (22 photos, whole photo and close-ups). | REPORT.md Finding 1 |
| L-RES-4 | **2.9 s** | Typical time to read a whole photo on the device: the median over 22 photos, with the model already loaded. The first photo after the browser starts takes longer (20–29 s in our video takes). | REPORT.md (full-image latency p50); README speed row |
| L-RES-5 | **77%** | Of the street names and house numbers in our door and street photos, read correctly on the device (20 of 26). | REPORT.md criterion 1 |
| L-RES-6 | **166 km** | Offline, a weaker stranger ran on the device instead (text only). It was clearly labelled, and Tell didn't call the photo safe. Nov 28. | Nov 28 run, `public/run/nov28/4-offline-166km.jpg`; README (11–166 km over five offline runs) |

Recommended set if there is room for only three: **L-RES-1 (293 m)**, **L-RES-3 (0)**, **L-RES-2 (No guess)**. They
tell the whole story: a stranger got close, the photo never left, hiding worked.

Honesty line, small, under the results (keep it, it's what makes the numbers credible):

| ID | Copy |
|---|---|
| L-RES-NOTE | Our stranger has no map search, so a real one could do better. Treat a far guess as a good sign, not a guarantee. The full evaluation, failures included, is on GitHub. |

Source for L-RES-NOTE: README "Evaluation" (without Maps grounding, 0 of 12 guesses within 100 m, 4 of 12 within 1 km)
and "Limitations".

Do **not** use: the 2,132 km figure as a "result" (it's a stranger failure; it belongs in `L-VER` only), any iOS
number on the landing page (Simulator only), any number from the dev "recorded results" mode.

## Who it's for

| ID | Copy |
|---|---|
| L-WHO-H2 | **For anyone who posts from home** |
| L-WHO-1-H | **Parents** |
| L-WHO-1-BODY | The first-day-of-school photo by the front door has a house number, a street sign and a school name in it. Check it before the whole class sees it. |
| L-WHO-2-H | **Sellers and renters** |
| L-WHO-2-BODY | A listing photo can show the house number, the view from the window or the shop across the street. Show the room, not the address. |
| L-WHO-3-H | **Anyone posting from home** |
| L-WHO-3-BODY | A balcony, a parcel label, the sign at the corner. If a stranger could find your door from it, Tell will tell you, and help you hide it. |

## FAQ

| ID | Question | Answer |
|---|---|---|
| L-FAQ-1 | **Is my photo uploaded?** | No. Your photo is read by the AI built into your browser, on your device. The only thing that goes online is the short list of words Tell found, like "house number: 32", and you can read every line after the check ("See what was sent"). The photo, its location data and where each word sits in the picture stay on your device. For a photo without location data, nothing goes online at all. |
| L-FAQ-2 | **Why not just remove the location data?** | You should, and Tell's saved copy does that for you. But location data is only half of it. A stranger doesn't need GPS when the house number is on the door and the street sign is behind you. Tell finds what a stranger can read in the picture itself. |
| L-FAQ-3 | **What if my browser has no on-device AI?** | Then Tell stops and tells you, and your photo stays where it is. It never falls back to uploading. Today Tell needs Chrome 139 or newer on a Mac, Windows or Linux computer, with two settings turned on: "Prompt API for Gemini Nano with Multimodal Input" in `chrome://flags`, and "On-device AI" in `chrome://settings/system`. The first time, Tell asks you to download the model. (Brand names are allowed here: people have to find these exact settings.) |
| L-FAQ-4 | **Does Tell show where the stranger thinks I live?** | No, never. The guess is used once, on your device, to measure the distance, and then dropped. Tell shows only how close it got. For a photo without location data, which is probably someone else's, Tell shows the clues and lets you hide them, but no distance and no place. |
| L-FAQ-5 | **If the stranger guesses wrong, am I safe?** | Not necessarily. Our stranger doesn't search maps, so a determined person could do better. That's why "Safe to post" needs more than a wrong guess: your device must also find no strong clue left in the photo, and it must have measured the result, so a photo without location data is never called safe. And Tell reads words and signs. Faces, a famous view or your caption can still give a place away. |
| L-FAQ-6 | **Does it work offline?** | Reading does, because it runs on your device. The stranger test needs the internet. When the cloud can't be reached, a smaller stranger runs on your device instead; it knows far less about the world, so Tell labels it and asks you to check again online before calling anything safe. |
| L-FAQ-7 | **Does it work on my phone?** | Not in a mobile browser yet: phone browsers don't have the built-in AI Tell needs. An iPhone version of the same idea, which reads photos with the phone's own built-in model, is built and in testing. |

`L-FAQ-7` is honest as of Nov 28 (iOS verified in the Simulator only). If the physical-iPhone test passes before
submission, keep "in testing"; don't say "available" until it is in people's hands.

## Footer

| ID | Copy |
|---|---|
| L-FOOT-OSS | Tell is open source. Read the code, check the claims. |
| L-FOOT-GH | GitHub · github.com/Jasekeee/tell (link: https://github.com/Jasekeee/tell) |
| L-FOOT-LIC | Apache-2.0 |
| L-FOOT-BUILT | Built with Firebase AI Logic |
| L-FOOT-CREDIT | Sample photo: “Zlín, třída Tomáše Bati, název ulice a orientační číslo” by ŠJů, CC BY 4.0, Wikimedia Commons. |
| L-FOOT-HACK | Made for #BuildHybridAI, 2026. |

The GitHub link 404s until the repo is made public (owner, Nov 30). Don't remove it; it is correct once public.

## Meta and social

| ID | Field | Copy | Length |
|---|---|---|---|
| M-TITLE | `<title>` | Tell · See how close a stranger could get | 41 |
| M-DESC | `meta description` | Before you post a photo, see how close a stranger could get to where it was taken, and hide what gives it away. Your photo never leaves your device. | 148 |
| M-OG-TITLE | `og:title`, `twitter:title` | See how close a stranger could get before you post | 50 |
| M-OG-DESC | `og:description`, `twitter:description` | Tell reads your photo on your device, sends only the words it found to a stranger in the cloud, and measures how close its guess got. The photo never leaves. | 157 |
| M-OG-IMG-H | og:image, large text | See how close a stranger could get. | |
| M-OG-IMG-S | og:image, small text | Your photo never leaves your device. | |
| M-OG-IMG-W | og:image, wordmark | Tell | |
| M-OG-IMG-VIS | og:image, visual | The ring map at a mid-zoom, with the ▲ marker. No real distance number on the image (a number without its caption would break our number rule). | |
| M-OG-IMG-ALT | `og:image:alt` | Tell: a ring map closing in on a front door, with the words "See how close a stranger could get." | |
| M-APP-NAME | `application-name`, PWA name | Tell | |

The current `index.html` title is "Tell: see how close a stranger could get". `M-TITLE` uses a middle dot so the brand
reads as a name, not a sentence start. Either is fine; don't use both.

---

# Part 2: App microcopy

> Current text is quoted exactly from `src/app/TellApp.tsx` (Nov 28, commit `e6be537`), or from the file named in the
> row. `{n}`, `{d}` and `{t}` stand for values the app computes at runtime (clue count, measured distance, time). **"Keep"
> means the current text is right; don't touch it.** Rows marked **⚠ RENAME** change an accessible name or heading that a
> script or a doc depends on; update the listed file in the same commit, or don't apply the row.
>
> **Locked names** (used by `video/record-web.mjs`, `ios/TellUITests`, README, Devpost): `Tell, start again`,
> `Choose a photo`, `Try a sample photo`, `Hide {n} clue(s)`, `… and check again`, `See what was sent`, `Back`,
> `Hide more`, `Save cleaned photo`, and the After headings `Safe to post`, `Clues still readable`, `Still close`,
> `Check again online`. Also quoted verbatim in README/Devpost: "The cloud couldn’t be reached, so this stranger ran on
> your device", "We won’t upload your photo", "The stranger thought… Its own claim, not trusted." Every row below keeps
> these unless flagged.
>
> iOS (`ios/Tell/UI/`) should use the same text where the screen exists. Where iOS says "phone" the web says "device".

## The two ideas every screen must carry

| Idea | Where it is said | Words |
|---|---|---|
| **Your photo never leaves this device.** | Header pill, welcome, reading, Proof | "Photo stays on this device" (pill) · "Your photo is read on this device. It never leaves." (welcome) · "Your photo stays here." (reading) · "Stayed on this device" (Proof) |
| **The device verifies the cloud.** | Result, After, Proof | "…measured on this device" right under every distance · Proof heading "What the stranger said, and what your device measured" · "Its own claim, not trusted." next to the stranger's claim |

## Header (all screens)

| ID | Current | Proposed | Why |
|---|---|---|---|
| A-BAR-HOME | aria-label "Tell, start again" | Keep | Locked. |
| A-BAR-PILL-DEVICE | "Photo read on this device" | **"Photo stays on this device"** | States the promise, not the process. "Read" is true but you have to think about what it implies. |
| A-BAR-PILL-CLOUD | "Stranger test: text only" | **"Cloud sees words only"** | On the first screen nobody knows what a "stranger test" is yet. This says what the cloud gets in three words. |
| A-BAR-DEV | "Dev: recorded results" / "Dev: stand-in reader" | Keep | Dev only, stripped from production. |

## Welcome

| ID | Current | Proposed | Why |
|---|---|---|---|
| A-WEL-NOMODEL-BAR | "This browser has no on-device model, so Tell can’t read photos here (it never uploads them instead)." | **"This browser has no built-in AI, so Tell can’t read photos here. It won’t upload them instead."** | "On-device model" is our word; "built-in AI" is the visitor's. The brackets hid the most important half. |
| A-WEL-NOMODEL-LINK | "See how to turn it on, and what a check looks like" | Keep | Clear and does two jobs. |
| A-WEL-H1 | "See how close a stranger could get before you post." | Keep | Product promise; matches `L-HERO-H1`. (`h1.h1` is also a script selector.) |
| A-WEL-FOR | "For parents, sellers and anyone who posts from home." | Keep | |
| A-WEL-LEDE | "Tell finds the house numbers, street signs and school names in your photo, right on this device. Then a stranger in the cloud tries to find the place from those words alone." | **"Tell finds the house numbers, street signs and school names in your photo, right on this device. A stranger in the cloud then tries to find the place from those words alone, and your device measures how close it got."** | The current lede stops before the payoff. The third beat (your device measures) is the idea that makes Tell different. |
| A-WEL-CTA-1 | "Choose a photo" | Keep. *Optional* ⚠ RENAME to "Check a photo" (matches `L-HERO-CTA-1`) only together with `video/record-web.mjs` line 177 (`/Choose a photo/`); iOS also uses it (`ios/TellUITests/ScreensUITests.swift:117`, `video/sim-driver/RecUITests/RecUITests.swift:36`), so rename the web only. | "Check" names the outcome, but it isn't worth breaking a recording script the day before the freeze. |
| A-WEL-CTA-2 | "Try a sample photo" | Keep | Locked. |
| A-WEL-TRUST-1 | "Your photo is read here and never uploaded." | **"Your photo is read on this device. It never leaves."** | "Here" is vague on a web page (here = the website?). "Never leaves" is stronger and simpler than "never uploaded". |
| A-WEL-TRUST-2 | "Only the words it found go to the cloud, and you can read exactly what was sent." | Keep | |
| A-WEL-TRUST-3 | "The distance is measured on this device. The cloud never learns how close it got." | Keep | This is "the device verifies the cloud" in plain words. |
| A-WEL-RING-CAP | "From a few words in a photo, a stranger can go from a whole country to one front door. Each ring is ten times closer." | Keep | |
| A-WEL-SAMPLE-DOOR | title "First day of school"; blurb "A front door, a house number, a school bag. Tap to check it." (`samples.ts`) | Title keep. Blurb: **"A front door, a house number, a school bag. No location data, so you’ll see the clues but no distance."** | Judges otherwise wonder why this sample shows no number. It also teaches the no-GPS rule before anyone hits it. "Tap" is wrong on desktop. |
| A-WEL-SAMPLE-CAP | "“Try a sample photo” uses a real public street photo from Zlín, Czechia, whose camera location is known, so you see a measured distance." | Keep | |
| A-WEL-SAMPLE-ZLIN | title "Street corner, Zlín"; blurb "A real public photo with a known camera location." | Keep | |
| A-WEL-DROP | (drag-and-drop has no visible text) | Add overlay text while dragging: **"Drop to check it. It stays on this device."** | Dropping a file onto a website feels like uploading. Say it isn't, at that exact moment. |

## Reading

| ID | Current | Proposed | Why |
|---|---|---|---|
| A-READ-H-1 | "Reading your photo on this device" | Keep | |
| A-READ-LEDE-1 | "Nothing is uploaded. Only the words found here go to the stranger test." | **"Your photo stays here. Only the words Tell finds will go to the stranger."** | Positive and concrete. "Stranger test" is a process; "the stranger" is a character people follow. |
| A-READ-H-2 | "Checking again with the hidden parts" | **"Checking the photo as you’ll post it"** | Says why the re-check matters. |
| A-READ-LEDE-2 | "The same reader looks at the photo as it will be posted." | **"Tell reads it again on this device and asks the stranger again."** | The current line repeats the heading; this one says both steps. |
| A-READ-STEP-FULL | "Reading the whole photo" (`engine.ts`) | Keep | |
| A-READ-STEP-TILES | "Looking closer at 4 parts" + " ({done} of 4)" | Keep | |
| A-READ-STEP-A1 | "Stranger test" | Keep | Also the Proof ledger's row name; short is right there. |
| A-READ-STEP-A2 | "Stranger test with the closer look" / "Stranger test with {n} new clue(s)" | Keep | |
| A-READ-STEP-A2-SKIP | "The closer look found nothing new" | Keep | |
| A-READ-WHERE-DEV | "On this device" | Keep | |
| A-READ-WHERE-LOCAL | "On this device: the cloud didn’t answer, so the SDK switched to Gemini Nano (text only)" | **"On this device: the cloud didn’t answer, so a smaller stranger ran here (words only)"** | No brand, no "SDK". The model name is still in the Proof ledger. |
| A-READ-WHERE-OFFLINE | "No connection: the SDK will run it on this device instead (text only)" | **"No connection: it will run on this device instead (words only)"** | Same. |
| A-READ-WHERE-CLOUD | "Cloud, text only: {n} lines of text" (note from `engine.ts`) | **"Cloud, words only: {n} lines"** | "Text only… lines of text" says "text" twice. "Words only" matches the header pill. |
| A-READ-T | "Skipped" / "Stopped" / "{t} s" | Keep | |
| A-READ-FOUND | "Found so far" / "Looking for clues…" | Keep | |

## Result

### Clue list

| ID | Current | Proposed | Why |
|---|---|---|---|
| A-RES-CLUES-H | "What gives it away" / "No strong clues found" | Keep | |
| A-RES-LOW-H | "Also noticed, low risk on its own" | Keep | |
| A-RES-RISK-TAG | "Gives it away" | Keep | |
| A-RES-TYPES | `clueview.ts`: "House number", "Street sign", "School name", "Landmark", "Number plate", "Building", "Window view"… | Keep | Plain nouns. |
| A-RES-WHY | `clueview.ts`: "Narrows a street down to one door", "Names the street", "Names a school, and schools are easy to look up"… | Keep | Each says what a stranger does with it. These are some of the best lines in the app. |
| A-RES-WHY-COORDS | "Map coordinates printed on the photo: they point at the exact place. Kept on this device, never sent to the stranger" | Keep | |

### Verdict (the number). Every figure here is measured on the device.

| ID | Current | Proposed | Why |
|---|---|---|---|
| A-RES-V-DIST-PRE | "The stranger’s best guess landed" | Keep | |
| A-RES-V-DIST-NUM | "{d}" + unit | Keep | Real measured value. |
| A-RES-V-DIST-POST | "from where this photo was taken, measured on this device." | Keep. Designer: give "measured on this device" the device icon or the safe colour, so it reads as a stamp. | This half-line is the whole "device verifies the cloud" idea. Make it visible, not longer. |
| A-RES-V-FAR-WARN | "The stranger was wrong this time, but {n} clues can still be read, and a stranger with better tools could use them." | Keep | Honest about the stranger's limits. |
| A-RES-V-NOGUESS | pre "The stranger couldn’t place this photo" · big "No guess" · post "From the words found in it, the stranger couldn’t make any guess at where it was taken." | Keep | |
| A-RES-V-NOGPS-PRE | "Tell can’t measure this photo: it has no location data to check the stranger’s guess against. On this device it found" | **"On this device, Tell found"** | The current pre-line is 25 words before the number. Lead with what we know; move "can't measure" below. |
| A-RES-V-NOGPS-NUM | "{n} clues" / "No strong clues" | Keep | |
| A-RES-V-NOGPS-POST | "that a stranger can read and look up. Tell never shows where the stranger thinks it is." | **"that a stranger can read and look up."** then a separate line, `A-RES-V-NOGPS-CANT` | |
| A-RES-V-NOGPS-CANT | (new) | **"Can’t measure: this photo has no location data, so Tell can’t check how close a stranger could get. It never shows where the stranger thinks it is."** | Make "can’t measure" a clear, labelled state (small badge + sentence), not a clause inside a sentence. |

### No location data: nothing is sent (`A-NOGPS-SKIP`, live)

> **Live since `6656240`** (Nov 28): a photo **without location data skips the stranger test** (`attack.skipped =
> 'no_gps'`). Nothing leaves the device; Tell shows the on-device clues and "Can't measure", and such a photo is never
> "Safe to post" (`safeToPost` needs a measured result). These rows replace the no-GPS verdict rows above
> (`A-RES-V-NOGPS-*`), the cloud strip (`A-RES-STRIP-CLOUD`) and the door-sample blurb (`A-WEL-SAMPLE-DOOR`) for such
> photos. The engine's step note already uses `A-NOGPS-SKIP` word for word.

| ID | Where | Copy | Why |
|---|---|---|---|
| A-NOGPS-SKIP | Result, main line under the clue count (replaces `A-RES-V-NOGPS-CANT`) | **"No location data, so nothing was sent and nothing could be measured."** | One sentence that says both facts: no network, no number. |
| A-NOGPS-SKIP-BADGE | Small badge next to the clue count | **"Can’t measure"** | Same badge the app already uses. |
| A-NOGPS-SKIP-BODY | Under the line, muted | **"Tell checks a stranger’s guess against the photo’s own location. Without it there’s nothing to check, so it doesn’t ask. You can still hide what it found."** | Explains *why* without saying "anti-doxxing". |
| A-NOGPS-SKIP-STRIP | Result strip (replaces `A-RES-STRIP-CLOUD`) | **"Nothing was sent. The photo, its clues and everything else stayed on this device."** | Device icon, not cloud icon. |
| A-NOGPS-SKIP-STEP | Reading step note for the stranger test, status Skipped | Keep what `engine.ts` L377 now says: **"No location data, so nothing was sent and nothing could be measured"** (time column: "Skipped") | Same words as `A-NOGPS-SKIP`, so the step, the result and the Proof page agree. |
| A-NOGPS-SKIP-PROOF-SENT | Proof, under "Sent to the cloud" | **"Nothing. This photo has no location data, so Tell didn’t ask the stranger."** | Replaces the "{n} lines of text, exactly as sent" line. Hide the "What the stranger said…" block, or show `A-NOGPS-SKIP-PROOF-BACK`. |
| A-NOGPS-SKIP-PROOF-BACK | Proof, "What the stranger said, and what your device measured" | **"Not asked: no location data, so there was nothing to measure."** | Keeps the section honest if it stays visible. |
| A-NOGPS-SKIP-PROOF-KEPT | Proof, "Stayed on this device" list, extra item | **"The clues Tell found: {n} lines of text, never sent"** | Makes the zero-send visible as a positive. |
| A-NOGPS-SKIP-AFTER-H | After, re-check of a photo without location data, no strong clue left (heading) | **"Can’t measure"** | It can never be "Safe to post" now. ⚠ **Bug to fix in `TellApp.tsx` (After heading/body chain, ~L747–L759):** this case falls through to the heading "Clues still readable" and the body "The guess still lands close by. Try hiding a little more.", which are both false: there are no clues left and there was no guess. Add a branch for `after.attack.skipped === 'no_gps'` before the `isFar` fallback. "Can’t measure" isn't a locked heading; the recording script doesn't use this photo. |
| A-NOGPS-SKIP-AFTER-B | Same, body | **"Your device can’t read any strong clue now. Without location data Tell can’t measure how close a stranger could get, so it won’t say “Safe to post”. Nothing was sent. Faces, a well-known view or your caption can still give a place away."** | Explains why there's no green result, and keeps the caveat. |
| A-NOGPS-SKIP-AFTER-CTA | Same, primary action | **"Save with these parts hidden"** (existing Fix text) instead of "Check again" | Checking again can't change anything without location data. Keep "Hide more" and "See what was sent" as secondary. |
| A-NOGPS-SKIP-AFTER-CLUES | Same photo, strong clues still left | Keep the existing "Clues still readable" + "{n} clues can still be read. Hide a little more around them." | That case is still true. |
| A-NOGPS-SKIP-SAMPLE | Welcome, "First day of school" card blurb (replaces `A-WEL-SAMPLE-DOOR` blurb) | **"A front door, a house number, a school bag. No location data, so nothing is sent: you’ll see the clues but no distance."** | Teaches the rule before anyone hits it. |

| A-RES-RING-LABEL | `RingMap.tsx`: "The stranger’s best guess is {spoken} from where the photo was taken." | Keep | |
| A-RES-RING-CAP | "▲ is where the photo was taken, from its own location data. This is a distance scale, not a map, so no map service learns where you were." | Keep | |

**Risk levels.** The product never shows a level as the result; it shows the measured distance. The level names
(`LEVEL_NAME`: Door, Street, District, City, Region, Country, "No idea") appear only on the ring and on the Proof page,
always next to the measured distance. Keep them as they are. For the ring's tick labels use exactly: **Door · Street ·
District · City · Region · Country**. Don't add colour words like "High risk"; the distance and "Gives it away" already
say it.

### Notices and actions

| ID | Current | Proposed | Why |
|---|---|---|---|
| A-RES-LOCAL-B | "The cloud couldn’t be reached, so this stranger ran on your device." / "The cloud didn’t answer, so this stranger ran on your device." | Keep | Quoted in README and Devpost. |
| A-RES-LOCAL-BODY | "Firebase AI Logic’s hybrid mode switched the text-only test to Gemini Nano. It knows far less about the world than the cloud stranger, so treat this as a weaker test and check again when you’re online." | **"A smaller model built into your browser ran the same words-only test. It knows far less about the world than the cloud stranger, so treat this as a weaker test and check again when you’re online."** | Brand-free. The technical names stay where judges look for them: the Proof ledger (`on_device`, model column) and the README. |
| A-RES-CTA-HIDE | "Hide {n} clue(s)" | Keep | Locked. |
| A-RES-CTA-PROOF | "See what was sent" | Keep | Locked, and it's the right promise. |
| A-RES-STRIP-CLOUD | "Sent to the stranger: {n} lines of text. Photo and location: not sent." | Keep | |
| A-RES-STRIP-LOCAL-0 | "The stranger ran on this device: nothing was sent." | Keep | |
| A-RES-STRIP-LOCAL-N | "The stranger answered on this device. At most {n} lines of text reached the cloud first. Photo and location: not sent." | Keep | |
| A-RES-MAPS | `MapsSources.tsx` ("The stranger looked places up with Google Maps…") | Keep, untouched | Required attribution wording; Maps is off on the free tier anyway. |

## Fix (hide), including the brush

| ID | Current | Proposed | Why |
|---|---|---|---|
| A-FIX-H | "Hide what gives it away" | Keep | |
| A-FIX-LEDE | "Then Tell reads the photo again and reruns the stranger test, so you see the real difference." | **"Then Tell reads it again and asks the stranger again, so you see the real difference."** | "Reruns the stranger test" is process talk. |
| A-FIX-PHOTO-CAP | "Tap any square to hide or show it. Hidden parts are filled with flat grey, so no colour or texture is left to recognise." | **"Brush over anything Tell missed. Hidden parts are filled with flat grey, so no colour or texture is left to recognise."** | For the new brush tool. Keep the grey explanation: it answers "why not blur?". If the square grid stays, add: "Click a grey square to show it again." |
| A-FIX-BRUSH | (new) tool button | **"Brush"** · aria-label **"Brush over the photo to hide more"** · tooltip **"Brush over anything Tell missed"** | |
| A-FIX-BRUSH-SIZE | (new) | **"Brush size"** · options **"Small"**, **"Large"** | Words, not pixel numbers. |
| A-FIX-UNDO | (new) | **"Undo"** · aria-label **"Undo the last change"** · tooltip **"Undo (⌘Z / Ctrl+Z)"** | "Last change", not "last stroke": undo also covers clue checkboxes if they share the history. |
| A-FIX-UNDO-EMPTY | (new) | Disabled button, no extra text | |
| A-FIX-SR-BRUSHED | (new) live-region message after each stroke | **"Part of the photo hidden."** / after undo **"Undone."** | Screen readers get feedback without numbers. |
| A-FIX-LIST-EMPTY | "No strong clues were found. You can still hide parts of the photo by tapping it." | **"No strong clues were found. You can still brush over anything you’d rather hide."** | Points at the brush. |
| A-FIX-CTA-CHECK | "Hide the grey areas and check again" | **"Hide and check again"** | Same meaning, half the words. Still matches the script's `/and check again/`, so no script change. |
| A-FIX-CTA-SAVE | "Save with these parts hidden" | Keep | |
| A-FIX-CLEAR | "Show everything" | Keep | Clear and reversible-sounding. |
| A-FIX-LIMIT-CAP | "The stranger test is at today’s free limit, so this can’t be checked again until tomorrow. Saving still removes the location data." | Keep | |

## After (re-check)

| ID | Current | Proposed | Why |
|---|---|---|---|
| A-AFT-LIST-H | "After hiding" | Keep | |
| A-AFT-TAGS | "Still readable" / "Gone" | Keep | |
| A-AFT-V-DIST | "Now the stranger’s best guess lands" · {d} · "from where this photo was taken, measured on this device. It was {d0}." | Keep | |
| A-AFT-V-NOGUESS | "Now the stranger can’t place it at all" · "No guess" · "From the words left in it, the stranger couldn’t make any guess at where it was taken. Before, its guess landed {d0} away." | Keep | |
| A-AFT-V-NOGPS | "After hiding, the reader on this device can still see" · "No clues left" / "{n} clues" | Keep | |
| A-AFT-RING-CAP | "The dashed ring is where the stranger’s guess landed before: {d0}. Now it has no guess, so the circle covers everything." | Keep | |
| A-AFT-H-SAFE | "Safe to post" | Keep | Locked. |
| A-AFT-B-SAFE | "Judged from the words in the photo. Faces, a well-known view or your caption can still give a place away." | **"Your device found no strong clue left to read. Tell checks words and signs only: faces, a well-known view or your caption can still give a place away."** | Says *who* judged it (the device) before the caveat, so "Safe to post" reads as a measurement, not an opinion. |
| A-AFT-H-COORDS | "Coordinates still readable" | Keep | |
| A-AFT-B-COORDS | "Numbers that read like map coordinates are still visible. They were kept on this device, but anyone who sees the photo can read them. Hide them too." | Keep | |
| A-AFT-H-PARTIAL | "Couldn’t read all of it" | Keep | |
| A-AFT-B-PARTIAL | "The closer look at the four parts failed this time, so Tell can’t call it safe. Check again." | Keep | |
| A-AFT-H-LOCAL | "Check again online" | Keep | Locked. |
| A-AFT-B-LOCAL | "Nothing strong is left on the device, but only the weaker on-device stranger tried. Check again online before you post." | Keep | |
| A-AFT-H-CLUES | "Clues still readable" | Keep | Locked. |
| A-AFT-B-CLUES | "{n} clues can still be read. Hide a little more around them." | Keep | |
| A-AFT-H-CLOSE | "Still close" | Keep | Locked. |
| A-AFT-B-CLOSE | "The guess still lands close by. Try hiding a little more." | Keep | |
| A-AFT-CTA-SAVE | "Save cleaned photo" | Keep | Locked. |
| A-AFT-CTA-MORE | "Hide more" | Keep | Locked. |
| A-AFT-CTA-PROOF | "See what was sent" | Keep | Locked. |
| A-AFT-CTA-ANYWAY | "Save it anyway" | Keep | |
| A-AFT-SAVED | "Saved. The saved copy has the hidden parts filled with grey and all its location data removed." | Keep | |
| A-AFT-NEW | "Check another photo" | Keep | |

## Proof ("See what was sent")

| ID | Current | Proposed | Why |
|---|---|---|---|
| A-PRF-BACK | "Back" | Keep | Locked. |
| A-PRF-EYEBROW | (none) | **"What was sent"** (small label above the big zero) | Ties the page to the button that opened it. |
| A-PRF-ZERO-H | "{n} network requests while reading your photo" | Keep | The big 0 is the strongest proof on the page. |
| A-PRF-ZERO-LEDE | "Counted by Tell’s request monitor over {t} of reading on this device. Requests that carried any image data: 0." | Keep | |
| A-PRF-ZERO-CAP | "Counted: fetch, XHR, beacon and WebSocket calls from this page. The stranger test’s own text-only request can run at the same time; it is not part of reading and is listed in full below." | Keep | Technical on purpose: this page is for people who want to check. |
| A-PRF-KEPT-H | "Stayed on this device" | Keep | |
| A-PRF-KEPT-ITEMS | "The photo itself, {w} × {h} pixels" · "Its location data (GPS), used only to measure the distance" · "The distance, {d}, measured here" · "Where the stranger guessed: used once to measure the distance, then dropped. Never shown, never stored." | Keep | |
| A-PRF-SENT-H | "Sent to the cloud" | Keep | |
| A-PRF-SENT-CLOUD | "{n} lines of text, exactly as sent. The numbers match the clues on the result screen:" | Keep | |
| A-PRF-SENT-LOCAL-0 | "Nothing in the last check. The cloud couldn’t be reached, so Firebase AI Logic’s hybrid mode ran the stranger test on this device. These {n} lines of text stayed here:" | **"Nothing, in the last check. The cloud couldn’t be reached, so the stranger test ran on this device, on your browser’s built-in AI. These {n} lines of text stayed here:"** | Brand-free; the ledger below still shows `on_device` and the model. |
| A-PRF-SENT-LOCAL-N | "The cloud didn’t answer (for example a daily limit or a refused security check), so Firebase AI Logic’s hybrid mode ran the stranger test on this device. These {n} lines of text may have reached the cloud first, and nothing else:" | **"The cloud didn’t answer (for example a daily limit or a refused security check), so the stranger test ran on this device, on your browser’s built-in AI. These {n} lines of text may have reached the cloud first, and nothing else:"** | Same. |
| A-PRF-BACK-H | "What came back" | **"What the stranger said, and what your device measured"** | This block is where the device grades the cloud. The heading should say so; today it reads like a log. |
| A-PRF-CLAIM | "The stranger thought: {level} level, within about {r}. Its own claim, not trusted." | Keep | Quoted in README/Devpost. |
| A-PRF-CLAIM-CONTRA | "Its level and its radius don’t even agree, which is why Tell doesn’t trust either." | Keep | |
| A-PRF-MEASURED | "Measured on this device: {d} from the real place ({level} level). This is what Tell shows you." | Keep | |
| A-PRF-NOGPS | "Not checked: this photo has no location data, so Tell doesn’t show a level or distance for it." | Keep | |
| A-PRF-RAW-1 | "Show the full request text" | Keep | |
| A-PRF-RAW-2 | "Show the raw request body, as captured leaving the page" | Keep | |
| A-PRF-TELEMETRY | "After each check Tell saves one anonymous count to help improve it: …" | Keep | |
| A-PRF-LEDGER-H | "Every step, and where it ran" | Keep | |
| A-PRF-LEDGER-COL | "Step" · "Where it ran (reported by the SDK)" · "Model" · "Time" | Keep | The one place where model names ("Gemini Nano (in Chrome)") and `on_device`/`in_cloud` are shown verbatim. It's evidence, so it stays technical. |
| A-PRF-REQS | "Every request this page made during the checks ({n})" · part "Stranger test" / "Reading (should never happen)" | Keep | "(should never happen)" is the most convincing three words on the page. |

## States

### No on-device model (the refusal). Most judges without the setup see this page first.

| ID | Current | Proposed | Why |
|---|---|---|---|
| A-NOM-H | "This browser can’t read photos on the device" | Keep | |
| A-NOM-LEDE | "Tell only reads photos on your device, so we stopped. We won’t upload your photo." | Keep | The refusal, quoted in README/Devpost. Don't soften it. |
| A-NOM-REFUSAL-ERR | `extract.ts` `REFUSAL`: "No on-device model is available, so we stopped. We won't upload your photo." (shown as "Details: …") | Keep. If anyone edits it, it must still contain "won't upload": `TellApp.tsx` routes errors to this screen with `/won't upload/i`. | |
| A-NOM-STEPS | "Use Chrome 139 or newer on a Mac, Windows or Linux computer." · "Open chrome://flags, turn on “Prompt API for Gemini Nano with Multimodal Input”, and restart Chrome." · "In chrome://settings/system, turn on “On-device AI”." | Keep | The allowed brand exception: people must find these exact settings. |
| A-NOM-STEPS-INTRO | (none) | **"To turn it on:"** above the list | The numbered list starts without saying what it's for. |
| A-NOM-CTA | "Try again" / "Back to start" | Keep | |
| A-NOM-RR-H | "What a check looks like" | Keep | |
| A-NOM-RR-CAP | "Screenshots of real runs on Nov 28, 2026 (the Zlín sample) in Chrome with Gemini Nano. Nothing is being computed here. Click a screenshot to open it full size." | **"Screenshots of real runs on Nov 28, 2026, on the Zlín sample. Nothing is running on this page. Click a screenshot to see it full size."** | Brand-free; "nothing is running" is plainer than "being computed". |
| A-NOM-RR-1 | "1. Gemini Nano read the photo on this device. A cloud stranger got only the words, and its guess landed 293 m away, measured on the device." | **"1. The photo was read on this device. A stranger in the cloud got only the words, and its guess landed 293 m away, measured on the device."** | Brand-free. Number unchanged (Nov 28 run). |
| A-NOM-RR-2 | "2. Proof: the exact lines of text sent to the cloud, numbered like the clues on the photo. 0 network requests while reading." | Keep | |
| A-NOM-RR-3 | "3. After hiding the clues with flat grey, the stranger couldn’t guess at all: Safe to post, and the cleaned copy is saved without location data." | Keep | |
| A-NOM-RR-4 | "4. Offline, Firebase AI Logic’s hybrid mode ran the text-only stranger on Gemini Nano: weaker (166 km off), clearly labelled, nothing sent." | **"4. Offline, a smaller stranger ran on the device instead, from the same words: weaker (166 km off), clearly labelled, nothing sent."** | Brand-free. Number unchanged (Nov 28 run). |
| A-NOM-RR-BUILT | (none) | **"Built with Firebase AI Logic: the reading runs on the device, the stranger in the cloud. How it works →"** (link to GitHub) | Most judges see only this page. One footer-style line (the allowed exception) tells them where the hybrid part is, without brand names in the captions. Replaces "How it works (GitHub)". |
| A-NOM-RR-LINKS | "Watch the demo video" · "How it works (GitHub)" | "Watch the demo video" keep; "How it works (GitHub)" → folded into `A-NOM-RR-BUILT` | |

### Model downloading

| ID | Current | Proposed | Why |
|---|---|---|---|
| A-DL-H-0 | "Get the photo reader first" | Keep | |
| A-DL-H-1 | "Getting the photo reader ready" | Keep | |
| A-DL-LEDE | "A one-time download of Gemini Nano into Chrome, so photos can be read on this device. Your photo waits here and isn’t uploaded." | **"Your browser needs to download its built-in AI once, so photos can be read on this device. Your photo waits here and isn’t uploaded."** | Brand-free. |
| A-DL-CTA | "Download the reader" / "Not now" | Keep | |
| A-DL-PROGRESS | "{p}% · this can take a few minutes on the first run." | **"{p}% · The first download can take a while. Keep this tab open."** | "A few minutes" isn't something we measured; the eval profile's first download took about 1.5 hours (CLAUDE.md). Don't promise a time. |
| A-DL-ALREADY | "Chrome is already downloading it. Press the button to follow along." | **"Your browser is already downloading it. Press the button to follow along."** | Brand-free. |

### Daily limit

| ID | Current | Proposed | Why |
|---|---|---|---|
| A-LIM-H | "Daily limit reached" | Keep | |
| A-LIM-LEDE | "Today’s free stranger tests are used up. Try again tomorrow. The clues were already found on your device, so you can hide them now." | Keep | Calm, and it keeps the useful half of the product working. |
| A-LIM-FOUND-H | "Found on this device" | Keep | |
| A-LIM-CTA | "Hide the clues we found" / "Back to start" | Keep | |

### Offline

| ID | Current | Proposed | Why |
|---|---|---|---|
| A-OFF-H | "You’re offline" | Keep | |
| A-OFF-LEDE | "Reading works on this device, but the stranger test needs a connection." | Keep | |
| A-OFF-FOUND-H | "Found on this device, without the internet" | Keep | Quietly proves the photo never needed the network. |
| A-OFF-CTA | "Try again" / "Hide the clues we found" | Keep | |

### Security check refused (App Check)

| ID | Current | Proposed | Why |
|---|---|---|---|
| A-VER-H | "The stranger test couldn’t start" | Keep | |
| A-VER-LEDE | "Google’s security check didn’t accept this browser for the cloud step, so no text was sent. Reading still works on this device. Reload the page and try once more." | **"The cloud’s security check didn’t accept this browser, so no text was sent. Reading still works on this device. Reload the page and try once more."** | Brand-free; same facts. |
| A-VER-CTA | "Reload and try again" / "Hide the clues we found" | Keep | |

### Error

| ID | Current | Proposed | Why |
|---|---|---|---|
| A-ERR-H | "That didn’t work" | Keep | |
| A-ERR-LEDE | "{message} Nothing was uploaded." (fallback "Something went wrong.") | Keep | Every error ends with the reassurance. |
| A-ERR-FILE | "This browser can’t open “{name}”. Save it as a JPEG and try again." | Keep | |
| A-ERR-READ | `extract.ts`: "On-device extraction failed: {msg}. Nothing was uploaded." | **"Reading on this device failed: {msg}. Nothing was uploaded."** | "Extraction" is engineering vocabulary. |
| A-ERR-SOURCE | "Unexpected inferenceSource "{x}". Result discarded." (`engine.ts`, `extract.ts`) | Keep | Should never be seen. If it is, the technical words are the evidence. |
| A-ERR-FORMAT | "The stranger test answered in an unexpected format ({detail})." | Keep | |

## Rename summary

| Row | Change | Must update in the same commit |
|---|---|---|
| A-WEL-CTA-1 (optional) | "Choose a photo" → "Check a photo" (web only) | `video/record-web.mjs` line 177. Leave iOS as is: its UI tests and the Simulator recording driver tap "Choose a photo". |
| A-FIX-CTA-CHECK | "Hide the grey areas and check again" → "Hide and check again" | Nothing: the script matches `/and check again/`. iOS already says "Hide {n} parts and check again" (`ResultScreens.swift:274`); fine as is. |
| A-PRF-BACK-H | "What came back" → "What the stranger said, and what your device measured" | No test depends on it. iOS has the same heading (`ProofAndStates.swift:119`); change both for parity. |
| A-BAR-PILL-* | header pill texts | Nothing found that depends on them. Retake any screenshot used in docs only if convenient. |

No other accessible name changes.
