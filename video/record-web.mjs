#!/usr/bin/env node
// Records scripted takes of the Tell web app for the demo video.
//
// It ATTACHES to a Chrome that is already running with Gemini Nano (CDP on :9333, started with
// `npm run eval:chrome`). It never launches that Chrome itself (Playwright's launch flags block the Nano
// download), opens its own NEW tab, records only that tab's page pixels (CDP Page.startScreencast: no
// address bar, no DevTools, no console, no other tabs), closes that tab and disconnects. Other tabs are untouched.
// Offline is emulated for THIS TAB ONLY (CDP Network.emulateNetworkConditions on its own session).
//
//   node video/record-web.mjs --list
//   node video/record-web.mjs --shot take        the whole web story in one tab (recommended): welcome, sample,
//                                                 result, clues, proof, hide + check again, then OFFLINE (on-device
//                                                 stranger), then back ONLINE (cloud stranger). Markers in .take.json.
//   node video/record-web.mjs --shot hybrid      only the offline → online part (does one unrecorded online check
//                                                 first, to load every module into the tab before going offline)
//                                                 --offline-only stops after the offline part. On the DEV server the
//                                                 sample is served no-cache, so offline it can't load: record this shot on
//                                                 the hosted site (--url https://tell-hybrid.web.app/), where it is cached.
// Options: --url (default http://localhost:5173/?live=1: the dev server with real cloud calls; App Check's debug
//          token always passes there, while the hosted site can 403 this CDP-driven Chrome)
//          --photo <file> (default: the app's own "Try a sample photo", the public Zlín street photo with known GPS)
//          --cdp http://127.0.0.1:9333   --zoom 1 (CSS zoom; the app is already sized for 1080p)   --save
//          --gap 30 (minimum seconds between cloud checks this script starts; the free tier is ~5 calls/min, shared)
//          --launch (throwaway headless Chrome instead of the Nano Chrome: refusal / welcome shots)   --no-cursor (no pointer dot)
//          --keep-frames   --allow-dev (record with dev banners anyway; saved with a -DEV suffix, which assemble ignores)
//   node video/record-web.mjs --selftest   checks the capture path only: a throwaway headless Chrome records a local
//                                          card page for 3 s to videos/build/selftest.mp4 (no CDP, no app, no Nano)
//
// Output: videos/inbox/<shot>.mp4 (1920x1080, 30 fps) + videos/inbox/<shot>.take.json: markers, and snapshots of
// what the screen said at each key moment (fill "vars" in video/edl.json ONLY from these). If the flow fails half
// way, what was recorded is still saved, as <shot>-PARTIAL.mp4. A previous file is moved to videos/inbox/old/.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, existsSync, renameSync, rmSync, symlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const require = createRequire(path.join(ROOT, 'package.json'));
const { chromium } = require('playwright-core');
const INBOX = path.join(ROOT, 'videos', 'inbox');
const W = 1920, H = 1080, FPS = 30;

const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(n) ? args[args.indexOf(n) + 1] : d);
const flag = (n) => args.includes(n);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- flows (selectors and labels from src/app/TellApp.tsx) ----------
// pre = set up, not recorded. act = recorded. m(label) adds a marker, snap(label) also saves what the screen says.
const FLOWS = {
  final: {
    what: 'FINAL film (Nov 29): welcome → sample → reading (whole) → result (ring held) → Proof (0, stranger said vs measured, sent lines, every step) → back → hide (held) → check again → Safe to post → save → Proof after hiding',
    pre: async () => {},
    act: async (p, m, snap) => {
      await home(p); m('welcome'); await parkMouse(p); await sleep(4000);
      await choosePhoto(p, m);
      // the moment the first chip appears (clues found on the device)
      p.waitForSelector('.found .chip', { timeout: 300_000 }).then(() => m('first chip')).catch(() => {});
      await waitResult(p, m); await snap('result'); await sleep(9000); // ring: ~2.2 s, then hold
      await clickText(p, 'button', /See what was sent/);
      await p.waitForSelector('.zero-hero'); m('proof'); await parkMouse(p); await snap('proof'); await sleep(5000);
      await smoothScroll(p, '#sent-h'); m('sent lines'); await sleep(6000);
      await smoothScroll(p, '#said-h'); m('stranger said'); await snap('proof said'); await sleep(6000);
      await smoothScroll(p, '#ledger-h'); m('steps table'); await snap('proof steps'); await sleep(6000);
      await p.evaluate(() => scrollTo({ top: 0, behavior: 'smooth' })); await sleep(1200);
      await clickText(p, 'button', /^Back$/); m('back'); await p.waitForSelector('.verdict');
      await p.evaluate(() => scrollTo(0, 0)); await sleep(2000);
      await clickText(p, 'button', /^Hide \d+ clues?$/);
      await p.waitForSelector('text=Hide what gives it away'); m('fix screen'); await parkMouse(p); await snap('fix'); await sleep(7000);
      await spacing(m);
      await clickText(p, 'button', /and check again/); m('check again'); await parkMouse(p);
      await p.waitForSelector('text=After hiding', { timeout: 300_000 });
      await p.waitForSelector('.verdict', { timeout: 300_000 }); m('after'); await sleep(2500);
      const safe = await p.getByRole('heading', { name: 'Safe to post' }).count();
      await snap(`after: ${safe ? 'SAFE' : 'not safe'}`); await sleep(3500);
      const save = p.getByRole('button', { name: /Save cleaned photo/ });
      if (safe && (await save.count())) { await moveTo(p, save); await sleep(900); await save.click(); m('saved'); await sleep(3500); await snap('saved'); }
      const pr = p.getByRole('button', { name: /See what was sent/ }).first();
      if (await pr.count()) {
        await moveTo(p, pr); await sleep(400); await pr.click();
        await p.waitForSelector('.zero-hero'); m('proof after'); await parkMouse(p); await sleep(2500);
        await smoothScroll(p, '#sent-h'); m('sent after'); await snap('proof after sent'); await sleep(5000);
        await smoothScroll(p, '#ledger-h'); m('steps after'); await snap('proof after steps'); await sleep(5000);
      }
    },
  },
  take: {
    what: 'whole web story in one tab: welcome → result → clues → proof → hide + check again → OFFLINE → ONLINE',
    pre: async () => {},
    act: async (p, m, snap) => {
      await home(p); m('welcome'); await parkMouse(p); await sleep(7000);
      await choosePhoto(p, m); await waitResult(p, m); await snap('result'); await sleep(4000);
      await hoverClues(p, m); await proof(p, m, snap);
      await clickText(p, 'button', /^Back$/); m('back'); await p.waitForSelector('.verdict'); await sleep(1500);
      await fix(p, m, snap);
      await hybrid(p, m, snap);
    },
  },
  take2: {
    what: 'online web story at zoom: welcome → result → clues → proof → hide → check again → "Hide more" (≤3 rounds) until "Safe to post" → save',
    pre: async () => {},
    act: async (p, m, snap) => {
      await home(p); m('welcome'); await parkMouse(p); await sleep(3500);
      await choosePhoto(p, m); await waitResult(p, m); await snap('result'); await sleep(4000);
      await smoothScroll(p, '.verdict .post'); await sleep(1500);
      await hoverClues(p, m); await proof(p, m, snap);
      await clickText(p, 'button', /^Back$/); m('back'); await p.waitForSelector('.verdict'); await sleep(1500);
      await fixLoop(p, m, snap, Number(opt('--rounds', '3')));
    },
  },
  take3: {
    what: 'online web story at zoom, no page-scrolling hovers: welcome → reading → result (held until the ring settles) → proof → hide → check again (≤ --rounds) → Safe to post → save',
    pre: async () => {},
    act: async (p, m, snap) => {
      await home(p); m('welcome'); await parkMouse(p); await sleep(3000);
      await choosePhoto(p, m); await waitResult(p, m); await snap('result'); await sleep(7000); // ring: 2.2 s, then hold
      await proof(p, m, snap);
      await clickText(p, 'button', /^Back$/); m('back'); await p.waitForSelector('.verdict');
      await p.evaluate(() => scrollTo(0, 0)); await sleep(2000);
      await fixLoop(p, m, snap, Number(opt('--rounds', '1')));
    },
  },
  hybrid: {
    what: 'offline (reading + on-device stranger, nothing sent) → back online (cloud stranger)',
    // --warm-assets: no warm-up check (no cloud call); fetch the page's scripts + the chunks they name into the HTTP cache instead
    pre: async (p) => { await home(p); if (flag('--warm-assets')) { console.log(`  warmed ${await warmAssets(p)} files`); return; } await choosePhoto(p, () => {}); await waitResult(p, () => {}); },
    act: async (p, m, snap) => { await hybrid(p, m, snap, flag('--offline-only')); },
  },
  'welcome-card': {
    what: 'welcome page: the "First day of school" sample card (the parent scenario). No photo is read, no cloud call.',
    pre: async (p) => { await home(p); },
    act: async (p, m, snap) => {
      m('welcome'); await sleep(1200);
      const card = p.locator('.sample-card').first();
      await card.scrollIntoViewIfNeeded(); m('card'); await snap('card'); await sleep(1000);
      await moveTo(p, card); m('hover'); await sleep(5000);
    },
  },
  refusal: {
    what: 'no on-device model (use --launch: a headless Chrome has no Gemini Nano): try the sample → the refusal screen. No cloud call.',
    pre: async (p) => { await home(p); },
    act: async (p, m, snap) => {
      await sleep(1000);
      await clickText(p, 'button', /^Try a sample photo$/); m('sample clicked');
      await p.waitForSelector('#st-h', { timeout: 60_000 }); m('state screen'); await parkMouse(p); await snap('refusal'); await sleep(5000);
    },
  },
  'final-offline': { what: 'FINAL film offline part: hosted site, assets pre-cached (no cloud call), this tab offline: reading + on-device stranger + Proof', pre: async (p) => { await home(p); console.log(`  warmed ${await warmAssets(p)} files`); }, act: async (p, m, snap) => hybrid(p, m, snap, true) },
  'refusal-final': { what: 'refusal (final film, use --launch --photo <jpg>): a PICKED photo in a browser with no on-device model → the refusal screen. No cloud call.', pre: async (p) => { await home(p); },
    act: async (p, m, snap) => { await sleep(1000); await choosePhoto(p, m); await p.waitForSelector('#st-h', { timeout: 60_000 }); m('state screen'); await parkMouse(p); await snap('refusal'); await sleep(5000); } },
  'shot02-web-ring': { what: 'welcome screen, ring animation Country → Door', pre: async () => {}, act: async (p, m) => { await home(p); m('welcome'); await parkMouse(p); await sleep(8000); } },
  selftest: {
    what: 'capture-path check on a local card page (used by --selftest)', pre: async (p) => {
      await p.goto('file://' + path.join(HERE, 'cards', 'card.html'));
      await p.evaluate(() => window.renderCard({ template: 'end' }, {}));
      await installCursor(p);
    },
    act: async (p, m) => { m('start'); await p.mouse.move(200, 200); await p.mouse.move(1500, 800, { steps: 60 }); m('moved'); await sleep(1500); },
  },
};

async function hybrid(p, m, snap, offlineOnly = false) {
  await goHome(p, m);
  await setOffline(true); m('OFFLINE (this tab)'); await sleep(2500);
  await choosePhoto(p, m);
  const got = await waitResult(p, m);
  await snap(got === 'verdict' ? 'offline result' : 'offline state'); await sleep(6000);
  if (got === 'verdict') {
    await clickText(p, 'button', /See what was sent/); await p.waitForSelector('.zero-hero'); m('offline proof'); await parkMouse(p); await sleep(2500);
    await smoothScroll(p, 'text=Sent to the cloud'); await sleep(3000);
    await smoothScroll(p, 'text=Every step'); await snap('offline proof'); await sleep(4000);
    await clickText(p, 'button', /^Back$/); await sleep(1000);
  }
  if (offlineOnly) { await goHome(p, m); await sleep(1500); return; }
  await setOffline(false); m('ONLINE again'); await sleep(1500);
  await goHome(p, m); await sleep(1500);
  await choosePhoto(p, m); await waitResult(p, m); await snap('online result'); await sleep(6000);
}

async function warmAssets(p) {
  return p.evaluate(async () => {
    const urls = new Set([...document.querySelectorAll('script[src],link[href]')].map((e) => e.src || e.href).filter(Boolean));
    for (let pass = 0; pass < 3; pass++) {
      for (const u of [...urls]) {
        if (!/\.js(\?|$)/.test(u)) continue;
        try { const t = await (await fetch(u)).text(); for (const x of t.matchAll(/["'(\/]((?:\.?\/)?assets\/[\w.-]+\.(?:js|css|wasm|json|jpg|png|webp|woff2))/g)) urls.add(new URL('/' + x[1].replace(/^\.?\//, ''), location.href).href); } catch {}
      }
    }
    for (const s of ['/samples/zlin-street-sign.jpg', '/samples/front-door.jpg']) urls.add(new URL(s, location.href).href);
    await Promise.all([...urls].map((u) => fetch(u).catch(() => {})));
    return urls.size;
  });
}
async function home(p) {
  await p.goto(URL, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await installCursor(p);
}
async function goHome(p, m) { await clickText(p, 'button', /Tell, start again/); await p.waitForSelector('#l-h1, h1.h1'); m('home'); await parkMouse(p); }

let lastCloud = 0;
async function spacing(m) {
  // only checks started while online can reach the cloud; keep them >= GAP s apart (shared free-tier quota)
  if (offline) return;
  const wait = lastCloud + GAP * 1000 - Date.now();
  if (wait > 0) { m(`waiting ${Math.ceil(wait / 1000)} s (cloud spacing)`); await sleep(wait); }
  lastCloud = Date.now();
  cloudChecks++;
}
async function choosePhoto(p, m) {
  await spacing(m);
  if (PHOTO) {
    const btn = p.getByRole('button', { name: /^Check a photo$/ }).first();
    await moveTo(p, btn);
    // a real click; Playwright intercepts the file dialog so no native picker appears on screen
    const [chooser] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10_000 }), btn.click()]);
    await chooser.setFiles(PHOTO);
  } else {
    await clickText(p, 'button', /^Try a sample photo$/);
  }
  m('photo chosen');
  await p.waitForSelector('.steps', { timeout: 30_000 }).then(() => m('reading screen')).catch(() => {});
  await parkMouse(p);
}
async function waitResult(p, m) {
  const el = await p.waitForSelector('.verdict, #st-h', { timeout: 300_000 });
  const kind = (await el.getAttribute('id')) === 'st-h' ? 'state' : 'verdict';
  m(kind === 'verdict' ? 'result' : `state screen: ${(await el.textContent()).trim()}`);
  return kind;
}
async function hoverClues(p, m) {
  const items = await p.locator('ul.clues > li').all();
  for (const li of items.slice(0, 5)) { await moveTo(p, li); await sleep(1400); }
  m('clues hovered');
  await parkMouse(p);
}
async function proof(p, m, snap) {
  await clickText(p, 'button', /See what was sent/);
  await p.waitForSelector('.zero-hero');
  m('proof'); await parkMouse(p); await snap('proof'); await sleep(4000);
  await smoothScroll(p, 'text=Sent to the cloud'); m('sent lines'); await sleep(3500);
  await smoothScroll(p, 'text=Every step'); m('steps table'); await snap('proof steps'); await sleep(4000);
}
async function fix(p, m, snap) {
  await clickText(p, 'button', /^Hide \d+ clues?$/);
  await p.waitForSelector('text=Hide what gives it away'); m('fix screen'); await sleep(2500);
  await spacing(m);
  await clickText(p, 'button', /and check again/); m('check again');
  await p.waitForSelector('text=After hiding', { timeout: 300_000 });
  await p.waitForSelector('.verdict', { timeout: 300_000 }); m('after'); await snap('after'); await sleep(4000);
  const save = p.getByRole('button', { name: /Save cleaned photo/ });
  if (await save.count()) {
    await moveTo(p, save); await sleep(1200);
    if (SAVE) { await save.click(); m('saved'); await sleep(2500); }
  }
  await parkMouse(p); await sleep(1500);
}
// hide → check again → (not safe) "Hide more" (the app pre-fills a wider area) → check again …, at most `rounds` checks.
// Never fakes anything: if "Safe to post" doesn't appear, the take ends on whatever the After screen said.
async function fixLoop(p, m, snap, rounds) {
  await clickText(p, 'button', /^Hide \d+ clues?$/);
  await p.waitForSelector('text=Hide what gives it away'); m('fix screen'); await sleep(3000);
  for (let i = 1; i <= rounds; i++) {
    await spacing(m);
    await clickText(p, 'button', /and check again/); m(`check again ${i}`); await parkMouse(p);
    await p.waitForSelector('text=After hiding', { timeout: 300_000 });
    await p.waitForSelector('.verdict', { timeout: 300_000 }); m(`after ${i}`); await sleep(3500);
    const safe = await p.getByRole('heading', { name: 'Safe to post' }).count();
    const verdictHead = (await p.getByRole('heading', { name: /^(Safe to post|Clues still readable|Still close|Check again online)$/ }).first().textContent().catch(() => null)) ?? '?';
    if (verdictHead !== '?') await smoothScroll(p, `text=${verdictHead}`);
    await sleep(500);
    await snap(`after ${i}: ${safe ? 'SAFE' : verdictHead}`); await sleep(2500);
    if (safe) {
      const save = p.getByRole('button', { name: /Save cleaned photo/ });
      await moveTo(p, save); await sleep(800); await save.click(); m('saved'); await sleep(3500);
      await snap('saved'); return;
    }
    const more = p.getByRole('button', { name: /^Hide more$/ });
    if (!(await more.count())) { m('no "Hide more" button: stopping'); return; }
    if (i === rounds) { m(`not safe after ${rounds} checks: stopping`); return; }
    await moveTo(p, more); await sleep(600); await more.click();
    await p.waitForSelector('text=Hide what gives it away'); m(`hide more ${i}`); await parkMouse(p); await sleep(3500);
  }
}
async function clickText(p, role, name) { const el = p.getByRole(role, { name }).first(); await moveTo(p, el); await sleep(350); await el.click(); }
async function moveTo(p, loc) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  if (b) await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 40 });
}
async function parkMouse(p) { await p.mouse.move(W - 40, H - 40, { steps: 20 }); }
async function smoothScroll(p, sel) {
  const target = await p.locator(sel).first().boundingBox();
  if (!target) return;
  let left = target.y - 140;
  while (Math.abs(left) > 4) { const d = Math.sign(left) * Math.min(Math.abs(left), 14); await p.mouse.wheel(0, d); left -= d; await sleep(16); }
}
// a visible pointer (CDP screencast frames don't include the OS cursor)
async function installCursor(p) {
  await p.evaluate(([zoom, cursor]) => {
    if (zoom !== 1) document.documentElement.style.zoom = String(zoom);
    if (!cursor || document.getElementById('__rec_cursor')) return;
    const c = document.createElement('div');
    c.id = '__rec_cursor';
    c.style.cssText = 'zoom:' + (1 / zoom) + ';position:fixed;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:rgb(23 33 29/.28);border:2.5px solid #fff;box-shadow:0 0 0 1.5px rgb(23 33 29/.7),0 2px 8px rgb(0 0 0/.3);pointer-events:none;z-index:2147483647;transition:transform 120ms;transform:translate(-100px,-100px)';
    document.documentElement.appendChild(c);
    let x = -100, y = -100, s = 1;
    const put = () => { c.style.transform = `translate(${x}px,${y}px) scale(${s})`; c.style.opacity = x > innerWidth - 80 && y > innerHeight - 80 ? '0' : '1'; }; // parked in the corner = hidden
    addEventListener('mousemove', (e) => { x = e.clientX; y = e.clientY; put(); }, true);
    addEventListener('mousedown', () => { s = 0.7; put(); }, true);
    addEventListener('mouseup', () => { s = 1; put(); }, true);
  }, [ZOOM, !flag('--no-cursor')]);
}
// what the screen says, verbatim, so numbers in captions come from this take
async function readScreen(p) {
  return p.evaluate(() => {
    const t = (s) => [...document.querySelectorAll(s)].map((e) => e.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const dist = [...document.querySelectorAll('.verdict .dist')].map((e) => [...e.childNodes].map((n) => n.textContent.trim()).filter(Boolean).join(' '));
    // anything on the page that isn't the app (extensions inject into pages): must stay empty
    const okTop = new Set(['HEAD', 'BODY', 'SCRIPT', 'STYLE', 'LINK', 'NOSCRIPT', 'META', 'TITLE']);
    // Firebase App Check's own invisible reCAPTCHA host + iframes are expected; anything else is reported with its size
    const own = (e) => e.id === 'root' || e.id === '__rec_cursor' || e.id.startsWith('fire_app_check') || e.closest('[id^="fire_app_check"]') || /recaptcha/.test(e.src || '');
    const desc = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); const shown = r.width > 2 && r.height > 2 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0 && r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
      return `<${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''}${e.src ? ' src=' + e.src.slice(0, 60) : ''}> ${Math.round(r.width)}x${Math.round(r.height)}@${Math.round(r.left)},${Math.round(r.top)} ${shown ? 'VISIBLE' : 'invisible'}`; };
    const foreign = [...new Set([...document.documentElement.children, ...document.body.children, ...document.querySelectorAll('iframe')])]
      .filter((e) => !okTop.has(e.tagName) && !own(e)).map(desc);
    return {
      url: location.href, online: navigator.onLine,
      verdict: t('.verdict'), distance: dist, zero: t('.zero'), localNote: t('.localbar'), strip: t('.strip'),
      headings: t('h1,h2,h3'), ledger: t('table.ledger tbody tr'), mapsSources: t('[translate="no"]'), foreign,
    };
  });
}
async function devMarkers(p) {
  return p.evaluate(() => [...document.querySelectorAll('.pill.dev, .devbar, .stamp')].map((e) => e.textContent.trim()).concat(/[?&](device=mock|state=)/.test(location.search) ? ['dev URL switch'] : []));
}

// ---------- main ----------
if (flag('--selftest')) args.push('--shot', 'selftest', '--url', 'file://selftest');
if (flag('--list') || !opt('--shot')) {
  console.log('Shots:'); for (const [k, f] of Object.entries(FLOWS)) console.log(`  ${k.padEnd(16)} ${f.what}`);
  console.log('\nUsage: node video/record-web.mjs --shot <name> [--url http://localhost:5173/?live=1] [--photo <file>] [--save]');
  process.exit(0);
}
const SHOT = opt('--shot');
const flow = FLOWS[SHOT];
if (!flow) { console.error(`Unknown shot "${SHOT}". Try --list.`); process.exit(1); }
const URL = opt('--url', 'http://localhost:5173/?live=1');
const PHOTO = opt('--photo') ? path.resolve(opt('--photo').replace(/^~/, os.homedir())) : undefined;
if (PHOTO && !existsSync(PHOTO)) { console.error(`No such photo: ${PHOTO}`); process.exit(1); }
const ZOOM = Number(opt('--zoom', '1'));
const GAP = Number(opt('--gap', '30'));
const SAVE = flag('--save');
const CDP = opt('--cdp', 'http://127.0.0.1:9333');
let offline = false, cloudChecks = 0;

const SELFTEST = SHOT === 'selftest';
const LAUNCH = SELFTEST || flag('--launch'); // a throwaway headless Chrome (no Nano, no CDP); never ~/.tell-eval-chrome
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = LAUNCH ? await chromium.launch({ executablePath: CHROME, headless: true }) : await chromium.connectOverCDP(CDP);
const context = LAUNCH ? await browser.newContext({ viewport: null }) : browser.contexts()[0];
if (!context) { console.error('No browser context on that Chrome.'); process.exit(1); }
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
// The emulated viewport alone decides the captured size: exactly 1920x1080 at scale 1, whatever the window
// size (do NOT resize the window: then the capture follows the window instead).
// --scale 1.5: the same 1920x1080 layout, captured at 2880x1620 device pixels, so zoom-ins in the edit stay sharp
const SCALE = Number(opt('--scale', '1'));
const OW = Math.round(W * SCALE), OH = Math.round(H * SCALE);
await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: SCALE, mobile: false });
await cdp.send('Network.enable');
async function setOffline(on) {
  offline = on;
  await cdp.send('Network.emulateNetworkConditions', { offline: on, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
}

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const work = path.join(ROOT, 'videos', 'build', 'rec', `${SHOT}-${stamp}`);
mkdirSync(work, { recursive: true });
const frames = [];
const markers = [];
const snaps = [];
let t0 = 0, tStart = 0, recording = false;
const mark = (label) => { const t = (Date.now() - t0) / 1000; markers.push({ label, t: +t.toFixed(2) }); console.log(`  ${t.toFixed(1).padStart(6)} s  ${label}`); };
const snap = async (label) => {
  const s = { label, t: +((Date.now() - t0) / 1000).toFixed(2), ...(await readScreen(page)) };
  snaps.push(s);
  console.log(`  ${s.t.toFixed(1).padStart(6)} s  [${label}] distance=${JSON.stringify(s.distance)} zero=${JSON.stringify(s.zero)}${s.localNote.length ? ' (on-device stranger note shown)' : ''}${s.foreign.length ? '  FOREIGN ELEMENTS: ' + s.foreign.join(', ') : ''}`);
};

let failed = null, dev = [];
try {
  await flow.pre(page, () => {});
  dev = await devMarkers(page);
  if (dev.length && !flag('--allow-dev')) throw new Error(`Dev banners on screen (${dev.join(' | ')}). Use ?live=1 / the production build, or pass --allow-dev for a test take.`);
} catch (e) {
  console.error(`Set-up failed: ${e.message}`);
  await page.close().catch(() => {});
  if (LAUNCH) await browser.close().catch(() => {});
  process.exit(1);
}
page.on('download', (d) => { const f = path.join(ROOT, 'videos', 'build', `saved-${stamp}-${d.suggestedFilename()}`); d.saveAs(f).then(() => console.log(`  (download saved to ${path.relative(ROOT, f)})`)).catch(() => {}); });
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
  cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
  if (!recording) return;
  const f = path.join(work, `f${String(frames.length).padStart(6, '0')}.jpg`);
  writeFileSync(f, Buffer.from(data, 'base64'));
  frames.push({ f, ts: metadata.timestamp, recv: Date.now() / 1000 });
});
// clock starts before the screencast, and earlier-painted frames are clamped to it, so the file length = the take length
t0 = Date.now(); tStart = t0 / 1000; recording = true;
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: OW, maxHeight: OH, everyNthFrame: 1 });
console.log(`Recording ${SHOT} on ${URL}…`);
try {
  await flow.act(page, mark, snap);
} catch (e) {
  failed = e;
  console.error(`\nFlow stopped: ${e.message.split('\n')[0]}`);
  await snap('at failure').catch(() => {});
  await sleep(1000);
}
const tEnd = Date.now() / 1000;
recording = false;
await cdp.send('Page.stopScreencast').catch(() => {});
dev = dev.concat(await devMarkers(page).catch(() => []));
if (offline) await setOffline(false).catch(() => {});
await page.close().catch(() => {}); // only our own tab. Never browser.close() on the attached Chrome: that is the user's Nano Chrome.
if (LAUNCH) await browser.close().catch(() => {});

// ---------- frames → constant-rate 1080p H.264 (also for a failed take: keep what was recorded) ----------
if (frames.length < 2) { console.error('No frames were captured.'); process.exit(1); }
// frame timestamps use Chrome's own clock: map them onto ours with the smallest delivery delay seen,
// and clamp frames painted before the take started, so the file is exactly as long as the take
const offset = Math.min(...frames.map((fr) => fr.recv - fr.ts));
for (const fr of frames) fr.t = Math.min(tEnd, Math.max(tStart, fr.ts + offset));
// (the very first frame can come from before the viewport override settles, so check one from the middle)
const size = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', frames[Math.floor(frames.length / 2)].f]).toString().trim();
if (size !== `${OW},${OH}`) console.warn(`WARNING: captured frames are ${size.replace(',', 'x')}, not ${OW}x${OH}. They will be scaled (softer text). Check the Chrome window.`);
// resample onto an exact 30 fps grid: output frame k shows the newest capture at or before k/30 s
const seq = path.join(work, 'seq'); mkdirSync(seq);
const n = Math.round((tEnd - tStart) * FPS);
for (let k = 0, j = 0; k < n; k++) {
  while (j + 1 < frames.length && frames[j + 1].t - tStart <= k / FPS) j++;
  symlinkSync(frames[j].f, path.join(seq, `s${String(k).padStart(6, '0')}.jpg`));
}
mkdirSync(path.join(INBOX, 'old'), { recursive: true });
const name = `${SHOT}${dev.length ? '-DEV' : ''}${failed ? '-PARTIAL' : ''}`;
const out = SELFTEST ? path.join(ROOT, 'videos', 'build', 'selftest.mp4') : path.join(INBOX, `${name}.mp4`);
const takeFile = SELFTEST ? out.replace(/\.mp4$/, '.take.json') : path.join(INBOX, `${name}.take.json`);
for (const f of [out, takeFile]) if (existsSync(f) && !SELFTEST) renameSync(f, path.join(INBOX, 'old', path.basename(f).replace(/(\.take)?\.(mp4|json)$/, `.${stamp}$1.$2`)));
execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', path.join(seq, 's%06d.jpg'),
  '-vf', `scale=${OW}:${OH}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${OW}:${OH}:(ow-iw)/2:(oh-ih)/2:color=0xf4f7f5,format=yuv420p`,
  '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-movflags', '+faststart', out], { stdio: 'inherit' });
const take = {
  shot: SHOT, url: URL, recordedAt: new Date().toISOString(), seconds: +(tEnd - tStart).toFixed(2), zoom: ZOOM, photo: PHOTO ? path.basename(PHOTO) : 'app sample (Zlín)',
  scale: SCALE, cloudChecksStarted: cloudChecks, failed: failed ? failed.message.split('\n')[0] : null, devBanners: dev, markers, snaps,
};
writeFileSync(takeFile, JSON.stringify(take, null, 2));
if (!flag('--keep-frames')) rmSync(work, { recursive: true, force: true });
console.log(`\n${path.relative(ROOT, out)}  (${take.seconds} s, ${frames.length} frames, ${cloudChecks} cloud check(s) started)`);
const foreign = [...new Set(snaps.flatMap((s) => s.foreign))];
if (foreign.length) console.log(`FOREIGN ELEMENTS ON THE PAGE (extensions?): ${foreign.join(', ')}`);
if (snaps.some((s) => s.mapsSources.length)) console.log('Google Maps sources were on screen: keep them in the cut.');
if (dev.length) console.log(`DEV take (${dev.join(' | ')}): saved as ${name}.mp4, which assemble.mjs ignores.`);
process.exit(failed ? 1 : 0);
