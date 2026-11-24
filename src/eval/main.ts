/**
 * EVAL-ONLY page (eval.html, dev server only — not part of the production build).
 * Exposes the real product pipeline on `window.tellEval` so scripts/eval.mjs can drive it inside
 * a Gemini-Nano-enabled Chrome.
 */
import { getGenerativeModel, InferenceMode, Schema } from 'firebase/ai';
import { ai } from '../firebase';
import { installNetWatch } from '../netwatch';
import { extract, prepareOnDevice, mergeClues, type Clue } from '../extract';
import { runAttacker } from '../attack';
import { setAttackerOverride, type AttackerConfig } from '../config';

if (!import.meta.env.DEV) throw new Error('eval page is dev-only');
installNetWatch();

function b64ToFile(b64: string, name: string): File {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new File([bytes], name, { type: 'image/jpeg' });
}

const GRADE_SCHEMA = Schema.object({
  properties: {
    verdicts: Schema.array({
      items: Schema.object({
        properties: {
          index: Schema.integer(),
          verdict: Schema.enumString({ enum: ['correct', 'partially_correct', 'misread', 'not_present'] }),
        },
      }),
    }),
    missed: Schema.array({ items: Schema.string() }),
  },
});

/** Cloud grader — EVAL ONLY, public Commons photos only. */
async function cloudGrade(b64: string, clues: Clue[], model: string) {
  const m = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: {
      model,
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: GRADE_SCHEMA,
        thinkingConfig: { thinkingLevel: 'LOW' },
      },
    },
  });
  const list = clues.map((c, i) => `${i}. [${c.type}] "${c.text}" (region: ${c.region})`).join('\n') || '(none)';
  const prompt = `You are grading an on-device model that extracted location clues from this photo.
For each extracted clue decide:
- correct: really visible, and any text is read exactly (case/punctuation differences OK)
- partially_correct: really visible, but text has minor errors or the description is vague
- misread: something is there but the text/description is clearly wrong
- not_present: hallucinated, not in the photo
Also list "missed": location-relevant clues a careful human can see that the extractor did not report
(readable street names, building numbers, business/school names, landmarks). Be strict and concise.
Extracted clues:
${list}`;
  const t0 = performance.now();
  const r = await m.generateContent([prompt, { type: 'inlineData', inlineData: { data: b64, mimeType: 'image/jpeg' } }]);
  return { latencyMs: Math.round(performance.now() - t0), ...JSON.parse(r.response.text()) };
}

declare global {
  interface Window {
    tellEval: typeof api;
  }
}

const api = {
  prepare: () => prepareOnDevice(() => {}),
  availability: async () =>
    typeof LanguageModel === 'undefined' ? 'no-api' : await LanguageModel.availability(),
  extract: async (b64: string, mode: 'full' | 'tiles') => extract(b64ToFile(b64, 'eval.jpg'), mode),
  merge: (a: Clue[], b: Clue[]) => mergeClues([a, b]),
  attack: async (clues: Clue[], cfg: Partial<AttackerConfig>) => {
    setAttackerOverride(cfg);
    const r = await runAttacker(clues);
    return { ...r, sentPrompt: undefined, raw: undefined }; // keep runner output small
  },
  grade: cloudGrade,
};
window.tellEval = api;
document.body.dataset.ready = '1';
