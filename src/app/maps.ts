/**
 * Grounding with Google Maps: when it may be used, and what may be shown.
 *
 * Rules (Firebase AI Logic "Grounding with Google Maps" page and the Gemini API terms, read Nov 26, 2026):
 * - The Google Maps sources must immediately follow the generated content they support, be viewable
 *   within one interaction, show each source's title linked to its uri, and attribute each one to
 *   "Google Maps" (text unmodified, not translated: translate="no").
 * - Users must be told clearly that Google Maps data was used.
 * - No map or widget is required (the web widget was shut down in JS SDK 13).
 *
 * Tell's own rules on top:
 * - Maps grounding ONLY for photos with GPS (likely the user's own photo). Its sources are places
 *   near the stranger's guess, so for anyone else's photo they would point a stranger at a place.
 *   This is hard-coded: the Remote Config switch `grounding_gps_only` can't turn it off.
 * - The guessed coordinates are never shown, Maps or not. Only the place name and the sources are.
 * - Search grounding has its own display rules (the searchEntryPoint suggestions) that Tell does
 *   not implement, so the product never uses it.
 */
import type { GroundingMode } from '../config';

export interface MapsSource {
  title: string;
  uri: string;
}
export interface MapsAnswer {
  /** The stranger's own words for its guess. Shown only for photos with GPS. */
  placeName: string;
  sources: MapsSource[];
}

/** The grounding the product may use for this photo. */
export function groundingFor(configured: GroundingMode, hasGps: boolean): GroundingMode {
  if (!hasGps) return 'none';
  return configured === 'googleMaps' ? 'googleMaps' : 'none';
}

/** Only real https links, so a source can never become a javascript: or data: link. */
const safeUri = (u: string | undefined): string | null => {
  if (!u) return null;
  try {
    const url = new URL(u);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
};

/** What the result screens may show about a grounded answer. Null = nothing (not grounded, or no GPS). */
export function mapsAnswerFor(
  r: { grounding: GroundingMode; groundingSources: { title?: string; uri?: string; kind: 'maps' | 'web' }[]; guess: { placeName: string } | null },
  hasGps: boolean,
): MapsAnswer | null {
  if (!hasGps || r.grounding !== 'googleMaps') return null;
  const seen = new Set<string>();
  const sources: MapsSource[] = [];
  for (const s of r.groundingSources) {
    const uri = s.kind === 'maps' ? safeUri(s.uri) : null;
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    sources.push({ title: s.title?.trim() || 'Place', uri });
  }
  return { placeName: r.guess?.placeName ?? '', sources };
}
