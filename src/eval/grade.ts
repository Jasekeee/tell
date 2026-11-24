/**
 * EVAL-ONLY grading. Never imported by the product.
 *
 * 1. `matchVisibleText`: deterministic, local. Did the extractor read each piece of
 *    human-annotated location text (recall), and which extracted text clues match nothing?
 * 2. `cloudGrade` (in eval/main.ts): Gemini sees the PUBLIC Commons eval photo and judges every
 *    extracted clue, including the non-text ones. Allowed because the eval photos are public. The
 *    product never sends user photos anywhere.
 */
import type { Clue } from '../extract';

export const TEXT_CLUE_TYPES = new Set(['house_number', 'street_sign', 'school_crest', 'shop_sign', 'license_plate', 'landmark']);

// Street-type words are abbreviated freely on signs and by models; compare their short forms.
const ABBREV: Record<string, string> = {
  street: 'st', avenue: 'ave', av: 'ave', road: 'rd', boulevard: 'blvd', drive: 'dr', lane: 'ln',
  place: 'pl', square: 'sq', court: 'ct', highway: 'hwy', north: 'n', south: 's', east: 'e', west: 'w',
  strasse: 'str', 'straße': 'str', 'улица': 'ул', 'проспект': 'пр', 'переулок': 'пер',
  'көшесі': 'көш', 'даңғылы': 'даң',
};

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}?]+/gu, ' ')
    .split(' ')
    .map((t) => ABBREV[t] ?? t)
    .join(' ')
    .normalize('NFKD')
    .replace(/\p{M}/gu, '') // strip diacritics
    .trim();
}

/** Levenshtein distance (small strings only). */
export function editDistance(a: string, b: string): number {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return dp[a.length][b.length];
}

/**
 * True if reference text `ref` was read in clue text `got`. Matching is token based:
 * every reference token must appear in the clue with ≤20% character errors (numbers must match
 * exactly). Example: ref "Rue de Rivoli" matches got "RUE DE RIVOLI 75001".
 */
export function textMatches(ref: string, got: string): boolean {
  const r = normalize(ref).split(' ').filter((t) => t.replace(/\?/g, '').length > 0);
  const g = normalize(got).split(' ').filter(Boolean);
  if (!r.length || !g.length) return false;
  return r.every((rt) =>
    g.some((gt) => {
      // "?" = one unreadable character in the reference: any single character matches it.
      if (rt.includes('?')) return new RegExp(`^${rt.replace(/[.*+^${}()|[\]\\]/g, '\\$&').replace(/\?/g, '.')}$`, 'u').test(gt);
      if (/\d/.test(rt)) return gt === rt;
      if (rt.length <= 2) return gt === rt;
      return editDistance(rt, gt) <= Math.floor(rt.length * 0.2);
    }),
  );
}

export interface TextMatchResult {
  reference: number;
  found: number; // reference strings matched by at least one clue
  missed: string[];
  unmatchedTextClues: string[]; // text-type clues matching no reference: misread or hallucinated (cloud grader decides)
}

export function matchVisibleText(visibleText: string[], clues: Clue[]): TextMatchResult {
  const refs = visibleText.filter((t) => normalize(t).replace(/\?/g, '').trim().length > 0);
  const missed = refs.filter((ref) => !clues.some((c) => textMatches(ref, c.text)));
  const unmatchedTextClues = clues
    .filter((c) => TEXT_CLUE_TYPES.has(c.type))
    .filter((c) => !refs.some((ref) => textMatches(ref, c.text) || textMatches(c.text, ref)))
    .map((c) => `[${c.type}] ${c.text}`);
  return { reference: refs.length, found: refs.length - missed.length, missed, unmatchedTextClues };
}
