#!/usr/bin/env node
/**
 * Optional CDP driver for the eval page. The page (eval.html) does all the work; this only adds an
 * INDEPENDENT network spy (Chrome DevTools Protocol) for each extraction window.
 *
 *   npm run eval:chrome   # dedicated Nano Chrome on :9333
 *   npm run dev
 *   npm run eval [-- --force] [-- --only e01,e02]
 *
 * Alternative without CDP: open http://localhost:5173/eval.html in any Nano-enabled Chrome, click Run.
 */
import { chromium } from 'playwright-core';
import { readFile, writeFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : '';
const force = args.includes('--force');

const browser = await chromium.connectOverCDP('http://127.0.0.1:9333').catch(() => {
  console.error('Cannot reach Chrome on :9333. Start it with: npm run eval:chrome');
  process.exit(1);
});
const page = await browser.contexts()[0].newPage();

let window = null; // "e01 full" while an extraction runs
const spied = {}; // "e01 full" -> [requests]
page.on('console', (m) => {
  const t = m.text();
  const s = t.match(/^\[eval-extract-start\] (\S+ \S+)/);
  const e = t.match(/^\[eval-extract-end\] (\S+ \S+)/);
  if (s) {
    window = s[1];
    spied[window] = [];
  } else if (e) window = null;
  else if (t.startsWith('[eval]')) console.log(t.slice(7));
});
page.on('request', (r) => {
  const u = r.url();
  if (!window || u.startsWith('http://localhost') || u.startsWith('data:') || u.startsWith('blob:')) return;
  spied[window].push(`${r.method()} ${u.split('?')[0]}`);
});

await page.goto('http://localhost:5173/eval.html');
await page.waitForSelector('body[data-ready="1"]');
if (only) await page.fill('#only', only);
if (force) await page.check('#force');
await page.evaluate(() => document.getElementById('run').click()); // button sits inside a closed <details>
await page.waitForSelector('body[data-state="done"]', { timeout: 4 * 60 * 60_000 });

// Merge the CDP observations into the results file.
const raw = JSON.parse(await readFile('results/eval-raw.json', 'utf8'));
for (const [key, reqs] of Object.entries(spied)) {
  const [id, mode] = key.split(' ');
  if (raw[id]?.[mode]) raw[id][mode].cdpNetwork = reqs;
  if (raw[id]) raw[id].runner = 'page+cdp';
}
await writeFile('results/eval-raw.json', JSON.stringify(raw, null, 2));
const total = Object.values(spied).reduce((s, r) => s + r.length, 0);
console.log(`CDP spy: ${Object.keys(spied).length} extraction windows observed, ${total} network requests during extraction.`);
await page.close();
process.exit(0);
