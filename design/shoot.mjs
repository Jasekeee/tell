// Renders every design screen to PNG with a headless Chrome (separate temp profile, never the user's),
// then checks each screen for: overlapping tags / Hidden labels / ring labels / stamps, text clipped
// by the frame, and text rendered smaller than the floor (web 14 px, iOS 13 px).
// Usage: node shoot.mjs [w1,w2,...] [light,dark]     (needs `python3 -m http.server 8790` here)
import { createRequire } from 'node:module';
const require = createRequire('/Users/zhasulanmedetkhan/tell/package.json');
const { chromium } = require('playwright-core');
const base = 'http://localhost:8790/screens.html';
export const SCREENS = ['w1', 'w2', 'w3', 'w3b', 'w4', 'w5', 'w6', 'w7', 'i1', 'i2', 'i3', 'i4', 'i5', 'i6'];
const jobs = (process.argv[2] ?? SCREENS.join(',')).split(',');
const themes = (process.argv[3] ?? 'light,dark').split(',');
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
let problems = 0;
for (const theme of themes) for (const s of jobs) {
  const ios = s.startsWith('i');
  const page = await browser.newPage({ viewport: ios ? { width: 440, height: 956 } : { width: 1440, height: 900 }, deviceScaleFactor: ios ? 2 : 1.5 });
  const errs = [];
  page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(`${base}?s=${s}&theme=${theme}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const issues = await page.evaluate((floor) => {
    const out = [];
    const frame = document.querySelector('.web, .ios');
    const fr = frame.getBoundingClientRect();
    const tall = frame.classList.contains('tall');
    const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
    const name = (el) => `${el.tagName.toLowerCase()}.${[...el.classList].join('.')} "${(el.textContent || '').trim().slice(0, 28)}"`;
    // 1. overlaps between things that must never touch
    const marks = [...document.querySelectorAll('.photo .tags, .hidden-lab, .ring-lab, .stamp')].filter(vis);
    for (let i = 0; i < marks.length; i++) for (let j = i + 1; j < marks.length; j++) {
      const a = marks[i].getBoundingClientRect(), b = marks[j].getBoundingClientRect();
      const ox = Math.min(a.right, b.right) - Math.max(a.left, b.left), oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ox > 1 && oy > 1) out.push(`OVERLAP ${name(marks[i])} x ${name(marks[j])}`);
    }
    // a clue outline must not cut through a Hidden label
    for (const lab of document.querySelectorAll('.hidden-lab')) for (const reg of document.querySelectorAll('.region:not(.anchor)')) {
      const l = lab.getBoundingClientRect(), g = reg.getBoundingClientRect();
      const hit = l.right > g.left && l.left < g.right && l.bottom > g.top && l.top < g.bottom;
      const inside = l.left >= g.left + 4 && l.right <= g.right - 4 && l.top >= g.top + 4 && l.bottom <= g.bottom - 4;
      if (hit && !inside) out.push(`OUTLINE CROSSES ${name(lab)}`);
    }
    // the photo must keep its real shape (clue boxes are % of it)
    for (const ph of document.querySelectorAll('.photo')) {
      const img = ph.querySelector('img'), r = ph.getBoundingClientRect();
      if (img.naturalWidth && Math.abs(r.height - r.width * img.naturalHeight / img.naturalWidth) > 2) out.push(`PHOTO SQUASHED ${r.width.toFixed(0)}x${r.height.toFixed(0)}`);
    }
    // iOS sheet: content must end above the dock, with a little air
    const dock = document.querySelector('.ext .dock'), body = document.querySelector('.ext .body');
    if (dock && body && body.lastElementChild) {
      const gap = dock.getBoundingClientRect().top - body.lastElementChild.getBoundingClientRect().bottom;
      if (gap < 4) out.push(`CONTENT RUNS UNDER THE DOCK by ${(-gap).toFixed(0)}px`);
    }
    // tags must not leave the photo
    for (const t of document.querySelectorAll('.photo .tags')) {
      const p = t.closest('.photo').getBoundingClientRect(), r = t.getBoundingClientRect();
      if (r.top < p.top - 0.5 || r.left < p.left - 0.5 || r.right > p.right + 0.5) out.push(`TAG OUTSIDE PHOTO ${name(t)}`);
    }
    // 2. text: clipped by the frame, or below the floor
    let min = 99;
    const walker = document.createTreeWalker(frame, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (!n.textContent.trim()) continue;
      const el = n.parentElement;
      if (!vis(el) || el.closest('.status')) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (!r.width) continue;
      let px = parseFloat(getComputedStyle(el).fontSize);
      if (el instanceof SVGElement) { const svg = el.ownerSVGElement; px = parseFloat(el.getAttribute('font-size') || px) * svg.getBoundingClientRect().width / svg.viewBox.baseVal.width; }
      if (px < min) min = px;
      if (px < floor - 0.05) out.push(`SMALL ${px.toFixed(1)}px ${name(el)}`);
      if (!tall && (r.bottom > fr.bottom + 0.5 || r.right > fr.right + 0.5)) out.push(`CLIPPED ${name(el)}`);
      // clipped by an overflow:hidden ancestor (other than the photo)
      for (let a = el.parentElement; a && a !== frame; a = a.parentElement) {
        const cs = getComputedStyle(a);
        if ((cs.overflow === 'hidden' || cs.overflowY === 'hidden') && !a.classList.contains('photo')) {
          const ar = a.getBoundingClientRect();
          if (r.bottom > ar.bottom + 0.5 || r.right > ar.right + 0.5) { out.push(`CLIPPED by ${a.className}: ${name(el)}`); break; }
        }
      }
    }
    out.push(`min text ${min.toFixed(1)}px`);
    return out;
  }, ios ? 13 : 14);
  const tall = await page.evaluate(() => !!document.querySelector('.web.tall'));
  await page.screenshot({ path: `shots/${s}-${theme}.png`, fullPage: tall });
  const bad = issues.filter((x) => !x.startsWith('min text'));
  problems += bad.length + errs.length;
  console.log(`${s.padEnd(4)} ${theme.padEnd(5)} ${errs.length ? 'ERRORS ' + errs.join(' | ') : 'ok'}  ${issues.at(-1)}${bad.length ? '\n   ' + bad.join('\n   ') : ''}`);
  await page.close();
}
await browser.close();
console.log(problems ? `${problems} problem(s)` : 'No overlaps, clipping or small text found.');
