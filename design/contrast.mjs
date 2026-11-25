// WCAG 2.x contrast check for the Tell token pairs (text ≥4.5, large text / UI parts ≥3).
// Washes (rgba) are composited over the surface they sit on before measuring.
const hex = (h) => h.match(/\w\w/g).map((x) => parseInt(x, 16));
const L = (h) => { const c = hex(h).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
export const ratio = (a, b) => { const [x, y] = [L(a), L(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const over = (fg, alpha, bg) => '#' + hex(fg).map((v, i) => Math.round(v * alpha + hex(bg)[i] * (1 - alpha)).toString(16).padStart(2, '0')).join('');

const themes = {
  light: { paper: '#F4F7F5', raised: '#FFFFFF', sunken: '#E9EEEB', ink: '#17211D', ink2: '#39463F', rule: '#C3CEC8', ruleStrong: '#7F8D86', overprint: '#A1127D', onOverprint: '#FFFFFF', safe: '#1C6A45', onSafe: '#F4F7F5', water: '#2565A0', caution: '#875400', hidden: '#4A524E', onHidden: '#FFFFFF', hiddenExport: '#5F6361' },
  dark: { paper: '#0F1513', raised: '#18201D', sunken: '#121A17', ink: '#E6EDE9', ink2: '#BFCCC5', rule: '#2F3C36', ruleStrong: '#5D6C65', overprint: '#F07AD4', onOverprint: '#2A0520', safe: '#5FC993', onSafe: '#0F1513', water: '#86B9EA', caution: '#E9B45A', hidden: '#3A423E', onHidden: '#FFFFFF', hiddenExport: '#5F6361' },
};
// derived surfaces: the wash chips the text sits on
for (const c of Object.values(themes)) {
  const light = c === themes.light;
  c.overprintWash = over(c.overprint, light ? 0.09 : 0.1, c.raised);
  c.safeWash = over(c.safe, light ? 0.1 : 0.12, c.raised);
  c.cautionWash = over(c.caution, light ? 0.1 : 0.12, c.paper);
  c.waterWash = over(light ? '#2565A0' : '#2565A0', 0.12, c.raised);
  c.hiddenLab = over('#000000', 0.28, c.hidden); // the small dark plate behind the "Hidden" label
}
const pairs = [
  ['ink', 'paper', 4.5], ['ink', 'raised', 4.5], ['ink', 'sunken', 4.5],
  ['ink2', 'paper', 4.5], ['ink2', 'raised', 4.5], ['ink2', 'sunken', 4.5],
  ['overprint', 'paper', 4.5], ['overprint', 'raised', 4.5], ['onOverprint', 'overprint', 4.5], ['ink', 'overprintWash', 4.5],
  ['safe', 'paper', 4.5], ['safe', 'raised', 4.5], ['onSafe', 'safe', 4.5], ['safe', 'safeWash', 4.5],
  ['water', 'paper', 4.5], ['water', 'raised', 4.5], ['water', 'waterWash', 4.5],
  ['caution', 'raised', 4.5], ['caution', 'paper', 4.5], ['caution', 'cautionWash', 4.5],
  ['onHidden', 'hidden', 4.5], ['onHidden', 'hiddenLab', 4.5], ['onHidden', 'hiddenExport', 4.5],
  ['ruleStrong', 'paper', 3], ['ruleStrong', 'raised', 3], // pill and ghost-button borders are UI parts
  ['paper', 'ink', 4.5], // primary button text
];
let bad = 0;
for (const [t, c] of Object.entries(themes)) for (const [f, b, min] of pairs) {
  const r = ratio(c[f], c[b]);
  if (r < min) bad++;
  console.log(`${t.padEnd(5)} ${f.padEnd(11)} on ${b.padEnd(13)} ${r.toFixed(2).padStart(5)} ${r >= min ? 'ok' : 'FAIL'} (min ${min})`);
}
console.log(bad ? `${bad} pair(s) FAIL` : 'All pairs pass WCAG AA.');
process.exit(bad ? 1 : 0);
