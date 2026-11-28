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
| L-PRIV-4-BODY | Tell never shows where the stranger guessed. A photo without location data (probably not yours) gets the clue list and the hide tool, but no distance and no place. |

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
| L-FAQ-1 | **Is my photo uploaded?** | No. Your photo is read by the AI built into your browser, on your device. The only thing that goes online is the short list of words Tell found, like "house number: 32", and you can read every line after the check ("See what was sent"). The photo, its location data and where each word sits in the picture stay on your device. |
| L-FAQ-2 | **Why not just remove the location data?** | You should, and Tell's saved copy does that for you. But location data is only half of it. A stranger doesn't need GPS when the house number is on the door and the street sign is behind you. Tell finds what a stranger can read in the picture itself. |
| L-FAQ-3 | **What if my browser has no on-device AI?** | Then Tell stops and tells you, and your photo stays where it is. It never falls back to uploading. Today Tell needs Chrome 139 or newer on a Mac, Windows or Linux computer, with two settings turned on: "Prompt API for Gemini Nano with Multimodal Input" in `chrome://flags`, and "On-device AI" in `chrome://settings/system`. The first time, Tell asks you to download the model. (Brand names are allowed here: people have to find these exact settings.) |
| L-FAQ-4 | **Does Tell show where the stranger thinks I live?** | No, never. The guess is used once, on your device, to measure the distance, and then dropped. Tell shows only how close it got. For a photo without location data, which is probably someone else's, Tell shows the clues and lets you hide them, but no distance and no place. |
| L-FAQ-5 | **If the stranger guesses wrong, am I safe?** | Not necessarily. Our stranger doesn't search maps, so a determined person could do better. That's why "Safe to post" needs more than a wrong guess: your device must also find no strong clue left in the photo. And Tell reads words and signs. Faces, a famous view or your caption can still give a place away. |
| L-FAQ-6 | **Does it work offline?** | Reading does, because it runs on your device. The stranger test needs the internet. When the cloud can't be reached, a smaller stranger runs on your device instead; it knows far less about the world, so Tell labels it and asks you to check again online before calling anything safe. |
| L-FAQ-7 | **Does it work on my phone?** | Not in a mobile browser yet: phone browsers don't have the built-in AI Tell needs. An iPhone app with the same check is built and in testing. |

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
