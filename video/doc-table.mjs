#!/usr/bin/env node
// Rewrites the "## Script" section of docs/video.md from video/edl.json, so the doc and the edit never drift apart.
//   node video/doc-table.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const e = JSON.parse(readFileSync(path.join(ROOT, 'video/edl.json'), 'utf8'));
const docPath = path.join(ROOT, 'docs/video.md');
const doc = readFileSync(docPath, 'utf8');
const fill = (s) => s.replace(/\{\{(\w+)\}\}/g, (_, k) => (e.vars[k]?.value != null ? `**${e.vars[k].value}**` : '**[from real take]**'));
const clock = (x) => `${Math.floor(x / 60)}:${(x % 60).toFixed(1).padStart(4, '0')}`.replace(/\.0$/, '');
const active = (x) => (!x.onlyIf || e.flags?.[x.onlyIf]) && (!x.unless || !e.flags?.[x.unless]);

let t = 0, optional = 0;
const rows = [];
for (const s of e.segments.filter(active)) {
  const src = s.kind === 'card' ? `card (${s.card.template})` : `${s.file}${s.mark ? ` at "${s.mark}"${s.off ? ` ${s.off > 0 ? '+' : ''}${s.off} s` : ''}` : s.in != null ? ` from ${s.in} s` : ''}`;
  const extras = [s.crop && !s.crop.fit ? `zoom ${(1920 / (s.crop.w ?? 1280)).toFixed(2)}x` : '', s.speed ? `${s.speed}x speed` : '', s.badge ? `badge "${s.badge.text}"` : ''].filter(Boolean).join(' · ');
  const voice = (s.captions ?? []).filter(active).map((c) => fill(c.text)).join(' ');
  rows.push(`| ${s.id} | ${s.optional ? 'optional' : clock(t)} | ${s.dur} s | ${src}${extras ? ` · ${extras}` : ''} | ${(s.what ?? '').replace(/\|/g, '/')} | ${voice} |`);
  if (s.optional) optional += s.dur; else t += s.dur;
}
const section = `## Script (${clock(t)}${optional ? `; ${clock(t + optional)} once the owner's real-iPhone slot is filled` : ''})

Generated from \`video/edl.json\` by \`node video/doc-table.mjs\`. "Voice" = the burned-in captions (and the draft TTS).
Numbers come from the takes' \`.take.json\` (see the takes table above).

| Seg | Starts | Length | Footage | What's on screen | Voice |
|---|---|---|---|---|---|
${rows.join('\n')}

`;
const a = doc.indexOf('## Script'), b = doc.indexOf("## Don'ts");
if (a < 0 || b < 0) throw new Error('docs/video.md needs a "## Script" and a "## Don\'ts" heading');
writeFileSync(docPath, doc.slice(0, a) + section + doc.slice(b));
console.log(`docs/video.md script table: ${rows.length} segments, ${clock(t)}`);
