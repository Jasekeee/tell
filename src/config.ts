/**
 * Single place for tunable settings. Later, swap the source of these values to
 * Firebase Remote Config inside getAttackerConfig() — callers don't change.
 */
export type GroundingMode = 'none' | 'googleSearch' | 'googleMaps';

export const GROUNDING_MODES: GroundingMode[] = ['none', 'googleSearch', 'googleMaps'];

export interface AttackerConfig {
  model: string;
  grounding: GroundingMode;
}

// Verified against firebase.google.com/docs/ai-logic/models (Nov 2026):
// stable, billing not required, supports Grounding with Google Maps.
const DEFAULT_MODEL = 'gemini-4-hydrogen';

let override: Partial<AttackerConfig> = {};

/** Debug-panel override (spike only). */
export function setAttackerOverride(o: Partial<AttackerConfig>) {
  override = { ...override, ...o };
}

function envGrounding(): GroundingMode {
  const v = import.meta.env.VITE_ATTACKER_GROUNDING as string | undefined;
  return GROUNDING_MODES.includes(v as GroundingMode) ? (v as GroundingMode) : 'none';
}

export function getAttackerConfig(): AttackerConfig {
  return {
    model: override.model ?? (import.meta.env.VITE_ATTACKER_MODEL as string | undefined) ?? DEFAULT_MODEL,
    grounding: override.grounding ?? envGrounding(),
  };
}
