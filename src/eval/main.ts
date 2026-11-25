/**
 * EVAL-ONLY page (eval.html, dev server only, not part of the production build).
 * - Click "Quick" or "Run all" in any Gemini-Nano-enabled Chrome, or
 * - drive it over CDP with scripts/eval.mjs (adds an independent CDP network spy).
 * A running eval survives a page reload: the plan is kept in localStorage and resumes automatically,
 * and results are saved to results/eval-raw.json after every step.
 */
import { installNetWatch } from '../netwatch';
import { prepareOnDevice } from '../extract';
import { runAll, loadState, stepsDone, QUICK_SET } from './runner';

if (!import.meta.env.DEV) throw new Error('eval page is dev-only');
installNetWatch();

const PLAN_KEY = 'tell-eval-plan';
interface Plan {
  only?: string[];
  force?: boolean;
  label: string;
}

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const logEl = $('log');
const log = (m: string) => {
  logEl.textContent += m + '\n';
  logEl.scrollTop = logEl.scrollHeight;
  console.info('[eval]', m);
};

async function status() {
  const a =
    typeof LanguageModel === 'undefined'
      ? 'no LanguageModel API in this browser'
      : await LanguageModel.availability({ expectedInputs: [{ type: 'image' }, { type: 'text', languages: ['en'] }] });
  $('status').textContent = `Gemini Nano: ${a}`;
  return a;
}

async function showSaved() {
  const { dataset, done } = await loadState();
  const line = (ids: string[]) => ids.map((id) => `${id} ${stepsDone(done[id])}/6`).join(' · ');
  const quickDone = QUICK_SET.filter((id) => stepsDone(done[id]) === 6).length;
  $('saved').textContent =
    `Saved so far: quick set ${quickDone}/${QUICK_SET.length} photos complete. ` +
    `Quick: ${line(QUICK_SET)}. All: ${dataset.filter((d) => stepsDone(done[d.id]) === 6).length}/${dataset.length} complete.`;
}

let running = false;
async function start(plan: Plan) {
  if (running) return;
  running = true;
  localStorage.setItem(PLAN_KEY, JSON.stringify({ ...plan, force: false })); // a resume never re-does finished work
  for (const b of ['quick', 'run'] as const) $<HTMLButtonElement>(b).disabled = true;
  document.body.dataset.state = 'running';
  try {
    if ((await status()) !== 'available') {
      log('Gemini Nano is not available yet. Click "Prepare" and wait until it says "available".');
      localStorage.removeItem(PLAN_KEY);
      return;
    }
    log(`— ${plan.label} —`);
    // Ask Chrome not to discard this tab while it works (best effort).
    const work = () => runAll({ force: plan.force, only: plan.only }, log);
    if (navigator.locks) await navigator.locks.request('tell-eval-running', work);
    else await work();
    localStorage.removeItem(PLAN_KEY);
  } catch (e) {
    log('FATAL ' + String((e as Error).message));
  } finally {
    running = false;
    for (const b of ['quick', 'run'] as const) $<HTMLButtonElement>(b).disabled = false;
    document.body.dataset.state = 'done';
    void showSaved();
  }
}

const onlyField = () => {
  const v = $<HTMLInputElement>('only').value.trim();
  return v ? v.split(/[\s,]+/) : undefined;
};

$('prepare').onclick = async () => {
  $('status').textContent = 'Preparing…';
  try {
    await prepareOnDevice((p) => ($('status').textContent = `Downloading Gemini Nano ${Math.round(p * 100)}%`));
  } catch (e) {
    log(String((e as Error).message));
  }
  await status();
};
$('quick').onclick = () => start({ only: QUICK_SET, label: `Quick eval: ${QUICK_SET.length} photos` });
$('run').onclick = () =>
  start({ only: onlyField(), force: $<HTMLInputElement>('force').checked, label: 'Full eval' });
$('stop').onclick = () => {
  localStorage.removeItem(PLAN_KEY);
  log('Stopping: reloading the page. Saved results are kept.');
  location.reload();
};

void (async () => {
  await status();
  await showSaved();
  const saved = localStorage.getItem(PLAN_KEY);
  if (saved) {
    const plan = JSON.parse(saved) as Plan;
    log(`Page was reloaded during "${plan.label}". Resuming in 3 s from the saved results…`);
    await new Promise((r) => setTimeout(r, 3000));
    if (localStorage.getItem(PLAN_KEY)) void start(plan);
  }
})();
document.body.dataset.ready = '1';
