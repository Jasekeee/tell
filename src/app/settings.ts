/**
 * Tunable product settings. Defaults live here; Remote Config (backend.ts) may override them.
 * Nothing here can change WHERE things run: pixels stay ONLY_ON_DEVICE and the cloud gets clue
 * text only, whatever the values are.
 */
export interface Settings {
  /** "Safe to post" needs the measured guess at least this far away (with GPS). */
  safeDistanceM: number;
  /** A clue counts as strong (numbered, hidden by default, triggers a re-test) from this confidence. */
  strongMinConfidence: number;
  /** Re-run the stranger test when the closer look finds new strong clues. */
  retestOnNewClues: boolean;
  /** Kept for old Remote Config templates. Ignored: Maps grounding is ALWAYS limited to photos with GPS (src/app/maps.ts). */
  groundingGpsOnly: boolean;
  /** Optional replacement for the attacker's instructions. Must contain {clues}. Empty = built-in. */
  attackerPrompt: string;
  /** Optional replacement for the on-device extraction prompt. Empty = built-in. */
  extractPrompt: string;
}

export const settings: Settings = {
  safeDistanceM: 5_000,
  strongMinConfidence: 0.5,
  retestOnNewClues: true,
  groundingGpsOnly: true,
  attackerPrompt: '',
  extractPrompt: '',
};

export function applySettings(o: Partial<Settings>) {
  const ok = <K extends keyof Settings>(k: K, v: unknown): v is Settings[K] => typeof v === typeof settings[k];
  for (const [k, v] of Object.entries(o) as [keyof Settings, unknown][]) {
    if (!ok(k, v)) continue;
    if (k === 'attackerPrompt' && v && !String(v).includes('{clues}')) continue; // must keep the clue slot
    if (k === 'safeDistanceM' && !(Number(v) >= 500 && Number(v) <= 1_000_000)) continue;
    if (k === 'strongMinConfidence' && !(Number(v) >= 0 && Number(v) <= 1)) continue;
    (settings as unknown as Record<string, unknown>)[k] = v;
  }
}
