#!/usr/bin/env node
// Re-downloads the evaluation photos listed in eval/dataset.json into eval/photos/<id>.jpg.
// Usage: node scripts/fetch-eval-photos.mjs [--force]
// No dependencies. Files that already exist are skipped unless --force is given.
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const UA = 'TellEval/0.1 (hackathon evaluation script)';
const DELAY_MS = 300;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const datasetPath = join(root, 'eval', 'dataset.json');
const outDir = join(root, 'eval', 'photos');
const force = process.argv.includes('--force');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exists = (p) => stat(p).then((s) => s.size > 0, () => false);

async function download(url, attempts = 4) {
  for (let i = 1; ; i++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.ok) return Buffer.from(await res.arrayBuffer());
    if (i >= attempts || (res.status !== 429 && res.status < 500)) throw new Error(`HTTP ${res.status}`);
    await sleep(2000 * i); // back off on rate limiting / server errors
  }
}

const items = JSON.parse(await readFile(datasetPath, 'utf8'));
await mkdir(outDir, { recursive: true });

let ok = 0, skipped = 0, failed = 0;
for (const item of items) {
  const dest = join(outDir, `${item.id}.jpg`);
  if (!force && (await exists(dest))) { skipped++; continue; }
  try {
    const buf = await download(item.imageUrl);
    await writeFile(dest, buf);
    ok++;
    console.log(`ok    ${item.id}  ${(buf.length / 1024).toFixed(0)} KB`);
  } catch (err) {
    failed++;
    console.error(`FAIL  ${item.id}  ${err.message}  ${item.imageUrl}`);
  }
  await sleep(DELAY_MS);
}
console.log(`done: ${ok} downloaded, ${skipped} already present, ${failed} failed (of ${items.length})`);
process.exitCode = failed ? 1 : 0;
