# Tell

Before you post a photo, Tell shows how close a stranger could get to where it was taken, and helps
you fix it. The photo never leaves the device.

Built for #BuildHybridAI with **Firebase AI Logic hybrid inference**:

| Step | Where | What |
| --- | --- | --- |
| 1. Read the photo | **On device**: Gemini Nano in Chrome, `InferenceMode.ONLY_ON_DEVICE` | House numbers, street signs, school names, shop signs, as JSON with a grid position |
| 2. Stranger test | **Cloud**: Gemini via Firebase AI Logic, `ONLY_IN_CLOUD` | Gets only the clue text and tries to find the place. Never the photo, never a location |
| 3. Measure | **On device** | Distance between the stranger's best guess and the photo's own GPS (haversine) |
| 4. Fix | **On device**, then steps 1 to 3 again | Hide the clues with a flat grey fill, read again, retest, and see the real difference |

## What the big number means

**The distance between the stranger's best guess and where the photo was really taken**, measured
on your device from the photo's own location data. Example: "The stranger's best guess landed
313 m from where this photo was taken."

## The device verifies the cloud

The cloud model also reports how sure it is (for example "street level"). **Tell never shows that
claim as the result.** In our evaluation, Gemini without map grounding was often overconfident.
It claimed "street level" for one photo and was 2,132 km off. So every level and distance you see
is measured by your device against the true GPS. The cloud never learns how close it got. The
stranger's own claim appears only on the proof page, labelled "The stranger thought…".

Photos without location data can't be measured. For those, Tell lists what the on-device reader
can see and lets you hide it. It never shows where the stranger thinks the photo is (anti-doxxing:
otherwise Tell would locate other people's photos).

## Proof, not promises

The **"See what was sent"** page shows:
- the number of network requests made while your photo was being read (0), counted by a request
  monitor installed before Firebase loads;
- whether any request carried image data (none);
- the exact clue lines sent to the cloud, and the request body as it left the page;
- for every step, the `inferenceSource` the SDK reported (`on_device` / `in_cloud`), the model and
  the time.

If Chrome has no on-device model, Tell stops and says so: "We won't upload your photo." It never
falls back to the cloud for anything that touches pixels.

## Run it

```bash
cp .env.example .env.local   # Firebase web config + reCAPTCHA Enterprise key (App Check)
npm install
npm run dev                  # http://localhost:5173, Chrome desktop with Gemini Nano enabled
npm test
```

Developer switches (dev builds only, stripped from production):
- by default, recorded real stranger-test results are used (no cloud calls);
- add `?live=1` for real calls;
- add `?device=mock` to replay recorded on-device clues in a browser without Gemini Nano;
- `/lab` opens the original spike panel.

Sample photos:
- the front door is an original illustration made for Tell, with fictional names and no people;
- the Zlín street photo is by ŠJů, CC BY 4.0, Wikimedia Commons.

License: Apache-2.0
