// Tell: design prototype screens. Render with screens.html?s=<id>&theme=light|dark[&play=1]
// Web: w1..w7 plus w3b (result without location data). iOS Share Extension: i1..i6.
// Data comes from fixtures/attacks.json (real saved eval results); nothing calls the cloud.
//
// THE RULE: the level and distance on a result screen come from the DEVICE's own check
// (the photo's true GPS vs the stranger's guess). The stranger's own claim (precision, radius)
// appears only on the proof page as "The stranger thought: …". Without GPS there is no level or
// distance at all. Any number that is not a measured result wears an EXAMPLE stamp.

const q = new URLSearchParams(location.search);
const S = q.get('s') || 'w3';
document.documentElement.dataset.theme = q.get('theme') || 'light';
const fx = await (await fetch('fixtures/attacks.json')).json();
const e02 = fx.items.e02;
const last = e02.attackMerged;          // the last stranger test on the Zlín photo
const MEASURED_M = last.distanceM;      // 313: measured on the device (haversine vs the photo's GPS)
const CLAIM = { level: last.precision, radiusM: last.radiusMeters }; // the stranger's own claim: proof page only
const EXAMPLE_AFTER_M = 40_000;         // NOT a result. Only ever rendered under an EXAMPLE stamp.

// ---------- icons (same drawings as tell-app/src/app/icons.tsx) ----------
const st = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
const I = {
  mark: `<svg viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="11.5" fill="none" stroke="var(--overprint)" stroke-width="3"/><path d="M14 8.5 19 17.5H9Z" fill="var(--ink)"/></svg>`,
  device: `<svg viewBox="0 0 24 24" ${st} aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3"/></svg>`,
  phone: `<svg viewBox="0 0 24 24" ${st} aria-hidden="true"><rect x="6.5" y="2.5" width="11" height="19" rx="2.5"/><path d="M10.5 18.5h3"/></svg>`,
  cloud: `<svg viewBox="0 0 24 24" ${st} aria-hidden="true"><path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.1 4.5 4.5 0 0 0 7 18Z"/></svg>`,
  check: `<svg viewBox="0 0 24 24" ${st} stroke-width="3" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>`,
  photo: `<svg viewBox="0 0 24 24" ${st} aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-9 8"/></svg>`,
  stop: `<svg viewBox="0 0 24 24" ${st} aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m5.6 5.6 12.8 12.8"/></svg>`,
  limit: `<svg viewBox="0 0 24 24" ${st} aria-hidden="true"><path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9"/></svg>`,
  off: `<svg viewBox="0 0 24 24" ${st} aria-hidden="true"><path d="M2 8.8a15 15 0 0 1 4.2-2.6M9.8 5.2A15 15 0 0 1 22 8.8M5 12.5a10 10 0 0 1 3.2-2M15 10.3a10 10 0 0 1 4 2.2M8.5 16a5 5 0 0 1 7 0M12 20h.01M3 3l18 18"/></svg>`,
  dl: `<svg viewBox="0 0 24 24" ${st} aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/></svg>`,
  hide: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1" fill="currentColor"/><rect x="13" y="13" width="8" height="8" rx="1" fill="currentColor"/><rect x="13" y="3" width="8" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="2"/><rect x="3" y="13" width="8" height="8" rx="1" fill="none" stroke="currentColor" stroke-width="2"/></svg>`,
  back: `<svg viewBox="0 0 24 24" ${st} stroke-width="2.4" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg>`,
  here: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5 19 18H5Z" fill="var(--ink)"/></svg>`,
  share: `<svg viewBox="0 0 24 24" ${st} aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4M6 11H5v10h14V11h-1"/></svg>`,
  x: `<svg viewBox="0 0 24 24" width="14" height="14" ${st} stroke-width="3" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>`,
  copy: `<svg viewBox="0 0 24 24" ${st} aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/></svg>`,
  album: `<svg viewBox="0 0 24 24" ${st} aria-hidden="true"><rect x="3" y="6" width="18" height="14" rx="2"/><path d="M6 3h12M12 10v6M9 13h6"/></svg>`,
  folder: `<svg viewBox="0 0 24 24" ${st} aria-hidden="true"><path d="M3 6.5A1.5 1.5 0 0 1 4.5 5h5l2 2.5h8A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5Z"/></svg>`,
};

// ---------- the verdict helpers (same as tell-app engine.ts) ----------
const RING_M = { door: 10, street: 100, district: 1_000, city: 10_000, region: 100_000, country: 1_000_000 };
const LEVEL_NAME = { none: 'No idea', country: 'Country', region: 'Region', city: 'City', district: 'District', street: 'Street', door: 'Door' };
const levelOfMeters = (m) => { for (const l of ['door', 'street', 'district', 'city', 'region', 'country']) if (m <= RING_M[l]) return l; return 'none'; };
const fmt = (m) => (m < 1000 ? { n: String(Math.round(m)), u: 'm' } : { n: (m / 1000).toFixed(m < 10_000 ? 1 : 0), u: 'km' });

// ---------- the ring map (port of RingMap.tsx) ----------
// Log-scale range rings around where the photo was taken. A drawn distance scale, not a map.
// Every ring is labelled on ONE vertical axis straight above the centre; the level is the ring
// the device-measured circle fits in. `px` = rendered width, so labels stay a fixed screen size.
const SIZE = 520, C = SIZE / 2, MAX_R = C - 6;
const ringR = (m) => MAX_R * Math.min(1, Math.max(0.035, (Math.log10(Math.max(m, 1)) - 0.55) / (6.25 - 0.55)));
function rng(seed) { return () => ((seed = (seed * 16807) % 2147483647) / 2147483647); }
const CONTOURS = (() => {
  const r = rng(11), out = [];
  for (const [cx, cy] of [[C * 0.55, C * 0.62], [C * 1.5, C * 1.38]]) {
    const ph = [r() * 6, r() * 6, r() * 6];
    for (let k = 1; k <= 4; k++) {
      const base = k * SIZE * 0.06 + r() * 8;
      let d = '';
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        const rr = base * (1 + 0.16 * Math.sin(2 * a + ph[0]) + 0.08 * Math.sin(3 * a + ph[1]) + 0.04 * Math.sin(5 * a + ph[2] + k * 0.3));
        d += `${i ? 'L' : 'M'}${(cx + rr * Math.cos(a)).toFixed(1)} ${(cy + rr * Math.sin(a) * 0.86).toFixed(1)}`;
      }
      out.push(`<path d="${d}Z"/>`);
    }
  }
  return out.join('');
})();
function ringMap({ reachM, ghostM, tone = 'risk', px, labPx = 15, hereLabPx = 17, caption = null, label, unmeasured = false }) {
  const k = SIZE / px; // viewBox units per screen pixel
  const stroke = tone === 'safe' ? 'var(--safe)' : 'var(--overprint)';
  const wash = tone === 'safe' ? 'var(--safe-wash)' : 'var(--overprint-wash)';
  const here = unmeasured ? null : levelOfMeters(reachM);
  const levels = ['door', 'street', 'district', 'city', 'region', 'country'];
  const labs = levels.map((l) => {
    const on = l === here;
    return `<text class="ring-lab${on ? ' here' + (tone === 'safe' ? ' safe' : '') : ''}" x="${C + 6 * k}" y="${(C - ringR(RING_M[l]) - 6 * k).toFixed(1)}" font-size="${((on ? hereLabPx : labPx) * k).toFixed(1)}" stroke-width="${(5 * k).toFixed(1)}">${LEVEL_NAME[l]}</text>`;
  }).join('');
  return `<figure class="ring" style="width:${px}px;max-width:100%;margin:0 auto">
  <svg viewBox="0 0 ${SIZE} ${SIZE}" role="img" aria-label="${label}">
    <defs><clipPath id="ring-clip-${px}"><circle cx="${C}" cy="${C}" r="${MAX_R}"/></clipPath></defs>
    <circle cx="${C}" cy="${C}" r="${MAX_R}" fill="var(--raised)"/>
    <g clip-path="url(#ring-clip-${px})">
      <g fill="none" stroke="var(--contour)" stroke-width="${(1.2 * Math.max(1, k * 0.8)).toFixed(2)}" opacity="0.38">${CONTOURS}</g>
      <path d="M-10 ${SIZE * 0.8} C ${SIZE * 0.25} ${SIZE * 0.66}, ${SIZE * 0.42} ${SIZE * 0.96}, ${SIZE * 0.72} ${SIZE * 0.78} S ${SIZE * 0.95} ${SIZE * 0.56}, ${SIZE + 10} ${SIZE * 0.6}" fill="none" stroke="var(--water)" stroke-width="3" opacity="0.3"/>
    </g>
    <g fill="none" stroke="var(--ink)" stroke-opacity="0.32" stroke-width="${(1.2 * k).toFixed(2)}" stroke-dasharray="${2 * k} ${5 * k}">
      ${levels.map((l) => `<circle cx="${C}" cy="${C}" r="${ringR(RING_M[l]).toFixed(1)}"/>`).join('')}
    </g>
    <circle cx="${C}" cy="${C}" r="${MAX_R}" fill="none" stroke="var(--rule-strong)" stroke-width="${(1.5 * k).toFixed(2)}"/>
    ${ghostM != null ? `<circle cx="${C}" cy="${C}" r="${ringR(ghostM).toFixed(1)}" fill="none" stroke="var(--overprint)" stroke-width="${(2.5 * k).toFixed(2)}" stroke-dasharray="${7 * k} ${6 * k}" opacity="0.85"/>` : ''}
    ${unmeasured ? '' : `<circle class="reach" data-target="${ringR(reachM).toFixed(1)}" cx="${C}" cy="${C}" r="${ringR(reachM).toFixed(1)}" fill="${wash}" stroke="${stroke}" stroke-width="${(4 * k).toFixed(2)}"/>`}
    <line x1="${C}" y1="${C - 14 * k}" x2="${C}" y2="${C - ringR(RING_M.country)}" stroke="var(--ink)" stroke-opacity="0.18" stroke-width="${k}"/>
    ${labs}
    ${unmeasured
      ? `<path d="M${C} ${C - 10 * k} L${C + 9 * k} ${C + 6 * k} L${C - 9 * k} ${C + 6 * k}Z" fill="none" stroke="var(--ink-2)" stroke-width="${2 * k}" stroke-dasharray="${3 * k} ${2.5 * k}"/>`
      : `<path d="M${C} ${C - 10 * k} L${C + 9 * k} ${C + 6 * k} L${C - 9 * k} ${C + 6 * k}Z" fill="var(--ink)"/>`}
  </svg>
  ${caption ? `<figcaption class="caption">${caption}</figcaption>` : ''}
</figure>`;
}
const CAP_KNOWN = '▲ is where the photo was taken, from its own location data. This is a distance scale, not a map, so no map service learns where you were.';

// ---------- photos and clues ----------
// Boxes are fractions (%) of the photo. Tags sit just OUTSIDE the box's top-left corner so they
// never cover the clue, the Hidden label or each other. Hidden areas snap to the app's 12x12 grid.
const PH = {
  zlin: {
    src: 'photos/e02.jpg', w: 1920, h: 1440,
    alt: 'Street sign reading Třída Tomáše Bati, Zlín-město, and a yellow house number plate 32 on a stone wall',
    credit: `Photo: “${e02.title.replace('.jpg', '')}” by ${e02.author}, ${e02.license}, Wikimedia Commons. Its camera location is public on Commons.`,
    boxes: { num: { x: 79, y: 31.4, w: 10.6, h: 11.8 }, sign: { x: 10, y: 36.8, w: 41.4, h: 22.6 } },
    // grid cells to hide: [row0, col0, row1, col1] inclusive
    hide: { sign: [4, 1, 7, 6], num: [3, 9, 5, 10] },
  },
  door: {
    src: 'photos/front-door.jpg', w: 1600, h: 1200,
    alt: 'Illustration: a teal front door numbered 27, a Larkspur Lane street plate, and a yellow school backpack with a St Aldwyn’s Primary crest on the step',
    credit: 'Sample illustration made for Tell. The house, street and school are fictional.',
    boxes: { num: { x: 40.2, y: 36.4, w: 10.8, h: 10.6 }, street: { x: 67.2, y: 25, w: 28.9, h: 12 }, crest: { x: 36.6, y: 56.8, w: 14.4, h: 16 } },
  },
};
const ZLIN_CLUES = [
  { n: 1, box: 'num', read: '32', type: 'House number', why: 'Narrows a street down to one door' },
  { n: 2, box: 'sign', read: 'Třída Tomáše Bati Zlín-město', type: 'Street sign', why: 'Names the street and the part of town' },
  { low: true, read: 'Grey stone block facade' },
  { low: true, read: 'Light facade with a darker band below it' },
];
const DOOR_CLUES = [
  { n: 1, box: 'num', read: '27', type: 'House number', why: 'Narrows a street down to one door' },
  { n: 2, box: 'street', read: 'LARKSPUR LANE', type: 'Street sign', why: 'Names the street' },
  { n: 3, box: 'crest', read: 'St Aldwyn’s Primary', type: 'School name', why: 'Names a school, and schools are easy to look up' },
  { low: true, read: 'Red brick terraced house, teal panelled door' },
  { low: true, read: 'Potted round box shrub' },
];
const strongOf = (cl) => cl.filter((c) => !c.low);

const pct = (v) => `${v.toFixed(3)}%`;
function photo(p, { clues = [], hide = [], fix = false, scan = null, safeTags = false, tagPx } = {}) {
  let inner = '';
  if (scan != null) {
    const x0 = scan & 1 ? 50 : 0, y0 = scan & 2 ? 50 : 0;
    inner += `<div class="scan-dim" style="clip-path:polygon(evenodd,0 0,100% 0,100% 100%,0 100%,0 0,${x0}% ${y0}%,${x0}% ${y0 + 50}%,${x0 + 50}% ${y0 + 50}%,${x0 + 50}% ${y0}%,${x0}% ${y0}%)"></div><div class="scan" style="left:${x0}%;top:${y0}%;width:50%;height:50%"></div>`;
  }
  if (fix) inner += `<div class="grid-pick" aria-hidden="true"></div>`;
  for (const [r0, c0, r1, c1] of hide) {
    const x = (c0 / 12) * 100, y = (r0 / 12) * 100, w = ((c1 - c0 + 1) / 12) * 100, h = ((r1 - r0 + 1) / 12) * 100;
    inner += `<div class="cell hidden" style="left:${pct(x)};top:${pct(y)};width:${pct(w)};height:${pct(h)}"></div><span class="hidden-lab" style="left:${pct(x + w / 2)};top:${pct(y + h / 2)}">Hidden</span>`;
  }
  // group clue numbers by box
  const groups = {};
  for (const c of clues) if (!c.low) (groups[c.box] ??= []).push(c.n);
  for (const [b, nums] of Object.entries(groups)) {
    const t = tagPx ?? 30;
    const hr = fix && p.hide?.[b];
    const bx = hr ? { x: (hr[1] / 12) * 100, y: (hr[0] / 12) * 100, w: ((hr[3] - hr[1] + 1) / 12) * 100, h: ((hr[2] - hr[0] + 1) / 12) * 100 } : p.boxes[b];
    inner += `<div class="region${hr ? ' anchor' : ''}" style="left:${pct(bx.x)};top:${pct(bx.y)};width:${pct(bx.w)};height:${pct(bx.h)}"><span class="tags" style="left:-3px;top:-${t + 7}px">${nums.map((n) => `<span class="tag${safeTags ? ' safe' : ''}" style="min-width:${t}px;height:${t}px">${n}</span>`).join('')}</span></div>`;
  }
  return `<div class="photo"><img src="${p.src}" alt="${p.alt}">${inner}</div>`;
}
const hideCells = (p) => Object.values(p.hide);
const cellCount = (rects) => rects.reduce((t, [r0, c0, r1, c1]) => t + (r1 - r0 + 1) * (c1 - c0 + 1), 0);

function clueList(cl, mode = 'result') {
  const rows = [];
  cl.forEach((c, i) => {
    if (c.low && mode !== 'result') return;
    if (c.low && !cl[i - 1]?.low) rows.push(`<li style="border-top:0;padding-bottom:0"><span class="lowhead">Also noticed, low risk on its own</span></li>`);
    if (c.low) { rows.push(`<li class="low"><span class="n low" aria-label="Low risk"></span><div><div class="read">${c.read}</div></div><span></span></li>`); return; }
    if (mode === 'fix') rows.push(`<li><span class="box on" role="checkbox" aria-checked="true">${I.check}</span><div><div class="read"><span class="tag">${c.n}</span>${c.read}</div><div class="why">${c.type}. ${c.why}.</div></div><span></span></li>`);
    else if (mode === 'after') rows.push(`<li><span class="tag n safe">${c.n}</span><div><div class="read"><s>${c.read}</s></div><div class="why">${c.type}</div></div><span class="gone">Gone</span></li>`);
    else rows.push(`<li><span class="tag n">${c.n}</span><div><div class="read">${c.read}</div><div class="why">${c.type}. ${c.why}.</div></div><span class="risk">Gives it away</span></li>`);
  });
  return `<ul class="clues">${rows.join('')}</ul>`;
}

// ---------- shared web pieces ----------
const pill = (kind, text, icon = kind) => `<span class="pill ${kind}">${I[icon]}${text}</span>`;
const bar = () => `<header class="bar"><span class="brand">${I.mark}Tell</span><span class="spacer"></span>${pill('device', 'Photo read on this device')}${pill('cloud', 'Stranger test: text only')}</header>`;
const measuredNote = (where = 'this device') => `<p class="measured">${I.device}Measured on ${where} from the photo’s own location data</p>`;
const stamp = `<span class="stamp">Example <small>not a measured result</small></span>`;
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

// ---------- web screens ----------
const W = {
  // 1. Welcome. Hero sample = the illustrated front door; Zlín is the second sample.
  w1: () => `<div class="web">${bar()}
  <main class="main hero">
    <div class="col" style="gap:26px;max-width:640px">
      <h1 class="h1">See how close a stranger could get before you post.</h1>
      <p class="for">For parents, sellers and anyone who posts from home.</p>
      <p class="lede">Tell finds the house numbers, street signs and school names in your photo, right on this device. Then a stranger in the cloud tries to find the place from those words alone.</p>
      <div class="actions"><button class="btn primary">${I.photo}Choose a photo</button><button class="btn ghost">Try a sample photo</button></div>
      <dl class="trust">
        <dt style="color:var(--safe)">${I.device}</dt><dd>Your photo is read here and never uploaded.</dd>
        <dt style="color:var(--water)">${I.cloud}</dt><dd>Only the words it found go to the cloud, and you can read exactly what was sent.</dd>
        <dt>${I.here}</dt><dd>The distance is measured on this device. The cloud never learns how close it got.</dd>
      </dl>
    </div>
    <div class="col" style="align-items:center;gap:18px">
      ${ringMap({ reachM: 7, px: 420, label: 'A circle shrinking from country size down to a single front door', caption: 'From a few words in a photo, a stranger can go from a whole country to one front door. Each ring is ten times closer.' })}
      <div style="display:grid;gap:6px;justify-items:center;width:100%">
        <button class="sample-card"><img src="${PH.door.src}" alt=""><span><b>First day of school</b><span>A front door, a house number, a school bag. Tap to check it.</span></span></button>
        <button class="btn quiet">Or try a real street photo from Zlín, Czechia</button>
      </div>
    </div>
  </main></div>`,

  // 2. Reading on this device
  w2: () => `<div class="web">${bar()}
  <main class="main">
    <div class="col">
      ${photo(PH.zlin, { scan: 1 })}
      <p class="credit">${PH.zlin.credit}</p>
    </div>
    <div class="col">
      <div><h2 class="h2">Reading your photo on this device</h2><p class="lede" style="margin-top:10px">Nothing is uploaded. Only the words found here go to the stranger test.</p></div>
      <section class="sheet" style="padding:8px 32px">
        <ol class="steps">
          <li class="done"><span class="dot"></span><div><div class="what">Reading the whole photo</div><div class="where">${I.device}On this device</div></div><span class="t">${(e02.extractMs.full / 1000).toFixed(1)} s</span></li>
          <li class="running"><span class="dot"></span><div><div class="what">Looking closer at 4 parts (2 of 4)</div><div class="where">${I.device}On this device</div></div><span class="t"></span></li>
          <li class="running"><span class="dot"></span><div><div class="what">Stranger test</div><div class="where">${I.cloud}Cloud, text only: ${e02.attackFull.cluesSent} lines of text</div></div><span class="t"></span></li>
        </ol>
      </section>
      <div><h3 class="h3" style="margin-bottom:10px">Found so far</h3>
        <div class="found"><span class="chip">32<i>House number</i></span><span class="chip">Třída Tomáše Bati Zlín-město<i>Street sign</i></span></div></div>
    </div>
  </main></div>`,

  // 3. Result WITH location data: one big device-measured number + the ring. No ladder bar.
  w3: () => {
    const f = fmt(MEASURED_M);
    return `<div class="web">${bar()}
  <main class="main" style="grid-template-columns:580px minmax(0,1fr);padding-top:24px">
    <div class="col" style="gap:14px">
      ${photo(PH.zlin, { clues: ZLIN_CLUES })}
      <section><h2 class="h3" style="margin-bottom:2px">What gives it away</h2>${clueList(ZLIN_CLUES)}</section>
    </div>
    <div class="col" style="gap:16px">
      <section class="sheet" style="display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:28px;align-items:start">
        <div style="display:grid;gap:22px;align-content:space-between;height:100%">
          <div class="verdict">
            <p class="pre">The stranger’s best guess is</p>
            <p class="dist">${f.n}<small>${f.u}</small></p>
            <p class="post">from where this photo was taken, worked out only from the words found in it.</p>
          </div>
          ${measuredNote()}
          <div class="actions" style="flex-direction:column;align-items:stretch"><button class="btn risk">${I.hide}Hide 2 clues</button><button class="btn ghost">See what was sent</button></div>
        </div>
        ${ringMap({ reachM: MEASURED_M, px: 360, label: `The stranger’s best guess is ${f.n} metres from where the photo was taken.`, caption: CAP_KNOWN })}
      </section>
      <p class="strip">${I.cloud}<span>Sent to the stranger: <b>${last.cluesSent} lines of text</b>. Photo and location: <b>not sent</b>.</span></p>
      <p class="credit">${PH.zlin.credit}</p>
    </div>
  </main></div>`;
  },

  // 3b. Result WITHOUT location data: no level, no distance. Clues + hiding are still offered.
  w3b: () => `<div class="web">${bar()}
  <main class="main" style="grid-template-columns:580px minmax(0,1fr);padding-top:24px">
    <div class="col" style="gap:14px">
      ${photo(PH.door, { clues: DOOR_CLUES })}
      <p class="credit">${PH.door.credit}</p>
    </div>
    <div class="col" style="gap:16px">
      <section class="sheet" style="display:grid;gap:18px">
        <div style="display:grid;gap:10px">
          <span class="pill" style="justify-self:start">${I.here}No location data in this photo</span>
          <h1 class="h2">Tell can’t measure this photo</h1>
          <p class="lede" style="color:var(--ink)">There is nothing to check the stranger’s guess against, so Tell won’t show a level or a distance it can’t check.</p>
        </div>
        <div>
          <h2 class="h3" style="margin-bottom:2px">Found on this device: 3 clues that point to a home</h2>
          ${clueList(DOOR_CLUES)}
        </div>
        <div class="actions"><button class="btn risk">${I.hide}Hide 3 clues</button><button class="btn ghost">See what was sent</button></div>
      </section>
    </div>
  </main></div>`,

  // 4. Hide: flat grey fill on the 12x12 grid, number tags never overlap
  w4: () => {
    const rects = hideCells(PH.zlin);
    return `<div class="web">${bar()}
  <main class="main">
    <div class="col" style="gap:12px">
      ${photo(PH.zlin, { clues: ZLIN_CLUES, hide: rects, fix: true })}
      <p class="caption">Tap any square to hide or show it. Hidden parts are filled with flat grey, so no colour or texture is left to recognise.</p>
    </div>
    <div class="col">
      <div><h2 class="h2">Hide what gives it away</h2><p class="lede" style="margin-top:10px">Then Tell reads the photo again and reruns the stranger test, so you see the real difference.</p></div>
      <section class="sheet" style="padding:12px 32px">${clueList(ZLIN_CLUES, 'fix')}</section>
      <div class="actions"><button class="btn primary">${I.hide}Hide ${cellCount(rects)} parts and check again</button><button class="btn quiet">Show everything</button></div>
    </div>
  </main></div>`;
  },

  // 5. After hiding. There is no real re-check result yet, so the number is stamped EXAMPLE.
  w5: () => {
    const f = fmt(EXAMPLE_AFTER_M), b = fmt(MEASURED_M);
    return `<div class="web">${bar()}
  <main class="main" style="grid-template-columns:580px minmax(0,1fr);padding-top:24px">
    <div class="col" style="gap:14px">
      ${photo(PH.zlin, { hide: hideCells(PH.zlin) })}
      <section><h2 class="h3" style="margin-bottom:2px">After hiding</h2>${clueList(ZLIN_CLUES, 'after')}</section>
      <p class="strip" style="background:var(--caution-wash);color:var(--caution)"><span><b>Layout example.</b> No re-check has been run on this photo yet, so the number on the right is not a result.</span></p>
    </div>
    <div class="col" style="gap:16px">
      <section class="sheet" style="display:grid;gap:20px">
        <div>${stamp}</div>
        <div style="display:grid;grid-template-columns:minmax(0,1fr) 330px;gap:24px;align-items:start">
          <div class="verdict example">
            <p class="pre">Now the stranger’s best guess is</p>
            <p class="dist safe">${f.n}<small>${f.u}</small></p>
            <p class="post">from where this photo was taken. It was ${b.n} ${b.u}.</p>
          </div>
          ${ringMap({ reachM: EXAMPLE_AFTER_M, ghostM: MEASURED_M, tone: 'safe', px: 330, label: 'Example: the circle grew from the street to the region ring', caption: `The dashed ring is where the stranger got before: ${b.n} ${b.u}.` })}
        </div>
        <div><h3 class="h3" style="color:var(--safe)">Safe to post</h3><p class="muted" style="margin-top:4px">Judged from the words in the photo. Faces, a well-known view or your caption can still give a place away.</p></div>
        <div class="actions"><button class="btn safe">${I.dl}Save cleaned photo</button><button class="btn ghost">See what was sent</button></div>
        <p class="caption">The saved copy has the hidden parts filled with grey and all its location data removed.</p>
      </section>
    </div>
  </main></div>`;
  },

  // 6. Proof: a full page, not a modal
  w6: () => {
    const lines = [...e02.clues.full, ...e02.clues.tiles];
    const readS = ((e02.extractMs.full + e02.extractMs.tiles) / 1000).toFixed(1);
    const secs = (ms) => `${(ms / 1000).toFixed(1)} s`;
    return `<div class="web tall">${bar()}
  <main class="proof-page">
    <div class="actions"><button class="btn quiet" style="padding-left:0">${I.back}Back to the result</button></div>
    <section class="zero-hero" aria-labelledby="zero-h">
      <span class="zero">${e02.networkDuringExtraction}</span>
      <div style="display:grid;gap:8px"><h1 class="h2" id="zero-h">network requests while reading your photo</h1>
      <p class="lede">Counted by Tell’s request monitor over ${readS} s of reading on this device. Requests that carried any image data: <b>0</b>.</p></div>
    </section>
    <div class="proof-cols">
      <div style="display:grid;gap:24px;align-content:start">
      <section class="sheet" aria-labelledby="kept-h">
        <h2 class="h3" id="kept-h" style="color:var(--safe)">${I.device}Stayed on this device</h2>
        <ul class="kept">
          <li>${I.check}<span>The photo itself, ${PH.zlin.w} × ${PH.zlin.h} pixels</span></li>
          <li>${I.check}<span>Its location data (GPS), used only to measure the distance</span></li>
          <li>${I.check}<span>The distance, ${MEASURED_M} m, measured here. This is the number you saw.</span></li>
          <li>${I.check}<span>Where the stranger guessed: used once to measure the distance, then dropped. Never shown, never stored.</span></li>
        </ul>
      </section>
      <section class="sheet" aria-labelledby="back-h">
        <h2 class="h3" id="back-h" style="color:var(--water)">${I.cloud}What came back from the cloud</h2>
        <div class="claim">
          <b>The stranger thought: ${LEVEL_NAME[CLAIM.level]} level, within ${fmt(CLAIM.radiusM).n} ${fmt(CLAIM.radiusM).u}.</b>
          <span class="muted">That is its own claim, and Tell doesn’t use it. The result shows Tell’s own check on this device: ${MEASURED_M} m, inside the ${LEVEL_NAME[levelOfMeters(MEASURED_M)]} ring.</span>
        </div>
      </section>
      </div>
      <section class="sheet" aria-labelledby="sent-h">
        <h2 class="h3" id="sent-h" style="color:var(--water)">${I.cloud}Sent to the cloud</h2>
        <p class="muted" style="margin-top:10px">${lines.length} lines of text, exactly as sent:</p>
        <ol class="sent-lines">${lines.map((c, i) => `<li><span>${i + 1}</span><span><em>${c.type}</em>${c.text}</span></li>`).join('')}</ol>
        <p class="disclose" style="margin-top:12px">▸ Show the full request text</p>
        <p class="disclose">▸ Show the raw request body, as captured leaving the page</p>
      </section>
    </div>
    <section class="sheet" aria-labelledby="ledger-h">
      <h2 class="h3" id="ledger-h" style="margin-bottom:16px">Every step, and where it ran</h2>
      <table class="ledger">
        <thead><tr><th>Step</th><th>Where it ran (reported by the SDK)</th><th>Model</th><th>Time</th></tr></thead>
        <tbody>
          <tr><td>Reading the whole photo</td><td><span class="src on_device">on_device</span></td><td>Gemini Nano (in Chrome)</td><td class="num">${secs(e02.extractMs.full)}</td></tr>
          <tr><td>Looking closer at 4 parts</td><td><span class="src on_device">on_device</span></td><td>Gemini Nano (in Chrome)</td><td class="num">${secs(e02.extractMs.tiles)}</td></tr>
          <tr><td>Stranger test<div class="caption">${e02.attackFull.cluesSent} lines of text</div></td><td><span class="src in_cloud">${e02.attackFull.inferenceSource}</span></td><td>gemini-4-hydrogen</td><td class="num">${secs(e02.attackFull.latencyMs)}</td></tr>
          <tr><td>Stranger test with the closer look<div class="caption">${last.cluesSent} lines of text</div></td><td><span class="src in_cloud">${last.inferenceSource}</span></td><td>gemini-4-hydrogen</td><td class="num">${secs(last.latencyMs)}</td></tr>
          <tr><td>Tell’s own check: the photo’s GPS against the stranger’s guess</td><td><span class="src none">This device, no AI</span></td><td>None (straight-line distance)</td><td class="num">—</td></tr>
        </tbody>
      </table>
      <p class="disclose" style="margin-top:12px">▸ Every request this page made during the checks</p>
    </section>
  </main></div>`;
  },

  // 7. States: calm, one line of explanation, one clear next action
  w7: () => `<div class="web">${bar()}
  <main class="states">
    <section class="sheet state"><span class="icon stop">${I.stop}</span>
      <h2 class="h2">This browser can’t read photos on the device</h2>
      <p class="lede">Tell only reads photos on your device, so we stopped. We won’t upload your photo.</p>
      <ol><li>Use Chrome 139 or newer on a computer.</li><li>In chrome://settings/system, turn on “On-device AI”.</li></ol>
      <button class="btn primary">Try again</button></section>
    <section class="sheet state"><span class="icon dl">${I.dl}</span>
      <h2 class="h2">Getting the photo reader ready</h2>
      <p class="lede">A one-time download into Chrome. Your photo waits here and isn’t uploaded.</p>
      <div class="meter" role="progressbar" aria-valuenow="62" aria-valuemin="0" aria-valuemax="100"><span style="width:62%"></span></div>
      <p class="caption">62% · this can take a few minutes the first time.</p></section>
    <section class="sheet state"><span class="icon limit">${I.limit}</span>
      <h2 class="h2">Daily limit reached</h2>
      <p class="lede">The clues were already found on your device, so you can hide them now and test again tomorrow.</p>
      <button class="btn primary">${I.hide}Hide the clues we found</button></section>
    <section class="sheet state"><span class="icon off">${I.off}</span>
      <h2 class="h2">You’re offline</h2>
      <p class="lede">Reading works on this device, but the stranger test needs a connection.</p>
      <button class="btn primary">Try again</button></section>
  </main></div>`,
};

// ---------- iOS: Share Extension ("Share → Tell") ----------
const status = (light = true) => `<div class="island"></div><div class="status" style="color:${light ? '#fff' : 'var(--ink)'}"><span>9:41</span><span style="display:flex;gap:6px;align-items:center"><svg width="18" height="12" viewBox="0 0 18 12" fill="currentColor"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="2" width="3" height="10" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg><svg width="26" height="12" viewBox="0 0 26 12"><rect x=".5" y=".5" width="22" height="11" rx="3" fill="none" stroke="currentColor" opacity=".4"/><rect x="2" y="2" width="17" height="8" rx="1.6" fill="currentColor"/></svg></span></div>`;
const photosApp = (dim = true) => `<div class="photos-app"><div class="ph-top"><span style="color:#0a84ff;display:inline-flex;align-items:center">${I.back.replace('<svg', '<svg width="24" height="24"')}</span><b>Today<small>9:38 AM</small></b><span style="color:#0a84ff">Edit</span></div><div class="ph-img"><img src="${PH.zlin.src}" alt=""></div></div>${dim ? '<div class="dimmer"></div>' : ''}`;
const tellIcon = `<span class="ic" style="background:#f4f7f5"><svg viewBox="0 0 28 28"><circle cx="14" cy="14" r="11" fill="none" stroke="#a1127d" stroke-width="3"/><path d="M14 8.5 19 17.5H9Z" fill="#17211d"/></svg></span>`;
const extNav = (l = 'Cancel', r = '') => `<div class="grab"></div><div class="nav"><span class="l">${l}</span><span class="t">${I.mark}Tell</span><span class="r">${r}</span></div>`;
const ext = (body, dock = '', { l, r } = {}) => `<div class="ios">${photosApp()}${status()}<div class="ext">${extNav(l, r)}<div class="body">${body}</div>${dock ? `<div class="dock">${dock}</div>` : ''}</div><div class="home"></div></div>`;
const iosPills = (third = '') => `<div style="display:flex;gap:8px;flex-wrap:wrap">${pill('device', 'Read on this iPhone', 'phone')}${pill('cloud', 'Text only')}${third}</div>`;
const iosLegend = (cl, mode = 'result') => `<ul class="clues">${strongOf(cl).map((c) => mode === 'after'
  ? `<li><span class="tag n safe">${c.n}</span><div><div class="read"><s>${c.read}</s></div><div class="why">${c.type}</div></div><span class="gone">Gone</span></li>`
  : `<li><span class="tag n">${c.n}</span><div><div class="read">${c.read}</div><div class="why">${c.type}. Gives it away.</div></div><span></span></li>`).join('')}</ul>`;

const IOS = {
  // i1. Photos app share sheet with the Tell action
  i1: () => `<div class="ios">${photosApp()}${status()}
    <div class="share">
      <div class="head"><img src="${PH.zlin.src}" alt=""><div><b>1 Photo Selected</b><span>Options ›</span></div><span class="x">${I.x}</span></div>
      <div class="apps">
        <div class="app tell">${tellIcon}<span>Tell</span></div>
        <div class="app"><span class="ic" style="background:#34c759;color:#fff"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 4c-4.97 0-9 3.36-9 7.5 0 2.3 1.25 4.36 3.2 5.73L5.5 20.5l3.6-1.9c.9.26 1.87.4 2.9.4 4.97 0 9-3.36 9-7.5S16.97 4 12 4Z"/></svg></span><span>Messages</span></div>
        <div class="app"><span class="ic" style="background:#1a8cff;color:#fff"><svg viewBox="0 0 24 24" ${st}><rect x="3" y="6" width="18" height="13" rx="2"/><path d="m3.5 7 8.5 6.5L20.5 7"/></svg></span><span>Mail</span></div>
        <div class="app"><span class="ic" style="background:#fff;color:#e5a00d;box-shadow:inset 0 0 0 1px #0002"><svg viewBox="0 0 24 24" ${st}><path d="M6 4h12v16H6zM9 8h6M9 12h6M9 16h4"/></svg></span><span>Notes</span></div>
      </div>
      <span class="hint">${I.mark.replace('<svg', '<svg width="20" height="20"')}Check where it could be found, before you share</span>
      <div class="list"><div>Copy Photo ${I.copy}</div><div>Add to Shared Album ${I.album}</div><div>Save to Files ${I.folder}</div></div>
    </div><div class="home light"></div></div>`,

  // i2. The Tell extension sheet reading on device
  i2: () => ext(`
      ${photo(PH.zlin, { scan: 1 })}
      ${iosPills()}
      <h2 class="h2">Reading your photo on this iPhone</h2>
      <section class="sheet" style="padding:2px 18px;border-radius:14px">
        <ol class="steps">
          <li class="done"><span class="dot"></span><div><div class="what">Reading the whole photo</div><div class="where">${I.phone}On this iPhone</div></div><span class="t" style="font-size:15px;color:var(--safe)">Done</span></li>
          <li class="running"><span class="dot"></span><div><div class="what">Looking closer at 4 parts</div><div class="where">${I.phone}On this iPhone · 2 of 4</div></div><span class="t"></span></li>
          <li class="running"><span class="dot"></span><div><div class="what">Stranger test</div><div class="where">${I.cloud}Cloud, text only</div></div><span class="t"></span></li>
        </ol>
      </section>
      <div><p class="small muted" style="margin-bottom:8px;font-weight:700">Found so far</p><div class="found"><span class="chip">32<i>House number</i></span><span class="chip">Třída Tomáše Bati<i>Street sign</i></span></div></div>`,
    '', { l: 'Cancel' }),

  // i3. Result: big device-measured number + ring
  i3: () => {
    const f = fmt(MEASURED_M);
    return ext(`
      ${photo(PH.zlin, { clues: ZLIN_CLUES, tagPx: 26 })}
      <div style="display:grid;grid-template-columns:minmax(0,1fr) 206px;gap:12px;align-items:center">
        <div class="verdict"><p class="pre">The stranger’s best guess is</p><p class="dist">${f.n}<small>${f.u}</small></p><p class="post">from where this was taken, <b style="color:var(--ink)">measured on this iPhone</b></p></div>
        ${ringMap({ reachM: MEASURED_M, px: 206, labPx: 13, hereLabPx: 15, label: `The stranger’s best guess is ${f.n} metres from where the photo was taken.` })}
      </div>
      ${iosLegend(ZLIN_CLUES)}`,
      `<button class="btn risk">${I.hide}Hide 2 clues</button><button class="btn quiet" style="height:40px;min-height:40px">See what was sent</button>`, { l: 'Cancel' });
  },

  // i4. Hide
  i4: () => {
    const rects = hideCells(PH.zlin);
    return ext(`
      ${photo(PH.zlin, { clues: ZLIN_CLUES, hide: rects, fix: true, tagPx: 26 })}
      <p class="caption">Tap any square to hide or show it. Hidden parts become flat grey, so no colour or texture is left.</p>
      <h2 class="h2">Hide what gives it away</h2>
      <section class="sheet" style="padding:4px 18px;border-radius:14px">${clueList(ZLIN_CLUES, 'fix')}</section>`,
      `<button class="btn primary">${I.hide}Hide ${cellCount(rects)} parts and check again</button><button class="btn quiet" style="height:40px;min-height:40px">Show everything</button>`, { l: 'Back' });
  },

  // i5. Re-check result: safe to save/share. The number is an EXAMPLE, not a result.
  i5: () => {
    const f = fmt(EXAMPLE_AFTER_M), b = fmt(MEASURED_M);
    return ext(`
      ${photo(PH.zlin, { hide: hideCells(PH.zlin) })}
      <div>${stamp}</div>
      <div style="display:grid;grid-template-columns:minmax(0,1fr) 200px;gap:12px;align-items:center;margin-top:-4px">
        <div class="verdict example"><p class="pre">Now the best guess is</p><p class="dist safe">${f.n}<small>${f.u}</small></p><p class="post">It was ${b.n} ${b.u}.</p></div>
        ${ringMap({ reachM: EXAMPLE_AFTER_M, ghostM: MEASURED_M, tone: 'safe', px: 200, labPx: 13, hereLabPx: 15, label: 'Example: the circle grew from the street to the region ring' })}
      </div>
      <div><h3 class="h3" style="color:var(--safe);font-size:28px">Safe to share</h3><p class="muted" style="margin-top:2px;font-size:15px">Judged from the words in the photo. Faces or your caption can still give a place away.</p></div>`,
      `<button class="btn safe">${I.dl}Save to Photos</button><button class="btn ghost">${I.share}Share cleaned copy</button>`, { l: 'Back', r: 'Done' });
  },

  // i6. No Apple Intelligence
  i6: () => ext(`
      <section class="state" style="margin-top:36px">
        <span class="icon stop">${I.stop}</span>
        <h2 class="h2">This iPhone can’t read photos on the device right now</h2>
        <p class="lede" style="color:var(--ink)">Tell only reads photos on your iPhone, so it stopped. We won’t upload your photo.</p>
        <ol><li>Open Settings, then Apple Intelligence &amp; Siri.</li><li>Turn on Apple Intelligence and let it finish downloading.</li><li>Share the photo to Tell again.</li></ol>
      </section>`,
    `<button class="btn primary">Try again</button><button class="btn ghost">Close</button>`, { l: 'Cancel' }),
};

const all = { ...W, ...IOS };
document.getElementById('root').innerHTML = (all[S] ?? W.w3)();
document.title = `Tell design: ${S}`;

// ---------- the signature motion: circle closes in from country size ----------
if (q.get('play')) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  for (const el of document.querySelectorAll('circle.reach')) {
    const target = +el.dataset.target, start = ringR(2_000_000);
    if (reduce) continue;
    const t0 = performance.now(), D = 2600;
    const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const tick = (now) => {
      const t = Math.min(1, (now - t0) / D);
      el.setAttribute('r', String(start + (target - start) * ease(t)));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
