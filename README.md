# Tell

Before you post a photo, Tell shows how close a stranger could get to where it was taken, and helps
you fix it. The photo never leaves the device.

Built with Firebase AI Logic hybrid inference. Gemini Nano runs on-device in Chrome to read clues
from pixels. Gemini runs in the cloud as the "attacker" and sees clue text only.

**Status: technical spike.**

```bash
cp .env.example .env.local   # fill in your Firebase web config + App Check key
npm install
npm run dev                  # http://localhost:5173 (Chrome desktop, Gemini Nano enabled)
npm test
```

License: Apache-2.0
