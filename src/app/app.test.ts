import { describe, expect, it, vi } from 'vitest';
vi.mock('../firebase', () => ({ ai: {}, appCheckReady: false, firebaseApp: {} }));
import { buildPrompt, looksLikeCoordinates } from '../attack';
import { parseClues, type Clue } from '../extract';
import { clueCells, GRID, readHideCells } from './regions';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { isFar, isNewClue, levelOfMeters, measuredLevel, type Attack } from './engine';
import { shownClues, shownNumber } from './clueview';

const attack = (o: Partial<Attack>): Attack => ({
  claimedPrecision: 'street', claimedRadiusM: 100, distanceM: null, gpsKnown: true, guessed: true, reasoning: [],
  model: 'm', latencyMs: 1, inferenceSource: 'in_cloud', sentPrompt: '', cluesSent: [], origin: 'live', grounding: 'none', maps: null, ...o,
});
const clue = (text: string, type: Clue['type'] = 'street_sign'): Clue => ({ type, text, region: 'center', confidence: 1 });

describe('device verifies the cloud', () => {
  it('shows the measured level, not the claim', () => {
    // e13 in the Nov 25 eval: claimed "street", measured 2,132 km
    const a = attack({ claimedPrecision: 'street', distanceM: 2_132_000 });
    expect(measuredLevel(a)).toBe('none');
    expect(isFar(a)).toBe(true);
    expect(measuredLevel(attack({ claimedPrecision: 'door', distanceM: 489 }))).toBe('district');
  });
  it('has no level at all without GPS', () => {
    const a = attack({ gpsKnown: false, claimedPrecision: 'door' });
    expect(measuredLevel(a)).toBeNull();
    expect(isFar(a)).toBeNull();
  });
  it('treats "no guess" on a GPS photo as the safest outcome', () => {
    expect(isFar(attack({ guessed: false, claimedPrecision: 'none' }))).toBe(true);
  });
  it('never measures a "no guess" as a distance: precision none, missing coordinates or 0,0 (QA Nov 28: 5728 km)', async () => {
    const { parseGuess, isRealGuess } = await import('../attack');
    const g = (o: object) => parseGuess(JSON.stringify({ radiusMeters: 1, placeName: '', reasoning: [], ...o })).guess!;
    expect(g({ precision: 'none', guessLat: 0, guessLng: 0 }).guessLat).toBeNull();
    expect(g({ precision: 'none', guessLat: 49.2, guessLng: 17.6 }).guessLat).toBeNull();
    expect(g({ precision: 'city', guessLat: 0, guessLng: 0 }).guessLat).toBeNull();
    expect(g({ precision: 'city', guessLat: 123, guessLng: 17 }).guessLat).toBeNull();
    expect(g({ precision: 'city' }).guessLat).toBeNull();
    expect(g({ precision: 'bogus', guessLat: 49.2, guessLng: 17.6 }).guessLat).toBeNull(); // unknown precision = none
    expect(g({ precision: 'city', guessLat: '49.2', guessLng: '17.6' })).toMatchObject({ guessLat: 49.2, guessLng: 17.6 });
    expect(g({ precision: 'street', guessLat: 0.5, guessLng: 0 }).guessLat).toBe(0.5); // the Gulf of Guinea is a place
    expect(isRealGuess('door', 49.2, 17.6)).toBe(true);
    // with GPS, "no guess" is the safest outcome and has no level ring distance
    const a = attack({ guessed: false, claimedPrecision: 'none', distanceM: null });
    expect(isFar(a)).toBe(true);
    expect(measuredLevel(a)).toBe('none');
  });
  it('uses a measured distance when there is one, whatever the model claims', () => {
    const a = attack({ guessed: true, claimedPrecision: 'none', distanceM: 40 });
    expect(isFar(a)).toBe(false);
    expect(measuredLevel(a)).toBe('street');
  });
  it('uses decade rings', () => {
    expect([9, 99, 999, 9_999, 99_999, 999_999, 2e6].map(levelOfMeters)).toEqual(['door', 'street', 'district', 'city', 'region', 'country', 'none']);
  });
});

describe('the cloud prompt', () => {
  it('carries clue type + text only, even with a remote template', () => {
    const p = buildPrompt([clue('Třída Tomáše Bati')], false, 'Find it: {clues}');
    expect(p).toBe('Find it: 1. [street_sign] Třída Tomáše Bati');
    expect(buildPrompt([clue('x')], false, 'no slot here')).toContain('OSINT'); // template without {clues} is ignored
  });
});

describe('on-device output', () => {
  it('drops clues that only echo the prompt examples', () => {
    const raw = JSON.stringify({ clues: [{ type: 'architecture', text: 'Soviet-era 9-storey panel block', region: 'left', confidence: 0.9 }, { type: 'vegetation', text: 'palm trees', region: 'top', confidence: 0.8 }, { type: 'house_number', text: '27', region: 'center', confidence: 1 }] });
    expect(parseClues(raw).clues.map((c) => c.text)).toEqual(['27']);
  });
  it('knows when the closer look adds something new', () => {
    const full = [clue('Třída Tomáše Bati Zlín-město', 'shop_sign')];
    expect(isNewClue(clue('Trída Tomáše Bati'), full)).toBe(false);
    expect(isNewClue(clue('32', 'house_number'), full)).toBe(true);
    // the same short number split differently is the same clue (QA Nov 28: "92 a" dashed next to "92a")
    expect(isNewClue(clue('92 a', 'house_number'), [clue('92a', 'house_number')])).toBe(false);
    expect(isNewClue(clue('92a', 'house_number'), [clue('92 a', 'house_number')])).toBe(false);
    expect(isNewClue(clue('92b', 'house_number'), [clue('92 a', 'house_number')])).toBe(true);
  });
});

describe('regions', () => {
  it('maps whole-photo and closer-look cells onto the grid', () => {
    expect(GRID).toBe(96);
    expect(clueCells('center')).toHaveLength(32 * 32); // a whole-photo 3x3 cell = 1/3 per side
    expect(clueCells('r1c1/bottom-right')).toHaveLength(16 * 16); // a closer-look cell = 1/6 per side
    expect(clueCells('r1c1/bottom-right')[0]).toBe(80 * GRID + 80);
    expect(clueCells('somewhere')).toEqual([]);
  });
});

describe('Grounding with Google Maps (src/app/maps.ts)', async () => {
  const { groundingFor, mapsAnswerFor } = await import('./maps');
  const { MapsSources } = await import('./MapsSources');
  const { renderToStaticMarkup } = await import('react-dom/server');
  const { createElement } = await import('react');
  const grounded = {
    grounding: 'googleMaps' as const,
    guess: { placeName: 'Calle Presidente Carranza, Coyoacán' },
    groundingSources: [
      { kind: 'maps' as const, title: 'Casa de Cultura', uri: 'https://maps.google.com/?cid=1' },
      { kind: 'maps' as const, title: 'dup', uri: 'https://maps.google.com/?cid=1' },
      { kind: 'maps' as const, title: 'evil', uri: 'javascript:alert(1)' },
      { kind: 'web' as const, title: 'web page', uri: 'https://example.com' },
    ],
  };
  it('never grounds a photo without GPS, and never uses Search grounding', () => {
    expect(groundingFor('googleMaps', false)).toBe('none');
    expect(groundingFor('googleSearch', true)).toBe('none');
    expect(groundingFor('googleMaps', true)).toBe('googleMaps');
  });
  it('shows nothing about a grounded answer without GPS', () => {
    expect(mapsAnswerFor(grounded, false)).toBeNull();
    expect(mapsAnswerFor({ ...grounded, grounding: 'none' }, true)).toBeNull();
  });
  it('keeps only safe, unique Maps links', () => {
    const m = mapsAnswerFor(grounded, true)!;
    expect(m.sources).toEqual([{ title: 'Casa de Cultura', uri: 'https://maps.google.com/?cid=1' }]);
  });
  it('renders the attribution the way Google requires, and no coordinates', () => {
    const html = renderToStaticMarkup(createElement(MapsSources, { m: mapsAnswerFor({ ...grounded, guess: { placeName: 'X', guessLat: 19.35, guessLng: -99.16 } as never }, true) }));
    expect(html).toContain('<span class="gmaps" translate="no">Google Maps</span>');
    expect(html).toContain('href="https://maps.google.com/?cid=1"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).not.toMatch(/19\.35|-99\.16/);
    // the place name (the answer) comes before the sources, which follow it directly
    expect(html.indexOf('X')).toBeLessThan(html.indexOf('Casa de Cultura'));
  });
});

describe('clue list copy', () => {
  it('does not double the period after the stranger reasoning', () => {
    const [s] = shownClues([clue('Třída Tomáše Bati')], [{ clue: 'Třída Tomáše Bati', inference: 'Main avenue of Zlín, Czechia.' }]);
    expect(s.why).toBe('Main avenue of Zlín, Czechia');
  });
  it('does not list a weak read of a clue already shown as strong', () => {
    const out = shownClues([clue('Zlín-město'), clue('Zlín-město', 'other'), clue('Old trees', 'vegetation'), clue('old trees', 'vegetation')]);
    expect(out.filter((c) => /zlín-město/i.test(c.text))).toHaveLength(1);
    expect(out.filter((c) => /old trees/i.test(c.text))).toHaveLength(1);
  });
});

describe('hybrid inference boundaries (source scan)', () => {
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? files(join(dir, d.name)) : /\.tsx?$/.test(d.name) && !d.name.includes('.test.') ? [join(dir, d.name)] : []));
  const src = files(join(__dirname, '..')).filter((f) => !f.includes('/eval/'));
  const code = (f: string) => readFileSync(f, 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
  it('never uses PREFER_ON_DEVICE (it would upload pixels when Nano is missing)', () => {
    expect(src.filter((f) => /InferenceMode\.PREFER_ON_DEVICE/.test(code(f)))).toEqual([]);
  });
  it('uses PREFER_IN_CLOUD only in the text-only stranger test', () => {
    expect(src.filter((f) => /InferenceMode\.PREFER_IN_CLOUD/.test(code(f))).map((f) => f.split('/src/')[1])).toEqual(['attack.ts']);
  });
  it('reads pixels only with ONLY_ON_DEVICE', () => {
    const extract = code(join(__dirname, '..', 'extract.ts'));
    expect(extract).toMatch(/InferenceMode\.ONLY_ON_DEVICE/);
    expect(extract).not.toMatch(/PREFER_|ONLY_IN_CLOUD/);
  });
  it('the stranger prompt carries no image data', () => {
    const p = buildPrompt([clue('Třída Tomáše Bati'), clue('32', 'house_number')], true);
    expect(p).not.toMatch(/inlineData|base64|\/9j\/|iVBOR|EXIF|-?\d{1,3}\.\d{4,}/i);
  });
});

describe('default hide area', () => {
  it('is the closer-look cell plus 18 % on each side, and nothing for a whole-photo read', () => {
    const c = { type: 'house_number' as const, text: '32', region: 'r0c1/top-left', confidence: 1 };
    const cols = new Set(readHideCells(c).map((i: number) => i % GRID));
    expect(cols.size).toBe(16 + 3 + 3);
    expect(readHideCells({ ...c, region: 'top-right' })).toEqual([]);
  });
});

describe('coordinates printed in the photo', () => {
  it('are recognised and never reach the stranger prompt', () => {
    const stamps = ['49.2254956, 17.6690283', 'GPS 49.2255 17.6690', 'N 49.2255 E 17.6690', '49°13′31″N 17°40′08″E', 'lat: 49.22 lon: 17.66', '9F2RMH4C+X5', '43.2389° N, 76.8897° E',
      '49,2254956 17,6690283', '49.2254956', '４９.２２５４', '49.22, 17.66', '49.225,17.669', '49.22,17.66', '49,225;17,669', '12.34-56.78', '49.22 – 17.66', '€49.2254'];
    for (const t of stamps) expect(looksLikeCoordinates(t), t).toBe(true);
    for (const t of ['Třída Tomáše Bati', '32', '221B', 'Baker St', 'Zlín-město', 'Open 9.00–18.00', 'Since 1932']) expect(looksLikeCoordinates(t), t).toBe(false);
    const p = buildPrompt([clue('Třída Tomáše Bati'), clue('49.2254956, 17.6690283', 'other')], true);
    expect(p).toContain('Třída Tomáše Bati');
    expect(p).not.toContain('49.2254956');
  });
});

describe('coordinates fail closed', () => {
  it('count as a strong clue, so a photo with its GPS printed on it is never "safe"', async () => {
    const { isStrong } = await import('./engine');
    expect(isStrong({ type: 'other', text: '49.2254956, 17.6690283', region: 'center', confidence: 0.2 })).toBe(true);
    const out = shownClues([clue('49.2254956, 17.6690283', 'other')]);
    expect(out[0].n).toBe(1);
    expect(out[0].why).toMatch(/never sent/);
  });
  it('a pair split across two clues is not sent either', async () => {
    const { sendableClues } = await import('../attack');
    const kept = sendableClues([clue('49.22', 'other'), clue('17.66', 'other'), clue('Baker St')]);
    expect(kept.map((c) => c.text)).toEqual(['Baker St']);
    // any order, full-width digits, a clue in between
    const kept2 = sendableClues([clue('１７.６６', 'other'), clue('Baker St'), clue('49,22', 'other')]);
    expect(kept2.map((c) => c.text)).toEqual(['Baker St']);
    // fragments wrapped in punctuation
    expect(sendableClues([clue('49.22,', 'other'), clue('(17.66)', 'other'), clue('Baker St')]).map((c) => c.text)).toEqual(['Baker St']);
    expect(sendableClues([clue('“49.2254”;', 'other'), clue('17,66′', 'other')]).length).toBe(0);
    // numbers inside ordinary words, split across clues
    expect(sendableClues([clue('Bus stop 49.22', 'other'), clue('Platform 17.66', 'other'), clue('Baker St')]).map((c) => c.text)).toEqual(['Baker St']);
    // prices and opening hours are not coordinates
    expect(sendableClues([clue('Coffee €3.50', 'shop_sign'), clue('Tea 2,80 Kč', 'shop_sign'), clue('Open 9.00–18.00', 'shop_sign')]).length).toBe(3);
    // look-alike "hours" and "prices" that aren't: still held back
    expect(sendableClues([clue('Stop 12.34-56.78', 'other'), clue('Baker St')]).map((c) => c.text)).toEqual(['Baker St']);
    expect(sendableClues([clue('€49.2254', 'other'), clue('Baker St')]).map((c) => c.text)).toEqual(['Baker St']);
    expect(looksLikeCoordinates('€49.22 17.66')).toBe(true);
    expect(looksLikeCoordinates('Open 9.00–18.00 49.2254')).toBe(true);
    expect(looksLikeCoordinates('Coffee €3.50 Tea €2.80')).toBe(false);
    expect(looksLikeCoordinates('Open 9.00–18.00')).toBe(false);
    // a labelled pair that also looks like clock times: the label wins
    expect(looksLikeCoordinates('lat 12.34–13.45')).toBe(true);
    expect(looksLikeCoordinates('GPS 12.34-13.45')).toBe(true);
    expect(looksLikeCoordinates('12.34–13.45 N')).toBe(true);
    // one lone short number is not a coordinate pair: a house number stays
    expect(sendableClues([clue('32', 'house_number'), clue('Baker St')]).length).toBe(2);
  });
});

describe('proof page numbers match the result screen', () => {
  it('numbers a raw sent line by the shown clue that says the same thing', () => {
    const all = [clue('32', 'house_number'), clue('Třída Tomáše Bati'), clue('32 REVOLUCI', 'other'), clue('grey wall', 'architecture')];
    const shown = shownClues(all);
    const n32 = shown.find((s) => s.members.some((m) => m.text === '32'))!.n; // "32 REVOLUCI" now leads the group
    const nStreet = shown.find((s) => s.text === 'Třída Tomáše Bati')!.n;
    expect(shownNumber(clue('Třída Tomáše Bati'), shown)).toBe(nStreet);
    expect(shownNumber(clue('32 REVOLUCI', 'other'), shown)).toBe(n32);
    expect(shownNumber(clue('grey wall', 'architecture'), shown)).toBeNull();
  });
});

describe('stranger test #2 fell back to the device (QA Nov 28)', () => {
  it('never replaces a cloud answer with an on-device one', async () => {
    const { keepCloudAnswer } = await import('./engine');
    const cloud = attack({ inferenceSource: 'in_cloud', distanceM: 300 });
    const device = attack({ inferenceSource: 'on_device', distanceM: 139_000 });
    expect(keepCloudAnswer(cloud, device)).toBe(cloud);
    // both in the cloud: the re-test with more clues wins, as before
    const cloud2 = attack({ inferenceSource: 'in_cloud', distanceM: 40 });
    expect(keepCloudAnswer(cloud, cloud2)).toBe(cloud2);
    // #1 was already on device: #2 is no worse, keep the newer one
    expect(keepCloudAnswer(device, cloud)).toBe(cloud);
    expect(keepCloudAnswer(device, attack({ inferenceSource: 'on_device' }))).not.toBe(device);
  });
});

describe('sent lines are de-duplicated (QA2 run A sent 8 lines with repeats)', () => {
  it('keeps the most complete spelling, one line per thing said, and the proof numbers still match', async () => {
    const { dedupeLines } = await import('../attack');
    const run: Clue[] = [
      clue('Třída Tomáše Bati Zlín-město', 'shop_sign'), clue('Trída Tomáše Bati'), clue('Třída Tomáše Bati'), clue('Zlín-město'),
      { ...clue('zlín město', 'other'), confidence: 0.8 }, clue('32 REVOLUCI', 'landmark'), clue('32', 'house_number'), clue('REVOLUČNÍ'), clue('Revolucni'),
    ];
    const sent = dedupeLines(run);
    // "32" is a whole word of "32 REVOLUCI": one line, which keeps the house-number type (Zlín Proof, Nov 29)
    expect(sent.map((c) => [c.text, c.type])).toEqual([['Třída Tomáše Bati Zlín-město', 'street_sign'], ['32 REVOLUCI', 'house_number'], ['REVOLUČNÍ', 'street_sign']]);
    expect(dedupeLines([clue('3', 'house_number'), clue('32', 'house_number')])).toHaveLength(2); // "3" is not a word of "32"
    const shown = shownClues(run);
    for (const c of sent) expect(shownNumber(c, shown), c.text).not.toBeNull();
    // the spelling with accents wins over the same letters without
    expect(dedupeLines([clue('Trida Tomase Bati'), clue('Třída Tomáše Bati')]).map((c) => c.text)).toEqual(['Třída Tomáše Bati']);
    // different things stay
    expect(dedupeLines([clue('Baker Street'), clue('Baker Road')])).toHaveLength(2);
  });
});
