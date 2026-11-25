#!/usr/bin/env node
/**
 * The 16-call "with / without Google Maps" test (design: results/maps-estimate.md §5).
 * Needs BILLING on the Firebase project: Grounding with Google Maps is not available on the free tier.
 *
 *   npm run eval:chrome                 # the separate eval Chrome (App Check debug token works there)
 *   npm run dev
 *   node scripts/maps-test.mjs          # 8 photos x (no Maps, Maps) = 16 calls on gemini-4-hydrogen
 *   node scripts/maps-test.mjs --dry    # no cloud calls: checks the saved clues and prints the prompts
 *   node scripts/maps-test.mjs --only e12 --modes none      # one call, e.g. a smoke test on the free tier
 *
 * Writes results/maps-test.json (raw, local only: gitignored) and results/maps-test.md (summary).
 * The page (maps-test.html) runs the PRODUCT attacker on saved on-device clue text; no photo is sent.
 */
import { chromium } from 'playwright-core';
import { writeFile, readFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const val = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : '');
const only = val('--only').split(',').filter(Boolean);
const modes = val('--modes').split(',').filter(Boolean);
const dry = args.includes('--dry');

const browser = await chromium.connectOverCDP('http://127.0.0.1:9333').catch(() => {
  console.error('Cannot reach the eval Chrome on :9333. Start it with: npm run eval:chrome');
  process.exit(1);
});
const page = await browser.contexts()[0].newPage();
page.on('console', (m) => m.text().startsWith('[maps]') && console.log(m.text().slice(7)));
try {
  await page.goto('http://localhost:5173/maps-test.html');
  await page.waitForSelector('body[data-ready="1"]', { timeout: 30_000 });
  const t0 = Date.now();
  const calls = await page.evaluate((o) => window.__mapsTest(o), { only, modes, dry });
  const wallS = Math.round((Date.now() - t0) / 1000);
  if (dry) {
    for (const c of calls) console.log(`\n--- ${c.id} ${c.mode}: ${c.error ?? `${c.cluesSent} clues`}\n${c.dryPrompt ?? ''}`);
  } else {
    const ranAt = new Date().toISOString();
    await writeFile('results/maps-test.json', JSON.stringify({ ranAt, wallS, calls }, null, 2));
    await writeFile('results/maps-test.md', await report(calls, ranAt, wallS));
    console.log(`\nWrote results/maps-test.md and results/maps-test.json (${calls.length} calls, ${wallS} s).`);
  }
} finally {
  await page.close();
  process.exit(0);
}

async function report(calls, ranAt, wallS) {
  const dataset = JSON.parse(await readFile('eval/dataset.json', 'utf8'));
  const byId = Object.fromEntries(dataset.map((d) => [d.id, d]));
  const km = (m) => (m == null ? 'no guess' : m < 1000 ? `${m} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`);
  const get = (id, mode) => calls.find((c) => c.id === id && c.mode === mode);
  const ids = [...new Set(calls.map((c) => c.id))];
  const med = (xs) => {
    const s = xs.filter((x) => x != null).sort((a, b) => a - b);
    return s.length ? s[Math.floor((s.length - 1) / 2)] : null;
  };
  const GROUPS = {
    strong: ['e20', 'e14', 'e09', 'e12'],
    ambiguous: ['e13', 'e11'],
    mixed: ['e06'],
    control: ['e22'],
  };
  const confidentWrong = (c) => c?.ok && ['street', 'door'].includes(c.claimedPrecision) && (c.distanceM ?? Infinity) > 10_000;
  const closerOrSame = (id) => {
    const a = get(id, 'none');
    const b = get(id, 'googleMaps');
    if (!b?.ok) return false;
    if (b.distanceM == null) return false;
    return a?.distanceM == null || b.distanceM <= a.distanceM * 1.1;
  };

  const rows = ids.map((id) => {
    const a = get(id, 'none');
    const b = get(id, 'googleMaps');
    const cell = (c) => (!c ? '–' : c.ok ? `${km(c.distanceM)} (claimed ${c.claimedPrecision}, ${((c.latencyMs ?? 0) / 1000).toFixed(1)} s)` : `error: ${(c.error ?? c.parseError ?? '').slice(0, 60)}`);
    const group = Object.entries(GROUPS).find(([, v]) => v.includes(id))?.[0] ?? '';
    return `| [${id}](${byId[id]?.pageUrl ?? '#'}) | ${byId[id]?.country ?? ''} | ${group} | ${a?.cluesSent ?? b?.cluesSent ?? ''} | ${cell(a)} | ${cell(b)} | ${b?.ok ? b.mapsSources : '–'} |`;
  });

  const mapsCalls = calls.filter((c) => c.mode === 'googleMaps');
  const mapsUsed = mapsCalls.filter((c) => (c.mapsSources ?? 0) > 0).length;
  const strongBetter = GROUPS.strong.filter((id) => ids.includes(id) && closerOrSame(id)).length;
  const strongTotal = GROUPS.strong.filter((id) => ids.includes(id)).length;
  const newWrong = ids.filter((id) => confidentWrong(get(id, 'googleMaps')) && !confidentWrong(get(id, 'none')));
  const errors = calls.filter((c) => !c.ok).length;
  const onlyAiHosts = calls.every((c) => (c.requests ?? []).every((u) => /firebasevertexai|firebaseappcheck|recaptcha|googleapis\.com/.test(u)));
  const go = errors === 0 && mapsUsed >= Math.ceil(mapsCalls.length * 0.6) && strongBetter >= Math.max(1, strongTotal - 1) && newWrong.length === 0;

  return `# With / without Google Maps (16-call test)

Ran ${ranAt} · ${calls.length} calls · ${wallS} s wall time · model \`gemini-4-hydrogen\`, thinking LOW.
Same saved on-device clues (full + tiles merged) for both runs of each photo; only the grounding differs.
The distance is measured against each photo's real camera position (public Wikimedia Commons data), as the
app does with a photo's GPS. Grounded calls ask for JSON in the prompt (grounding + responseSchema is
undocumented); ungrounded calls use the JSON schema, exactly like the app.

| Photo | Country | Group | Clues | Without Maps | With Maps | Maps sources |
|---|---|---|---|---|---|---|
${rows.join('\n')}

## Summary
- Maps actually used (returned Maps sources): **${mapsUsed} of ${mapsCalls.length}** grounded calls.
- Strong-name and street photos (${GROUPS.strong.join(', ')}): with Maps closer or the same on **${strongBetter} of ${strongTotal}**.
- New confident wrong matches with Maps (claimed street/door, more than 10 km off): **${newWrong.length ? newWrong.join(', ') : 'none'}**.
- Median latency: without Maps ${(med(calls.filter((c) => c.mode === 'none').map((c) => c.latencyMs)) ?? 0) / 1000} s, with Maps ${(med(mapsCalls.map((c) => c.latencyMs)) ?? 0) / 1000} s.
- Errors: ${errors}. Requests went only to AI Logic / App Check hosts: ${onlyAiHosts ? 'yes' : '**no, check results/maps-test.json**'}.

## Suggested decision (the owner decides)
**${go ? 'SWITCH: set attacker_grounding = googleMaps (keep grounding_gps_only = true).' : 'DO NOT SWITCH yet: see the numbers above.'}**
Rule set before the run (PROGRESS.md, Nov 26): Maps clearly helps the strong-name and street photos, adds no confident
wrong matches on the ambiguous ones (e13, e11), and actually gets used. The control (e22) should change little.
`;
}
