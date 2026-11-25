/**
 * EVAL-ONLY cloud grader. It sends PUBLIC Wikimedia Commons eval photos to Gemini to judge the
 * extracted clues. Never imported by the product, which never uploads user photos.
 */
import { getGenerativeModel, InferenceMode, Schema } from 'firebase/ai';
import { ai } from '../firebase';
import type { Clue } from '../extract';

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

export async function cloudGrade(b64: string, clues: Clue[], model: string, timeoutMs = 60_000) {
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
  }, { timeout: timeoutMs });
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
