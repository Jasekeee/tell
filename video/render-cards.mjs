// Renders cards, placeholder cards, caption overlays and the draft stamp to 1920x1080 PNGs, using
// video/cards/card.html and the app's own fonts. Launches a THROWAWAY headless Chrome (Playwright's temp
// profile). It never attaches to the Nano Chrome on :9333 and never touches ~/.tell-eval-chrome.
//
//   jobs: [{ out: 'abs/path.png', card: { template, ... }, transparent?: bool }]
//   usage from code: await renderAll(jobs, vars)    (assemble.mjs calls this)
import { createRequire } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import path from 'node:path';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(HERE, '..', 'package.json'));
const { chromium } = require('playwright-core');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export async function renderAll(jobs, vars) {
  const browser = await chromium.launch(existsSync(CHROME) ? { executablePath: CHROME, headless: true } : { channel: 'chrome', headless: true });
  const warnings = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
    // block anything that isn't a local file: the cards must render offline from the repo
    await page.route('**/*', (r) => (r.request().url().startsWith('file:') ? r.continue() : r.abort()));
    await page.goto(pathToFileURL(path.join(HERE, 'cards', 'card.html')).href);
    for (const job of jobs) {
      await page.evaluate(([card, v]) => window.renderCard(card, v), [job.card, vars]);
      const issues = await page.evaluate(() => {
        const out = [];
        const fontsOk = document.fonts.check('600 40px "Barlow Semi Condensed"') && document.fonts.check('400 40px "Atkinson Hyperlegible"');
        if (!fontsOk) out.push('brand fonts not loaded');
        const content = document.querySelector('.content, .box');
        if (content) {
          const c = content.getBoundingClientRect();
          for (const el of content.querySelectorAll('*')) {
            const r = el.getBoundingClientRect();
            if (r.width && (r.bottom > c.bottom + 1 || r.right > c.right + 1)) { out.push(`overflow: <${el.tagName.toLowerCase()}> "${(el.textContent || '').trim().slice(0, 40)}"`); break; }
          }
        }
        const cap = document.querySelector('.cap span');
        if (cap && cap.getBoundingClientRect().height > (cap.parentElement.classList.contains('right') ? 220 : 150)) out.push(`caption is more than 2 lines: "${cap.textContent.slice(0, 60)}"`);
        return out;
      });
      for (const i of issues) warnings.push(`${path.basename(job.out)}: ${i}`);
      await page.screenshot({ path: job.out, omitBackground: !!job.transparent });
    }
    for (const e of errs) warnings.push(`page error: ${e}`);
  } finally {
    await browser.close();
  }
  return warnings;
}
