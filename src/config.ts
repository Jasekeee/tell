/**
 * Single place for tunable settings. Later, swap the source of these values to
 * Firebase Remote Config inside getAttackerConfig() — callers don't change.
 */
export type GroundingMode = 'none' | 'googleSearch' | 'googleMaps';

export const GROUNDING_MODES: GroundingMode[] = ['none', 'googleSearch', 'googleMaps'];

export type ThinkingSetting = 'default' | 'MINIMAL' | 'LOW' | 'MEDIUM' | 'HIGH';
export const THINKING_SETTINGS: ThinkingSetting[] = ['default', 'MINIMAL', 'LOW', 'MEDIUM', 'HIGH'];

export interface AttackerConfig {
  model: string;
  grounding: GroundingMode;
  thinking: ThinkingSetting;
}

// Verified against firebase.google.com/docs/ai-logic/models (Nov 2026):
// stable, billing not required, supports Grounding with Google Maps.
const DEFAULT_MODEL = 'gemini-4-hydrogen';

// LOW: Nov 23 test — ambiguous clues took 71 s with the model's default thinking vs 9.8 s on LOW,
// with the same answer; clear clues were door-level in ~6-8 s either way (see CLAUDE.md).
const DEFAULT_THINKING: ThinkingSetting = 'LOW';

let override: Partial<AttackerConfig> = {};

/** Debug-panel override (spike only). */
export function setAttackerOverride(o: Partial<AttackerConfig>) {
  override = { ...override, ...o };
}

function envGrounding(): GroundingMode {
  const v = import.meta.env.VITE_ATTACKER_GROUNDING as string | undefined;
  return GROUNDING_MODES.includes(v as GroundingMode) ? (v as GroundingMode) : 'none';
}

function envThinking(): ThinkingSetting {
  const v = import.meta.env.VITE_ATTACKER_THINKING;
  return THINKING_SETTINGS.includes(v as ThinkingSetting) ? (v as ThinkingSetting) : DEFAULT_THINKING;
}

export function getAttackerConfig(): AttackerConfig {
  return {
    // `||` not `??`: an empty `VITE_ATTACKER_MODEL=` line in .env.local must fall back to the default.
    model: override.model || import.meta.env.VITE_ATTACKER_MODEL || DEFAULT_MODEL,
    grounding: override.grounding ?? envGrounding(),
    thinking: override.thinking ?? envThinking(),
  };
}
