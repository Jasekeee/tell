// Renders front-door.svg to a 1600x1200 JPEG with headless Chrome and prints
// the pixel bounding boxes of the three clue regions used by the app fixture.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const require = createRequire(here('../../package.json'));
const { chromium } = require('playwright-core');

const browser = await chromium.launch({
  executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless: true,
});
const page = await browser.newPage({ viewport: { width: 1600, height: 1200 } });
await page.goto(new URL('./front-door.svg', import.meta.url).href);
await page.screenshot({
  path: here('../../public/samples/front-door.jpg'),
  type: 'jpeg',
  quality: 90,
});

// Tight boxes around the visible clue content (text glyphs / plate / patch).
const boxes = await page.evaluate(() => {
  const box = (sel) => {
    const r = document.querySelector(sel).getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  };
  return {
    houseNumber27: null,
    streetPlate: box('#plateBody'),
    backpackCrest: box('#crestBody'),
  };
});
// The "27" is text, whose layout box includes empty em-space, so measure its
// actual ink: render the SVG with only that element visible and scan pixels.
boxes.houseNumber27 = await page.evaluate(async () => {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('width', '1600'); svg.setAttribute('height', '1200');
  svg.setAttribute('viewBox', '0 0 1600 1200');
  const t = document.querySelector('#num27Main').cloneNode(true);
  t.setAttribute('fill', '#000'); t.setAttribute('stroke', '#000');
  svg.appendChild(t);
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = new OffscreenCanvas(1600, 1200);
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, 1600, 1200).data;
  let x0 = 1600, y0 = 1200, x1 = -1, y1 = -1;
  for (let y = 0; y < 1200; y++) for (let x = 0; x < 1600; x++) {
    if (d[(y * 1600 + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
});
console.log(JSON.stringify(boxes, null, 2));
await browser.close();
