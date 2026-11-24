/**
 * EVAL-ONLY page (eval.html, dev server only, not part of the production build).
 * - Click "Run evaluation" in any Gemini-Nano-enabled Chrome, or
 * - drive it over CDP with scripts/eval.mjs (adds an independent CDP network spy).
 */
import { installNetWatch } from '../netwatch';
import { prepareOnDevice } from '../extract';
import { runAll } from './runner';

if (!import.meta.env.DEV) throw new Error('eval page is dev-only');
installNetWatch();

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const logEl = $('log');
const log = (m: string) => {
  logEl.textContent += m + '\n';
  logEl.scrollTop = logEl.scrollHeight;
  console.info('[eval]', m);
};

async function status() {
  const a = typeof LanguageModel === 'undefined' ? 'no LanguageModel API in this browser' : await LanguageModel.availability({ expectedInputs: [{ type: 'image' }, { type: 'text', languages: ['en'] }] });
  $('status').textContent = `Gemini Nano: ${a}`;
  return a;
}

$('prepare').onclick = async () => {
  $('status').textContent = 'Preparing…';
  try {
    await prepareOnDevice((p) => ($('status').textContent = `Downloading Gemini Nano ${Math.round(p * 100)}%`));
  } catch (e) {
    log(String((e as Error).message));
  }
  await status();
};

$('run').onclick = async () => {
  const btn = $<HTMLButtonElement>('run');
  btn.disabled = true;
  document.body.dataset.state = 'running';
  try {
    if ((await status()) !== 'available') {
      log('Gemini Nano is not available yet. Click "Prepare" and wait until it says "available".');
      return;
    }
    const only = $<HTMLInputElement>('only').value.trim();
    await runAll({ force: $<HTMLInputElement>('force').checked, only: only ? only.split(/[\s,]+/) : undefined }, log);
  } catch (e) {
    log('FATAL ' + String((e as Error).message));
  } finally {
    btn.disabled = false;
    document.body.dataset.state = 'done';
  }
};

void status();
document.body.dataset.ready = '1';
