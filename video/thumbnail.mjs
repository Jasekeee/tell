#!/usr/bin/env node
// Thumbnail for the final film: the shrinking ring + the take's real number, in the brand style.
//   node video/thumbnail.mjs            -> videos/final/thumbnail-1280x720.png (number from video/edl.json vars.hook_distance)
//   node video/thumbnail.mjs --out x.png
import { readFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { renderAll } from './render-cards.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const args = process.argv.slice(2);
const out = args.includes('--out') ? path.resolve(args[args.indexOf('--out') + 1]) : path.join(ROOT, 'videos', 'final', 'thumbnail-1280x720.png');
const edl = JSON.parse(readFileSync(process.env.EDL ?? path.join(HERE, 'edl.json'), 'utf8'));
const d = edl.vars.hook_distance?.value;
if (!d) { console.error('vars.hook_distance is empty: fill it from the real take first.'); process.exit(1); }
const [, num, unit] = String(d).match(/^([\d.,]+)\s*(\S+)$/) ?? [];
if (!num) { console.error(`Can't read "${d}"`); process.exit(1); }
mkdirSync(path.dirname(out), { recursive: true });
const big = out.replace(/\.png$/, '.1080.png');
const warn = await renderAll([{ out: big, card: { template: 'thumb', num, unit } }], {});
for (const w of warn) console.warn('WARN', w);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', big, '-vf', 'scale=1280:720:flags=lanczos', out]);
execFileSync('rm', [big]);
console.log(path.relative(ROOT, out), `(${num} ${unit})`);
