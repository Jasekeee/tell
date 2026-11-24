import { describe, expect, it } from 'vitest';
import { matchVisibleText, textMatches } from './grade';
import type { Clue } from '../extract';

const clue = (type: Clue['type'], text: string): Clue => ({ type, text, region: 'center', confidence: 0.9 });

describe('textMatches', () => {
  it('matches case/diacritics/punctuation-insensitively', () => {
    expect(textMatches('Rue de Rivoli', 'RUE DE RIVOLI 75001')).toBe(true);
    expect(textMatches('Hauptstraße', 'Hauptstrasse')).toBe(true); // 1-2 edits on an 11-char word
    expect(textMatches('Abay Ave', 'Abay Avenue')).toBe(true); // abbreviations are equivalent
    expect(textMatches('Baker St.', 'BAKER STREET')).toBe(true);
    expect(textMatches('Café Lumière', 'cafe lumiere')).toBe(true);
  });
  it('tolerates small OCR errors in words but not in numbers', () => {
    expect(textMatches('Broadway', 'Broadwav')).toBe(true);
    expect(textMatches('221B', '221')).toBe(false);
    expect(textMatches('42', 'No. 42')).toBe(true);
  });
  it('treats ? as unreadable and ignores it', () => {
    expect(textMatches('Ab?y Ave', 'Abay Avenue')).toBe(true);
    expect(textMatches('Main St 1?', 'Main St 12')).toBe(true);
    expect(textMatches('Main St 1?', 'Main St 1')).toBe(false);
  });
});

describe('matchVisibleText', () => {
  it('computes recall and flags unmatched text clues (not architecture)', () => {
    const r = matchVisibleText(
      ['Baker Street', '221B', 'Sherlock Holmes Museum'],
      [clue('street_sign', 'Baker St.'), clue('house_number', '221B'), clue('shop_sign', 'Pizza Express'), clue('architecture', 'Georgian terrace')],
    );
    expect(r.reference).toBe(3);
    expect(r.found).toBe(2);
    expect(r.missed).toEqual(['Sherlock Holmes Museum']);
    expect(r.unmatchedTextClues).toEqual(['[shop_sign] Pizza Express']);
  });
});
