# YouTube upload: Tell demo

Upload `videos/final/tell-demo-final.mp4`. Visibility: **Public** (not Unlisted). Audience: "No, it's not made for kids".
Add the subtitles file `videos/final/tell-demo-final.srt` (Subtitles → Add language → English → Upload file → With timing).
Thumbnail: `videos/final/thumbnail-1280x720.png`.

## Title (≤ 100 characters)

Tell: see how close a stranger could get before you post a photo #BuildHybridAI

## Description

You turned off location. Your photo still tells.

Tell reads a photo on your own device for location clues: a house number, a street sign, a shop sign. Only the words
it found go to a "stranger" in the cloud. Your device then measures how close that stranger's guess landed, using the
photo's own GPS, and the cloud never learns how close it got. Then Tell helps you hide just those clues, checks again,
and saves a clean copy without location data. The photo never leaves your device.

In this video (real runs, the public Zlín sample photo): a stranger got within {N} m from {L} lines of text. After
hiding the clues: Safe to post.

How it's built: Firebase AI Logic hybrid inference.
• Reading the photo: on device only (Gemini Nano in Chrome). Pixels never fall back to the cloud.
• The stranger test: clue text only, Gemini in the cloud; if the cloud can't answer, Firebase AI Logic falls back to
  Gemini Nano on the device.
• App Check, Remote Config, Anonymous Auth, Firestore and Hosting.
• Plus an iPhone app (SwiftUI) with the same flow{IOS_NOTE}.

Try it (desktop Chrome with the on-device model): https://tell-hybrid.web.app
Code (open source, Apache-2.0): https://github.com/Jasekeee/tell

Sample photo: Zlín, Czechia, from Wikimedia Commons (CC BY 4.0, credited in the app).

Made for the #BuildHybridAI 2026 hackathon.

#BuildHybridAI #Firebase #FirebaseAILogic #GeminiNano #Privacy

## Tags

Tell, BuildHybridAI, Firebase AI Logic, Firebase, Gemini, Gemini Nano, hybrid AI, on-device AI, privacy, photo privacy,
geolocation, location privacy, EXIF, web app, Chrome built-in AI, open source

## Before publishing, fill in

- `{N}` and `{L}`: the distance and the number of lines from the final take (docs/video.md, "vars").
- `{IOS_NOTE}`: " (shown in the Simulator)" if the phone part is from the Simulator; nothing if it's from a real iPhone.
