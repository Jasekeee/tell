#!/usr/bin/env node
// Records scripted takes of the Tell web app for the demo video (Phase B).
//
// It ATTACHES to a Chrome that is already running with Gemini Nano (CDP on :9333, started with
// `npm run eval:chrome`). It never launches Chrome itself (Playwright's launch flags block the Nano
// download), opens its own NEW tab, records only that tab's page pixels (CDP Page.startScreencast: no
// address bar, no DevTools, no other tabs), closes that tab and disconnects. Other tabs are untouched.
//
//   node video/record-web.mjs --list
//   node video/record-web.mjs --url https://<hosted app> --shot shot01-web-hook --photo ~/Desktop/public-corner.jpg
//   node video/record-web.mjs --url ... --shot take --photo ...      one continuous take through the whole flow,
//                                                                    with markers to cut several segments from it
// Options: --cdp http://127.0.0.1:9333   --zoom 1.1 (= the 110% zoom in docs/video.md)   --save (click "Save cleaned photo")
//          --keep-frames (keep the raw JPEG frames in videos/build/rec/)
//          --allow-dev (record a dev build anyway; the file gets a -DEV suffix so assemble.mjs never uses it)
//   node video/record-web.mjs --selftest   checks the capture path only: a throwaway headless Chrome records a local
//                                          card page for 3 s to videos/build/selftest.mp4 (no CDP, no app, no Nano)
//
// Output: videos/inbox/<shot>.mp4 (1920x1080, 30 fps) + videos/inbox/<shot>.take.json: timestamps of each step
// and the numbers exactly as the screen showed them in this take (use those to fill "vars" in video/edl.json).
// The previous file with the same name is moved to videos/inbox/old/.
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
// pre = set up, not recorded. act = recorded.
const FLOWS = {
  'shot01-web-hook': { needsPhoto: true, what: 'welcome → choose photo → reading → result with ring + number', pre: home, act: async (p, m) => { await sleep(1500); await choosePhoto(p, m); await waitResult(p, m); await sleep(4500); } },
  'shot02-web-ring': { what: 'welcome screen, ring animation Country → Door', pre: async () => {}, act: async (p, m) => { await home(p); m('welcome'); await parkMouse(p); await sleep(8000); } },
  'shot03-web-reading': { needsPhoto: true, what: 'reading screen: steps + live clue chips', pre: home, act: async (p, m) => { await sleep(800); await choosePhoto(p, m); await waitResult(p, m); await sleep(1500); } },
  'shot04-web-result': { needsPhoto: true, what: 'result: hover each clue, verdict + ring', pre: toResult, act: async (p, m) => { await sleep(1200); await hoverClues(p, m); await sleep(1500); } },
  'shot05-web-proof': { needsPhoto: true, what: 'proof page: the 0, sent lines, step table', pre: toResult, act: async (p, m) => { await sleep(1000); await proof(p, m); } },
  'shot08-web-fix': { needsPhoto: true, what: 'hide clues → check again → after screen (dashed before-ring)', pre: toResult, act: async (p, m) => { await sleep(1000); await fix(p, m); } },
  'shot10-web-welcome': { what: 'welcome screen, still', pre: home, act: async (p) => { await parkMouse(p); await sleep(7000); } },
  selftest: {
    what: 'capture-path check on a local card page (used by --selftest)', pre: async (p) => {
      await p.goto('file://' + path.join(HERE, 'cards', 'card.html'));
      await p.evaluate(() => window.renderCard({ template: 'end' }, {}));
      await installCursor(p);
    },
    act: async (p, m) => { m('start'); await p.mouse.move(200, 200); await p.mouse.move(1500, 800, { steps: 60 }); m('moved'); await sleep(1500); },
  },
  take: {
    needsPhoto: true, what: 'one continuous take: welcome → result → clues → proof → back → hide → after', pre: async () => {},
    act: async (p, m) => {
      await home(p); m('welcome'); await sleep(2500);
      await choosePhoto(p, m); await waitResult(p, m); await sleep(4000);
      await hoverClues(p, m); await proof(p, m);
      await clickText(p, 'button', /^Back$/); m('back'); await p.waitForSelector('.verdict'); await sleep(1500);
      await fix(p, m);
    },
  },
};

async function home(p) {
  await p.goto(URL, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await installCursor(p);
}
async function toResult(p, m) { await home(p); await choosePhoto(p, m); await waitResult(p, m); await sleep(3000); }
async function choosePhoto(p, m) {
  const btn = p.getByRole('button', { name: /Choose a photo/ });
  await moveTo(p, btn);
  // a real click; Playwright intercepts the file dialog so no native picker appears on screen
  const [chooser] = await Promise.all([p.waitForEvent('filechooser', { timeout: 10_000 }), btn.click()]);
  await chooser.setFiles(PHOTO);
  m('photo chosen');
  await p.waitForSelector('.steps', { timeout: 30_000 }).then(() => m('reading screen')).catch(() => {});
  await parkMouse(p);
}
async function waitResult(p, m) {
  await p.waitForSelector('.verdict', { timeout: 240_000 });
  m('result');
}
async function hoverClues(p, m) {
  const items = await p.locator('ul.clues > li').all();
  for (const li of items.slice(0, 5)) { await moveTo(p, li); await sleep(1400); }
  m('clues hovered');
  await parkMouse(p);
}
async function proof(p, m) {
  await clickText(p, 'button', /See what was sent/);
  await p.waitForSelector('.zero-hero');
  m('proof'); await parkMouse(p); await sleep(4000);
  await smoothScroll(p, 'text=Sent to the cloud'); m('sent lines'); await sleep(3500);
  await smoothScroll(p, 'text=Every step'); m('steps table'); await sleep(4000);
}
async function fix(p, m) {
  await clickText(p, 'button', /^Hide \d+ clues?$/);
  await p.waitForSelector('text=Hide what gives it away'); m('fix screen'); await sleep(2500);
  await clickText(p, 'button', /and check again/); m('check again');
  await p.waitForSelector('text=After hiding', { timeout: 240_000 }); m('after'); await sleep(4000);
  const save = p.getByRole('button', { name: /Save cleaned photo/ });
  if (await save.count()) {
    await moveTo(p, save); await sleep(1200);
    if (SAVE) { await save.click(); m('saved'); await sleep(2500); }
  }
  await parkMouse(p); await sleep(1500);
}
async function clickText(p, role, name) { const el = p.getByRole(role, { name }).first(); await moveTo(p, el); await sleep(350); await el.click(); }
async function moveTo(p, loc) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  if (b) await p.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 28 });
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
  await p.evaluate((zoom) => {
    document.documentElement.style.zoom = String(zoom);
    if (document.getElementById('__rec_cursor')) return;
    const c = document.createElement('div');
    c.id = '__rec_cursor';
    c.style.cssText = 'zoom:' + (1 / zoom) + ';position:fixed;left:0;top:0;width:26px;height:26px;margin:-13px 0 0 -13px;border-radius:50%;background:rgb(23 33 29/.28);border:2.5px solid #fff;box-shadow:0 0 0 1.5px rgb(23 33 29/.7),0 2px 8px rgb(0 0 0/.3);pointer-events:none;z-index:2147483647;transition:transform 120ms;transform:translate(-100px,-100px)';
    document.documentElement.appendChild(c);
    let x = -100, y = -100, s = 1;
    const put = () => (c.style.transform = `translate(${x}px,${y}px) scale(${s})`);
    addEventListener('mousemove', (e) => { x = e.clientX; y = e.clientY; put(); }, true);
    addEventListener('mousedown', () => { s = 0.7; put(); }, true);
    addEventListener('mouseup', () => { s = 1; put(); }, true);
  }, ZOOM);
}
// what the screen says, verbatim, so numbers in captions come from this take
async function readScreen(p) {
  return p.evaluate(() => {
    const t = (s) => [...document.querySelectorAll(s)].map((e) => e.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
    return { url: location.href, verdict: t('.verdict'), distance: t('.verdict .dist'), zero: t('.zero'), headings: t('h1,h2,h3'), mapsSources: t('[translate="no"]') };
  });
}
async function devMarkers(p) {
  return p.evaluate(() => [...document.querySelectorAll('.pill.dev, .devbar, .stamp')].map((e) => e.textContent.trim()).concat(/[?&](device=mock|state=)/.test(location.search) ? ['dev URL switch'] : []));
}

// ---------- main ----------
if (flag('--selftest')) args.push('--shot', 'selftest', '--url', 'file://selftest');
if (flag('--list') || !opt('--shot')) {
  console.log('Shots:'); for (const [k, f] of Object.entries(FLOWS)) console.log(`  ${k.padEnd(20)} ${f.what}${f.needsPhoto ? '  (needs --photo)' : ''}`);
  console.log('\nUsage: node video/record-web.mjs --url <app url> --shot <name> [--photo <file>] [--zoom 1.1] [--save]');
  process.exit(0);
}
const SHOT = opt('--shot');
const flow = FLOWS[SHOT];
if (!flow) { console.error(`Unknown shot "${SHOT}". Try --list.`); process.exit(1); }
const URL = opt('--url');
if (!URL) { console.error('--url is required (the hosted app, or http://localhost:5173/?live=1 as the fallback).'); process.exit(1); }
const PHOTO = opt('--photo') ? path.resolve(opt('--photo').replace(/^~/, os.homedir())) : undefined;
if (flow.needsPhoto && (!PHOTO || !existsSync(PHOTO))) { console.error('This shot needs --photo <your public-place photo with GPS>.'); process.exit(1); }
const ZOOM = Number(opt('--zoom', '1.1'));
const SAVE = flag('--save');
const CDP = opt('--cdp', 'http://127.0.0.1:9333');

const SELFTEST = SHOT === 'selftest';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = SELFTEST ? await chromium.launch({ executablePath: CHROME, headless: true }) : await chromium.connectOverCDP(CDP);
const context = SELFTEST ? await browser.newContext({ viewport: null }) : browser.contexts()[0];
if (!context) { console.error('No browser context on that Chrome.'); process.exit(1); }
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
// The emulated viewport alone decides the captured size: exactly 1920x1080 at scale 1, whatever the window
// size (do NOT resize the window: then the capture follows the window instead). Screencast frames are captured
// at CSS pixels, so the 110% "browser zoom" is CSS zoom on the page (see installCursor), and frames stay crisp.
await cdp.send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });

const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const work = path.join(ROOT, 'videos', 'build', 'rec', `${SHOT}-${stamp}`);
mkdirSync(work, { recursive: true });
const frames = [];
const markers = [];
let t0 = 0, tStart = 0, recording = false;
const mark = (label) => { const t = (Date.now() - t0) / 1000; markers.push({ label, t: +t.toFixed(2) }); console.log(`  ${t.toFixed(1).padStart(6)} s  ${label}`); };

let ok = false, dev = [];
try {
  await flow.pre(page, () => {});
  if (process.env.REC_DEBUG) console.log('viewport', await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]));
  dev = await devMarkers(page);
  if (dev.length && !flag('--allow-dev')) throw new Error(`Dev banners on screen (${dev.join(' | ')}). Use the production build, or pass --allow-dev for a test take.`);
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
    if (!recording) return;
    const f = path.join(work, `f${String(frames.length).padStart(6, '0')}.jpg`);
    writeFileSync(f, Buffer.from(data, 'base64'));
    frames.push({ f, ts: metadata.timestamp, recv: Date.now() / 1000 });
  });
  // clock starts before the screencast, and earlier-painted frames are clamped to it, so the file length = the take length
  t0 = Date.now(); tStart = t0 / 1000; recording = true;
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  console.log(`Recording ${SHOT}…`);
  await flow.act(page, mark);
  const tEnd = Date.now() / 1000;
  recording = false;
  await cdp.send('Page.stopScreencast');
  dev = dev.concat(await devMarkers(page));
  const screen = await readScreen(page);
  ok = true;

  // ---------- frames → constant-rate 1080p H.264 ----------
  if (frames.length < 2) throw new Error('No frames were captured.');
  // frame timestamps use Chrome's own clock: map them onto ours with the smallest delivery delay seen,
  // and clamp frames painted before the take started, so the file is exactly as long as the take
  const offset = Math.min(...frames.map((fr) => fr.recv - fr.ts));
  if (process.env.REC_DEBUG) console.log('offset', offset.toFixed(3), 'first', (frames[0].ts - tStart).toFixed(3), (frames[0].recv - tStart).toFixed(3), 'last', (frames.at(-1).recv - tStart).toFixed(3), 'end', (tEnd - tStart).toFixed(3));
  for (const fr of frames) fr.t = Math.min(tEnd, Math.max(tStart, fr.ts + offset));
  const size = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', frames[0].f]).toString().trim();
  if (size !== `${W},${H}`) console.warn(`WARNING: captured frames are ${size.replace(',', 'x')}, not ${W}x${H}. They will be scaled (softer text). Check the Chrome window.`);
  // resample onto an exact 30 fps grid: output frame k shows the newest capture at or before k/30 s
  const seq = path.join(work, 'seq'); mkdirSync(seq);
  const n = Math.round((tEnd - tStart) * FPS);
  for (let k = 0, j = 0; k < n; k++) {
    while (j + 1 < frames.length && frames[j + 1].t - tStart <= k / FPS) j++;
    symlinkSync(frames[j].f, path.join(seq, `s${String(k).padStart(6, '0')}.jpg`));
  }
  mkdirSync(path.join(INBOX, 'old'), { recursive: true });
  const name = dev.length ? `${SHOT}-DEV` : SHOT;
  const out = SELFTEST ? path.join(ROOT, 'videos', 'build', 'selftest.mp4') : path.join(INBOX, `${name}.mp4`);
  if (existsSync(out)) renameSync(out, path.join(INBOX, 'old', `${name}.${stamp}.mp4`));
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', path.join(seq, 's%06d.jpg'),
    '-vf', `scale=${W}:${H}:force_original_aspect_ratio=decrease:flags=lanczos,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=0xf4f7f5,format=yuv420p`,
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-movflags', '+faststart', out], { stdio: 'inherit' });
  const take = { shot: SHOT, recordedAt: new Date().toISOString(), seconds: +(tEnd - tStart).toFixed(2), zoom: ZOOM, devBanners: dev, markers, screen };
  writeFileSync(SELFTEST ? out.replace(/\.mp4$/, '.take.json') : path.join(INBOX, `${name}.take.json`), JSON.stringify(take, null, 2));
  if (!flag('--keep-frames')) rmSync(work, { recursive: true, force: true });
  console.log(`\n${path.relative(ROOT, out)}  (${take.seconds} s, ${frames.length} frames)`);
  console.log('On screen in this take:', JSON.stringify({ distance: screen.distance, zero: screen.zero }, null, 0));
  if (screen.mapsSources.length) console.log('Google Maps sources were on screen: keep them in the cut.');
  if (dev.length) console.log(`DEV take (${dev.join(' | ')}): saved as ${name}.mp4, which assemble.mjs ignores.`);
} catch (e) {
  console.error(`\nTake failed: ${e.message}`);
} finally {
  recording = false;
  await cdp.send('Page.stopScreencast').catch(() => {});
  await page.close().catch(() => {}); // only our own tab. Never browser.close() on the attached Chrome: that is the user's Nano Chrome.
  if (SELFTEST) await browser.close().catch(() => {});
  process.exit(ok ? 0 : 1);
}
