/** Is Gemini Nano usable in this browser? Reads Chrome's own status; no inference, no network. */
import { prepareOnDevice } from '../extract';
import { MOCK_DEVICE } from './engine';

export type ReaderState = 'available' | 'downloadable' | 'downloading' | 'unavailable';
interface LanguageModelStatic {
  availability(o: unknown): Promise<string>;
}

export async function checkReader(): Promise<ReaderState> {
  if (MOCK_DEVICE) return 'available';
  const LM = (globalThis as unknown as { LanguageModel?: LanguageModelStatic }).LanguageModel;
  if (!LM) return 'unavailable';
  try {
    const a = await LM.availability({
      expectedInputs: [{ type: 'image' }, { type: 'text', languages: ['en'] }],
      expectedOutputs: [{ type: 'text', languages: ['en'] }],
    });
    return a === 'available' || a === 'downloadable' || a === 'downloading' ? a : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/** Needs a click (Chrome requires a user gesture to start the download). */
export const prepareReader = (onProgress: (p: number) => void) => prepareOnDevice(onProgress);
