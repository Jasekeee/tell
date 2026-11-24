#!/usr/bin/env node
/**
 * Tell eval runner. Drives the REAL pipeline (eval.html) inside a Gemini-Nano-enabled Chrome.
 *
 *   1. scripts/eval-chrome.sh        # starts Chrome (dedicated profile, port 9333)
 *   2. npm run dev                   # http://localhost:5173
 *   3. node scripts/eval.mjs [--only e01,e02] [--force] [--limit N]
 *
 * Writes results/eval-raw.json (resumable; one entry per photo). Then: node scripts/report.mjs
 * EVAL ONLY: the cloud grader sends PUBLIC Wikimedia Commons photos to Gemini. The product never does.
 */
import { chromium } from 'playwright-core';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { haversineMeters } from '../src/geo.ts';
import { matchVisibleText } from '../src/eval/grade.ts';

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const ONLY = opt('--only')?.split(',');
const LIMIT = Number(opt('--limit') ?? Infinity);
const FORCE = flag('--force');

const ATTACKER = { model: 'gemini-4-hydrogen', grounding: opt('--grounding') ?? 'none', thinking: 'LOW' };
const GRADER_MODEL = 'gemini-3.8-flash'; // separate free-tier quota from the attacker
const RAW = 'results/eval-raw.json';

// ---- free tier: 5 req/min per model → stay at ≤4 ----
const calls = new Map();
async function throttle(model, perMin = 4) {
  const now = () => Date.now();
  const list = calls.get(model) ?? [];
  for (;;) {
    const recent = list.filter((t) => now() - t < 61_000);
    if (recent.length < perMin) {
      recent.push(now());
      calls.set(model, recent);
      return;
    }
    await new Promise((r) => setTimeout(r, 61_000 - (now() - recent[0]) + 250));
  }
}
async function withRetry(model, fn) {
  for (let attempt = 0; ; attempt++) {
    await throttle(model);
    try {
      return await fn();
    } catch (e) {
      const msg = String(e?.message ?? e);
      if (/429|quota|RESOURCE_EXHAUSTED|503|overloaded/i.test(msg) && attempt < 4) {
        console.log(`    ${model}: rate-limited/overloaded, waiting 40 s (attempt ${attempt + 1})`);
        await new Promise((r) => setTimeout(r, 40_000));
        continue;
      }
      throw e;
    }
  }
}

const dataset = JSON.parse(await readFile('eval/dataset.json', 'utf8'));
await mkdir('results', { recursive: true });
const raw = existsSync(RAW) ? JSON.parse(await readFile(RAW, 'utf8')) : {};
const save = () => writeFile(RAW, JSON.stringify(raw, null, 2));

const browser = await chromium.connectOverCDP('http://127.0.0.1:9333').catch(() => {
  console.error('Cannot reach Chrome on :9333. Start it with: scripts/eval-chrome.sh');
  process.exit(1);
});
const ctx = browser.contexts()[0];
const page = await ctx.newPage();

// Independent network spy (CDP level) — second proof besides the in-page netwatch.
let spyOn = false;
let spied = [];
page.on('request', (r) => {
  const u = r.url();
  if (!spyOn || u.startsWith('http://localhost') || u.startsWith('data:') || u.startsWith('blob:')) return;
  spied.push(`${r.method()} ${u.split('?')[0]}`);
});

await page.goto('http://localhost:5173/eval.html');
await page.waitForSelector('body[data-ready="1"]', { timeout: 30_000 });
const avail = await page.evaluate(() => window.tellEval.availability());
if (avail !== 'available') {
  console.error(`Gemini Nano is "${avail}" in the eval Chrome. Wait for the download to finish.`);
  process.exit(1);
}

const todo = dataset.filter((d) => (!ONLY || ONLY.includes(d.id)) && (FORCE || !raw[d.id])).slice(0, LIMIT);
console.log(`Eval: ${todo.length} photo(s); attacker ${ATTACKER.model}/${ATTACKER.grounding}/${ATTACKER.thinking}`);

for (const item of todo) {
  const t0 = Date.now();
  const out = { id: item.id, stratum: item.stratum, country: item.country, ranAt: new Date().toISOString() };
  try {
    const b64 = (await readFile(`eval/photos/${item.id}.jpg`)).toString('base64');

    for (const mode of ['full', 'tiles']) {
      spyOn = true;
      spied = [];
      const run = await page.evaluate(([b, m]) => window.tellEval.extract(b, m), [b64, mode]);
      spyOn = false;
      out[mode] = {
        clues: run.clues,
        totalMs: run.totalMs,
        perCallMs: run.calls.map((c) => c.latencyMs),
        inferenceSources: [...new Set(run.calls.map((c) => c.inferenceSource))],
        parseErrors: run.calls.filter((c) => c.parseError).length,
        netwatchNetwork: run.outgoingRequests,
        netwatchLocal: run.localFetches.length,
        cdpNetwork: spied,
        textMatch: matchVisibleText(item.visibleText ?? [], run.clues),
        keyMatch: matchVisibleText(item.keyText ?? [], run.clues),
      };
    }
    const merged = await page.evaluate(([a, b]) => window.tellEval.merge(a, b), [out.full.clues, out.tiles.clues]);
    out.merged = {
      clues: merged,
      textMatch: matchVisibleText(item.visibleText ?? [], merged),
      keyMatch: matchVisibleText(item.keyText ?? [], merged),
    };

    for (const [key, clues] of [['attackFull', out.full.clues], ['attackMerged', merged]]) {
      const a = await withRetry(ATTACKER.model, () =>
        page.evaluate(([c, cfg]) => window.tellEval.attack(c, cfg), [clues, ATTACKER]),
      );
      const g = a.guess;
      out[key] = {
        precision: g?.precision ?? 'parse-error',
        radiusMeters: g?.radiusMeters ?? null,
        distanceM:
          g && g.guessLat != null && g.guessLng != null
            ? Math.round(haversineMeters({ lat: item.lat, lng: item.lng }, { lat: g.guessLat, lng: g.guessLng }))
            : null, // guessed coordinates are used here and discarded, never stored
        latencyMs: a.latencyMs,
        cluesSent: clues.length,
        inferenceSource: a.inferenceSource,
      };
    }

    for (const mode of ['full', 'tiles']) {
      out[mode].cloudGrade = await withRetry(GRADER_MODEL, () =>
        page.evaluate(([b, c, m]) => window.tellEval.grade(b, c, m), [b64, out[mode].clues, GRADER_MODEL]),
      );
    }
  } catch (e) {
    out.error = String(e?.message ?? e).slice(0, 400);
  }
  out.wallMs = Date.now() - t0;
  raw[item.id] = out;
  await save();
  const tm = (m) => (out[m] ? `${out[m].textMatch.found}/${out[m].textMatch.reference}` : '-');
  console.log(
    `${item.id} [${item.stratum}] full ${out.full?.totalMs ?? '-'}ms text ${tm('full')} | tiles ${out.tiles?.totalMs ?? '-'}ms text ${tm('tiles')} | ` +
      `attack ${out.attackMerged?.precision ?? '-'} ${out.attackMerged?.distanceM ?? '-'} m | net ${
        (out.full?.cdpNetwork.length ?? 0) + (out.tiles?.cdpNetwork.length ?? 0)
      }${out.error ? ' | ERROR ' + out.error : ''}`,
  );
}
await page.close();
await browser.close().catch(() => {});
