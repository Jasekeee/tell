import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAI, GoogleAIBackend } from 'firebase/ai';

// NOTE: always reference import.meta.env.VITE_* directly (never `const env = import.meta.env`),
// otherwise Vite inlines EVERY VITE_ variable — including the debug token — into production builds.
function required(name: string, v: string | undefined): string {
  if (!v) throw new Error(`Missing ${name} in .env.local (see .env.example), then restart "npm run dev".`);
  return v;
}

export const firebaseApp = initializeApp({
  apiKey: required('VITE_FIREBASE_API_KEY', import.meta.env.VITE_FIREBASE_API_KEY),
  authDomain: required('VITE_FIREBASE_AUTH_DOMAIN', import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: required('VITE_FIREBASE_PROJECT_ID', import.meta.env.VITE_FIREBASE_PROJECT_ID),
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: required('VITE_FIREBASE_APP_ID', import.meta.env.VITE_FIREBASE_APP_ID),
});

// App Check is enforced for Firebase AI Logic (auto-enforced Nov 2, 2026).
// On localhost we use the debug provider. The token lives ONLY in .env.local (gitignored);
// `true` makes the SDK print a fresh token in the browser console to register.
// This whole branch is removed from production builds.
if (import.meta.env.DEV) {
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN: string | boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN =
    import.meta.env.VITE_APPCHECK_DEBUG_TOKEN || true;
}

const siteKey: string | undefined = import.meta.env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY;
export const appCheckReady = Boolean(siteKey);
if (siteKey) {
  initializeAppCheck(firebaseApp, {
    provider: new ReCaptchaEnterpriseProvider(siteKey),
    // false: no background token refreshes. A limited-use token is fetched only when a cloud call
    // is actually made, so nothing leaves the page while the photo is being read on the device.
    isTokenAutoRefreshEnabled: false,
  });
} else {
  console.warn('[Tell] VITE_RECAPTCHA_ENTERPRISE_SITE_KEY not set — App Check disabled; cloud calls will fail.');
}

export const ai = getAI(firebaseApp, {
  backend: new GoogleAIBackend(),
  useLimitedUseAppCheckTokens: true,
});
