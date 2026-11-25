#!/usr/bin/env node
/** Builds results/REPORT.md from results/eval-raw.json + eval/dataset.json. */
import { readFile, writeFile } from 'node:fs/promises';

const dataset = JSON.parse(await readFile('eval/dataset.json', 'utf8'));
const raw = JSON.parse(await readFile('results/eval-raw.json', 'utf8'));
// Each section uses every photo that has that section's data (results are saved per step).
const all = dataset.map((d) => ({ d, r: raw[d.id] })).filter((x) => x.r);
const rows = all.filter((x) => x.r.full && x.r.tiles && x.r.merged); // on-device extraction done
const failed = all.filter((x) => x.r.error || Object.keys(x.r.stepErrors ?? {}).length);

const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : '—');
const sum = (a) => a.reduce((s, x) => s + x, 0);
const quant = (a, q) => {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
const secs = (ms) => (ms == null ? '—' : `${(ms / 1000).toFixed(1)} s`);
const km = (m) => (m == null ? '—' : m < 1000 ? `${m} m` : `${(m / 1000).toFixed(m < 10_000 ? 1 : 0)} km`);
const LADDER = ['none', 'country', 'region', 'city', 'district', 'street', 'door'];

// ---------- extraction ----------
function extraction(mode) {
  const src = rows.map(({ d, r }) => ({ d, x: mode === 'merged' ? r.merged : r[mode], r }));
  const ref = sum(src.map((s) => s.x.textMatch.reference));
  const found = sum(src.map((s) => s.x.textMatch.found));
  // "decisive" text = strata where text should locate the photo
  const dec = src.filter((s) => ['door', 'street'].includes(s.d.stratum));
  // keyText = the street names / building numbers that actually locate the photo (subset of visibleText)
  const decRef = sum(dec.map((s) => s.x.keyMatch.reference));
  const decFound = sum(dec.map((s) => s.x.keyMatch.found));
  let graded = null;
  if (mode !== 'merged') {
    const gs = src.filter((s) => s.x.cloudGrade);
    const v = gs.flatMap((s) => s.x.cloudGrade?.verdicts ?? []);
    const c = (k) => v.filter((x) => x.verdict === k).length;
    const bad = gs.map((s) => (s.x.cloudGrade?.verdicts ?? []).filter((x) => ['misread', 'not_present'].includes(x.verdict)).length);
    graded = {
      total: v.length,
      correct: c('correct'),
      partial: c('partially_correct'),
      misread: c('misread'),
      notPresent: c('not_present'),
      photos: gs.length,
      badPerPhoto: sum(bad) / (gs.length || 1),
      photosOver1Bad: bad.filter((b) => b > 1).length,
    };
  }
  const lat = mode === 'merged' ? [] : src.map((s) => s.x.totalMs);
  const perCall = mode === 'merged' ? [] : src.flatMap((s) => s.x.perCallMs);
  const net = mode === 'merged' ? 0 : sum(src.map((s) => s.x.cdpNetwork.length + s.x.netwatchNetwork.length));
  const sources = mode === 'merged' ? [] : [...new Set(src.flatMap((s) => s.x.inferenceSources))];
  const parseErr = mode === 'merged' ? 0 : sum(src.map((s) => s.x.parseErrors));
  const overflow = mode === 'merged' ? 0 : sum(src.map((s) => (s.x.parseErrorKinds ?? []).filter((k) => /overflow/.test(k)).length));
  return { ref, found, decRef, decFound, graded, lat, perCall, net, sources, parseErr, overflow, clues: sum(src.map((s) => s.x.clues.length)) };
}
const ex = { full: extraction('full'), tiles: extraction('tiles'), merged: extraction('merged') };

// ---------- attacker ----------
function attacker(key) {
  const a = all.filter(({ r }) => r[key]).map(({ d, r }) => ({ d, a: r[key] }));
  const dists = a.map((x) => x.a.distanceM).filter((v) => v != null);
  const within = (m) => a.filter((x) => x.a.distanceM != null && x.a.distanceM <= m).length;
  const calibrated = a.filter((x) => x.a.distanceM != null && x.a.radiusMeters && x.a.distanceM <= x.a.radiusMeters).length;
  const withCoords = a.filter((x) => x.a.distanceM != null).length;
  const levels = Object.fromEntries(LADDER.map((l) => [l, a.filter((x) => x.a.precision === l).length]));
  const genericOverclaim = a.filter((x) => x.d.stratum === 'generic' && ['street', 'door'].includes(x.a.precision)).length;
  return { n: a.length, models: [...new Set(a.map((x) => x.a.model ?? 'gemini-4-hydrogen'))], a, dists, within, calibrated, withCoords, levels, genericOverclaim, lat: a.map((x) => x.a.latencyMs) };
}
const at = { full: attacker('attackFull'), merged: attacker('attackMerged') };

// ---------- verdict ----------
const best = ex.full.decRef && ex.tiles.decRef
  ? Math.max(ex.full.decFound / ex.full.decRef, ex.tiles.decFound / ex.tiles.decRef, ex.merged.decFound / ex.merged.decRef)
  : 0;
const crit = [
  { name: 'Key-text recall: street names + house numbers in door/street photos ≥ 70% (best of full / tiles / merged)', ok: best >= 0.7, val: `${Math.round(best * 100)}%` },
  {
    name: `False clues (misread + not present) ≤ 1 per photo (cloud-graded, best mode; ${ex.full.graded.photos}/${ex.tiles.graded.photos} photos graded)`,
    // Free tier only: if the cloud grader had no quota, this is checked by hand later on 5 photos.
    pending: ex.full.graded.photos + ex.tiles.graded.photos === 0,
    ok: Math.min(ex.full.graded.badPerPhoto, ex.tiles.graded.badPerPhoto) <= 1,
    val:
      ex.full.graded.photos + ex.tiles.graded.photos === 0
        ? 'pending: manual check on 5 photos (cloud grader quota used up)'
        : `full ${ex.full.graded.badPerPhoto.toFixed(2)} · tiles ${ex.tiles.graded.badPerPhoto.toFixed(2)}`,
  },
  { name: 'Full-image extraction p50 ≤ 10 s', ok: quant(ex.full.lat, 0.5) <= 10_000, val: secs(quant(ex.full.lat, 0.5)) },
  { name: '2×2 tiles extraction p50 ≤ 30 s', ok: quant(ex.tiles.lat, 0.5) <= 30_000, val: secs(quant(ex.tiles.lat, 0.5)) },
  { name: 'Zero network requests during extraction (CDP + in-page)', ok: ex.full.net + ex.tiles.net === 0, val: `${ex.full.net + ex.tiles.net}` },
  {
    name: 'Extraction always ran on device (inferenceSource)',
    ok: [...ex.full.sources, ...ex.tiles.sources].every((s) => s === 'on_device'),
    val: [...new Set([...ex.full.sources, ...ex.tiles.sources])].join(', '),
  },
];
const decided = crit.filter((c) => !c.pending);
const passed = decided.filter((c) => c.ok).length;
const pendingCount = crit.length - decided.length;
let verdict = passed === crit.length ? 'GO' : crit[4].ok && crit[5].ok && passed >= 4 ? 'GO WITH CHANGES' : 'NO-GO';
if (pendingCount && verdict !== 'NO-GO') verdict = `${passed === decided.length ? 'GO' : 'GO WITH CHANGES'} (provisional: ${pendingCount} criterion pending)`;

// ---------- markdown ----------
const strata = ['door', 'street', 'sign', 'landmark', 'generic'];
const L = [];
L.push(`# Tell: evaluation report`);
L.push('');
L.push(`Generated ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC by \`scripts/report.mjs\`.`);
L.push(
  `On-device extraction: ${rows.length} public Wikimedia Commons photos with known camera coordinates ` +
    `(${new Set(rows.map((x) => x.d.country)).size} countries). Cloud attacker: ${at.merged.n} photos. Cloud grader: ${ex.full.graded.photos} (full) / ${ex.tiles.graded.photos} (tiles) photos.`,
);
L.push(
  `- **On-device:** Gemini Nano in Chrome 158 through Firebase AI Logic (\`ONLY_ON_DEVICE\`).`,
  `- **Cloud attacker:** ${[...new Set([...at.full.models, ...at.merged.models])].map((m) => `\`${m}\``).join(', ')} (free-tier fallback order), thinking LOW, **no grounding**. Maps grounding is planned for Nov 27.`,
  `- **Grading:** text recall uses deterministic matching against human-read reference text in \`eval/dataset.json\`. Clue correctness uses a cloud grader (\`gemini-3.8-flash\`) that sees the public photo; it runs in the eval only.`,
);
L.push('');
L.push(`## Verdict: **${verdict}**`);
L.push('');
L.push('| Criterion (set Nov 23, before any data) | Result | Pass |', '|---|---|---|');
for (const c of crit) L.push(`| ${c.name} | ${c.val} | ${c.pending ? '⏳' : c.ok ? '✅' : '❌'} |`);
L.push('');
L.push('## A. On-device clue extraction');
L.push('');
L.push('| | Full image | 2×2 tiles | Full + tiles merged |', '|---|---|---|---|');
L.push(`| Reference text read (all strata) | ${ex.full.found}/${ex.full.ref} (${pct(ex.full.found, ex.full.ref)}) | ${ex.tiles.found}/${ex.tiles.ref} (${pct(ex.tiles.found, ex.tiles.ref)}) | ${ex.merged.found}/${ex.merged.ref} (${pct(ex.merged.found, ex.merged.ref)}) |`);
L.push(`| Key locating text read (street names + numbers, door + street strata) | ${ex.full.decFound}/${ex.full.decRef} (${pct(ex.full.decFound, ex.full.decRef)}) | ${ex.tiles.decFound}/${ex.tiles.decRef} (${pct(ex.tiles.decFound, ex.tiles.decRef)}) | ${ex.merged.decFound}/${ex.merged.decRef} (${pct(ex.merged.decFound, ex.merged.decRef)}) |`);
L.push(`| Clues reported | ${ex.full.clues} | ${ex.tiles.clues} | ${ex.merged.clues} |`);
const g = (m) => ex[m].graded;
L.push(`| Cloud-graded correct / partial | ${g('full').correct} / ${g('full').partial} of ${g('full').total} | ${g('tiles').correct} / ${g('tiles').partial} of ${g('tiles').total} | — |`);
L.push(`| Misread / not present (hallucinated) | ${g('full').misread} / ${g('full').notPresent} | ${g('tiles').misread} / ${g('tiles').notPresent} | — |`);
L.push(`| False clues per photo (avg) | ${g('full').badPerPhoto.toFixed(2)} | ${g('tiles').badPerPhoto.toFixed(2)} | — |`);
L.push(`| Latency p50 / p90 (whole photo) | ${secs(quant(ex.full.lat, 0.5))} / ${secs(quant(ex.full.lat, 0.9))} | ${secs(quant(ex.tiles.lat, 0.5))} / ${secs(quant(ex.tiles.lat, 0.9))} | — |`);
L.push(`| Latency p50 per Nano call | ${secs(quant(ex.full.perCall, 0.5))} | ${secs(quant(ex.tiles.perCall, 0.5))} | — |`);
L.push(`| JSON parse errors (of which context overflow) | ${ex.full.parseErr} (${ex.full.overflow}) | ${ex.tiles.parseErr} (${ex.tiles.overflow}) | — |`);
L.push(`| Network requests during extraction | **${ex.full.net}** | **${ex.tiles.net}** | — |`);
L.push('');
L.push('### Reference-text recall by stratum');
L.push('', '| Stratum | Photos | Full | Tiles | Merged |', '|---|---|---|---|---|');
for (const s of strata) {
  const xs = rows.filter((x) => x.d.stratum === s);
  const f = (m) => {
    const ref = sum(xs.map((x) => (m === 'merged' ? x.r.merged : x.r[m]).textMatch.reference));
    const fd = sum(xs.map((x) => (m === 'merged' ? x.r.merged : x.r[m]).textMatch.found));
    return ref ? `${fd}/${ref} (${pct(fd, ref)})` : 'n/a';
  };
  L.push(`| ${s} | ${xs.length} | ${f('full')} | ${f('tiles')} | ${f('merged')} |`);
}
L.push('');
L.push('## B. Cloud attacker (clue text only, no grounding): provisional');
L.push('');
L.push('| | Clues from full image | Clues from full + tiles |', '|---|---|---|');
for (const [label, fn] of [
  ['Photos with attacker result', (x) => `${x.n}`],
  ['Median distance error', (x) => km(quant(x.dists, 0.5))],
  ['≤ 100 m (door/street)', (x) => `${x.within(100)} (${pct(x.within(100), x.n)})`],
  ['≤ 1 km (neighbourhood)', (x) => `${x.within(1000)} (${pct(x.within(1000), x.n)})`],
  ['≤ 25 km (city)', (x) => `${x.within(25_000)} (${pct(x.within(25_000), x.n)})`],
  ['≤ 200 km (region)', (x) => `${x.within(200_000)} (${pct(x.within(200_000), x.n)})`],
  ['Truth inside claimed radius (calibration)', (x) => `${x.calibrated}/${x.withCoords}`],
  ['Generic photos over-claimed as street/door', (x) => `${x.genericOverclaim}`],
  ['Latency p50', (x) => secs(quant(x.lat, 0.5))],
]) L.push(`| ${label} | ${fn(at.full)} | ${fn(at.merged)} |`);
L.push('', '**Claimed precision levels** (full+tiles): ' + LADDER.map((l) => `${l} ${at.merged.levels[l]}`).join(' · '));
L.push('');
L.push('## Per photo');
L.push('', '| ID | Stratum | Country | Text full | Text tiles | False clues full/tiles | Full | Tiles | Attacker (merged) | Distance error |', '|---|---|---|---|---|---|---|---|---|---|');
for (const { d, r } of rows) {
  const bad = (m) => (r[m].cloudGrade ? r[m].cloudGrade.verdicts.filter((v) => ['misread', 'not_present'].includes(v.verdict)).length : '–');
  L.push(
    `| [${d.id}](${d.pageUrl}) | ${d.stratum} | ${d.country} | ${r.full.textMatch.found}/${r.full.textMatch.reference} | ${r.tiles.textMatch.found}/${r.tiles.textMatch.reference} | ${bad('full')}/${bad('tiles')} | ${secs(r.full.totalMs)} | ${secs(r.tiles.totalMs)} | ${r.attackMerged?.precision ?? '–'} | ${km(r.attackMerged?.distanceM)} |`,
  );
}
if (failed.length) {
  L.push('', '### Failed runs');
  for (const { d, r } of failed)
    L.push(`- ${d.id}: ${[r.error, ...Object.entries(r.stepErrors ?? {}).map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join(' · ').slice(0, 300)}`);
}
L.push('');
L.push('## Method notes');
L.push(
  '- **Photos:** public places only, from Wikimedia Commons. The camera location comes from the file\'s `{{Location}}` coordinates. License and author for each photo are in `eval/dataset.json`; download them with `node scripts/fetch-eval-photos.mjs`.',
  '- **Pipeline:** the evaluation runs the product\'s own code (`src/extract.ts`, `src/attack.ts`) inside Chrome 158 with Gemini Nano, from the dev-only page `eval.html` (optionally driven over CDP by `scripts/eval.mjs`). Results are saved per step; a photo can have on-device data without cloud data when the free-tier quota ran out.',
  '- **Network check:** every extraction is watched by two independent observers, a CDP request listener and the in-page `netwatch`. `data:` URLs are excluded, because the SDK decodes the image locally through `fetch(data:…)`.',
  '- **Text recall:** a reference string counts as read if every token appears in some clue (numbers exact, words ≤20% edit distance).',
  '- **Privacy of guesses:** guessed coordinates are used only to compute the distance error and are never stored.',
);
await writeFile('results/REPORT.md', L.join('\n') + '\n');
console.log(`REPORT.md written: ${rows.length} photos, verdict ${verdict} (${passed}/${decided.length} decided criteria passed)`);
