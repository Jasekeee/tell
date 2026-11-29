/**
 * The landing page (the welcome screen). An orienteering map sheet: contour paper, the shrinking magenta circle,
 * a course of three controls for "how it works", a map scale bar for real results.
 * Copy: docs/copy.md (IDs L-…, A-WEL-…). Every number is a real, sourced measurement (README.md, results/REPORT.md,
 * the Nov 26–28 live runs in public/run/nov28/). The stranger's guessed location never appears here, or anywhere.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import './landing.css';
import { RingMap } from './RingMap';
import { checkReader, type ReaderState } from './reader';
import { MOCK_DEVICE } from './engine';
import { SAMPLES, type Sample } from './samples';
import * as I from './icons';
import { DEMO_VIDEO_URL, REPO_URL } from './links';


export interface LandingProps {
  onFile: (f: File) => void;
  onSample: (s: Sample) => void;
  onNoModel: () => void;
}

export function Landing({ onFile, onSample, onNoModel }: LandingProps) {
  const input = useRef<HTMLInputElement>(null);
  // Say up front if this browser can't read photos on the device (Chrome's own status: no inference, no network)
  // No LanguageModel at all is known synchronously: show that notice in the first paint (no layout shift)
  const [reader, setReader] = useState<ReaderState | null>(() => (!MOCK_DEVICE && !('LanguageModel' in globalThis) ? 'unavailable' : null));
  useEffect(() => {
    checkReader().then(setReader);
  }, []);
  // Without a LanguageModel the status is known at once, so the hero paints straight away. Only when the API exists
  // (its answer is async) do the hero words wait for it, capped at 300 ms, so the buttons never swap after paint.
  const [ready, setReady] = useState(() => reader !== null);
  useEffect(() => {
    if (ready) return;
    const cap = setTimeout(() => setReady(true), 300);
    checkReader().then(() => setReady(true), () => setReady(true));
    return () => clearTimeout(cap);
  }, [ready]);
  const [door, zlin] = SAMPLES;
  // warm the HTTP cache so both samples also work after going offline (the airplane-mode demo); after load, when idle
  useEffect(() => {
    const warm = () => { for (const s of SAMPLES) new Image().src = s.src; };
    const t = setTimeout(warm, 1500);
    return () => clearTimeout(t);
  }, []);

  return (
    <>
      <main className="landing">
        <Hero reader={reader} ready={ready} onPick={() => input.current?.click()} onSample={() => onSample(zlin)} onNoModel={onNoModel} />
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        <HowItWorks />
        <Verifies />
        <Privacy />
        <Results />
        <WhoFor door={door} onSample={onSample} />
        <Faq />
      </main>
      <Footer />
    </>
  );
}

// ---------- hero ----------
function Hero({ reader, ready, onPick, onSample, onNoModel }: { reader: ReaderState | null; ready: boolean; onPick: () => void; onSample: () => void; onNoModel: () => void }) {
  const noModel = reader === 'unavailable';
  return (
    <section className="l-hero" aria-labelledby="l-h1">
      <ContourField />
      <div className="l-wrap l-hero-grid">
        <div className="l-hero-copy" data-ready={ready}>
          <h1 className="l-h1" id="l-h1">
            See how close a stranger could get <span className="l-nb">before you post.</span>
          </h1>
          <p className="l-lede">
            House numbers, street signs, a school name on a backpack. Tell finds them on your device, lets a stranger guess the place from those words alone, and shows you how close it got. Then it helps you hide them.
          </p>
          {noModel ? (
            <div className="l-cta">
              <button className="btn primary l-btn" onClick={onNoModel}>
                <I.PhotoIcon />
                See a real check
              </button>
              <button className="btn ghost l-btn" onClick={onSample}>
                Try a sample photo
              </button>
              <button className="btn quiet l-quiet" onClick={onPick}>
                Check a photo
              </button>
            </div>
          ) : (
            <div className="l-cta">
              <button className="btn primary l-btn" onClick={onPick}>
                <I.PhotoIcon />
                Check a photo
              </button>
              <button className="btn ghost l-btn" onClick={onSample}>
                Try a sample photo
              </button>
            </div>
          )}
          <div className="l-trust">
            {noModel ? (
              <p className="l-assure calm" role="note">
                <I.Stop />
                <span>This browser has no built-in AI, so Tell can’t read photos here. It won’t upload them instead.</span>
              </p>
            ) : (
              <p className="l-assure">
                <I.Device />
                <span>Your photo never leaves this device.</span>
              </p>
            )}
            <p className="l-cta-note">The sample is a real public street photo from Zlín, Czechia, with a known camera location, so you see a real measured distance.</p>
            {(reader === 'downloadable' || reader === 'downloading') && (
              <p className="l-note" role="note">
                <I.Download />
                <span>
                  {reader === 'downloading'
                    ? 'Your browser is downloading its built-in AI. The first check waits for it to finish.'
                    : 'The first time, Tell asks you to download the on-device model. Your photo waits on this device meanwhile.'}
                </span>
              </p>
            )}
          </div>
        </div>
        <div className="l-hero-ring">
          <RingMap reachM={192} fromM={2_000_000} label="A circle shrinking from country size down to 192 metres, the distance measured on the Zlín sample" caption={null} durationMs={2600} />
          <p className="l-ring-cap">Three lines of text read from a street photo took a cloud stranger from a whole country to 192 m of where it was taken. Each ring is ten times closer.</p>
        </div>
      </div>
      <div className="l-wrap">
        <figure className="l-shot">
          <img
            src="/landing/real-check-192m-1440.jpg"
            srcSet="/landing/real-check-192m-800.jpg 800w, /landing/real-check-192m-1440.jpg 1440w"
            sizes="(max-width: 980px) 100vw, 1200px"
            width={1440}
            height={960}
            alt="Tell’s result screen: numbered clue boxes on the Zlín street sign and house number, and the stranger’s best guess landed 192 metres from where the photo was taken, measured on the device"
            loading="lazy"
          />
          <figcaption>
            <b>A real check, Nov 29, 2026.</b> The browser’s built-in AI read the Zlín sample on the device. The cloud stranger got only three lines of text, and its guess landed 192 m away, measured on the device.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

/** Map paper: real contour lines (marching squares over a smooth terrain), index contours thicker, faint north lines. */
export function ContourField() {
  const paths = useMemo(() => contours(1600, 1000), []);
  return (
    <svg className="l-field" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <g className="l-north">
        {Array.from({ length: 9 }, (_, i) => (
          <line key={i} x1={i * 200 + 60} y1={-20} x2={i * 200 + 10} y2={1020} />
        ))}
      </g>
      <path className="l-contour" d={paths.minor} />
      <path className="l-contour index" d={paths.index} />
    </svg>
  );
}

function contours(W: number, H: number) {
  const hills = [
    [0.12, 0.2, 0.2, 1.0], [0.36, 0.86, 0.16, 0.8], [0.58, 0.3, 0.13, 0.55], [0.9, 0.16, 0.22, 0.9],
    [0.82, 0.88, 0.18, 0.85], [1.02, 0.55, 0.12, 0.6], [0.24, 0.55, 0.1, 0.45],
  ];
  const f = (x: number, y: number) => {
    let v = 0;
    for (const [hx, hy, s, a] of hills) {
      const dx = x / W - hx, dy = (y / H - hy) * (H / W);
      v += a * Math.exp(-(dx * dx + dy * dy) / (2 * s * s));
    }
    return v + 0.05 * Math.sin(x / 97) * Math.cos(y / 131) + 0.03 * Math.sin((x + y) / 53);
  };
  const N = 10; // grid step in viewBox units
  const cols = Math.ceil(W / N) + 1, rows = Math.ceil(H / N) + 1;
  const g = new Float32Array(cols * rows);
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) g[j * cols + i] = f(i * N, j * N);
  let minor = '', index = '';
  const levels = 16;
  for (let L = 1; L < levels; L++) {
    const t = L * 0.07;
    let d = '';
    for (let j = 0; j < rows - 1; j++)
      for (let i = 0; i < cols - 1; i++) {
        const a = g[j * cols + i], b = g[j * cols + i + 1], c = g[(j + 1) * cols + i + 1], e = g[(j + 1) * cols + i];
        const k = (a > t ? 8 : 0) | (b > t ? 4 : 0) | (c > t ? 2 : 0) | (e > t ? 1 : 0);
        if (k === 0 || k === 15) continue;
        const x = i * N, y = j * N;
        const top: [number, number] = [x + (N * (t - a)) / (b - a), y];
        const right: [number, number] = [x + N, y + (N * (t - b)) / (c - b)];
        const bottom: [number, number] = [x + (N * (t - e)) / (c - e), y + N];
        const left: [number, number] = [x, y + (N * (t - a)) / (e - a)];
        const segs: [number, number][][] = ({
          1: [[left, bottom]], 2: [[bottom, right]], 3: [[left, right]], 4: [[top, right]], 5: [[left, top], [bottom, right]],
          6: [[top, bottom]], 7: [[left, top]], 8: [[left, top]], 9: [[top, bottom]], 10: [[left, bottom], [top, right]],
          11: [[top, right]], 12: [[left, right]], 13: [[bottom, right]], 14: [[left, bottom]],
        } as Record<number, [number, number][][]>)[k];
        for (const [p, q] of segs) d += `M${p[0].toFixed(1)} ${p[1].toFixed(1)}L${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
      }
    if (L % 5 === 0) index += d;
    else minor += d;
  }
  return { minor, index };
}

// ---------- how it works ----------
const STEPS = [
  {
    where: 'device' as const,
    label: 'On your device',
    title: 'Tell reads your photo',
    body: 'Your browser’s built-in AI looks for anything a stranger could look up: house numbers, street and shop signs, school names, number plates, landmarks. All of it happens on this device.',
  },
  {
    where: 'cloud' as const,
    label: 'In the cloud, words only',
    title: 'A stranger tries to find the place',
    body: 'Only the words go to a large model in the cloud, which plays a stranger and guesses where the photo was taken. It gets no photo, no location and no idea where in the picture each word was.',
  },
  {
    where: 'device' as const,
    label: 'Back on your device',
    title: 'Your device checks the answer',
    body: 'Your device compares the stranger’s guess with the photo’s own location data and shows the real distance. Then hide what gives it away, and Tell runs the whole check again.',
  },
];

function HowItWorks() {
  return (
    <section className="l-sec l-how" aria-labelledby="l-how-h">
      <div className="l-wrap">
        <div className="l-sec-head">
          <h2 className="l-h2" id="l-how-h">How a check works</h2>
          <p className="l-sub">One check takes three steps. Only one of them uses the internet, and it never sees your photo.</p>
        </div>
        <ol className="l-course">
          {STEPS.map((s, i) => (
            <li key={i} className={`l-control ${s.where}`}>
              <span className="l-ctl" aria-hidden="true">{i + 1}</span>
              <span className={`l-where ${s.where}`}>
                {s.where === 'cloud' ? <I.Cloud /> : <I.Device />}
                {s.label}
              </span>
              <h3 className="l-h3">{s.title}</h3>
              <p>{s.body}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

// ---------- the device checks the cloud ----------
/** results/REPORT.md Finding 3, clues from the whole photo + close-ups (what Tell sends): every "street" or "door" claim. */
const CLAIMS = [
  { said: 'door', m: 154 },
  { said: 'street', m: 313 },
  { said: 'street', m: 786 },
  { said: 'street', m: 830 },
  { said: 'street', m: 1_193 },
  { said: 'street', m: 2_132_000 },
] as const;
/** 1 m (0%) to 10,000 km (100%) */
const vpos = (m: number) => `${(Math.log10(m) / 7) * 100}%`;
const fmtM = (m: number) => (m >= 1000 ? `${(m / 1000).toLocaleString('en-US', { maximumFractionDigits: m >= 10_000 ? 0 : 1 })} km` : `${m} m`);

function Verifies() {
  return (
    <section className="l-sec l-band l-ver" aria-labelledby="l-ver-h">
      <div className="l-wrap l-ver-grid">
        <div className="l-ver-copy">
          <h2 className="l-h2" id="l-ver-h">We don’t take the cloud’s word for it.</h2>
          <p className="l-sub">
            Ask a model how sure it is and it will often say “street level”. So Tell never shows what the stranger <em>claims</em>. Your device knows where the photo was really taken, so your device does the grading. And treat its number as a floor: a person with map search can usually do better.
          </p>
        </div>
        <figure className="l-ver-proof">
          <p className="l-ver-head">
            <span className="l-big">6 of 6</span>
            <span>times the stranger claimed “street” or “door” level, the device measured it wrong. None landed within 100 m.</span>
          </p>
          <table className="l-claims">
            <caption className="sr-only">Each claim: the level the stranger said, and how far its guess really was, measured on the device</caption>
            <thead>
              <tr>
                <th scope="col">It said</th>
                <th scope="col">Measured on the device</th>
              </tr>
            </thead>
            <tbody>
              {CLAIMS.map((c, i) => (
                <tr key={i}>
                  <th scope="row">{c.said === 'door' ? 'Door' : 'Street'}<span className="sr-only"> level</span></th>
                  <td>
                    <span className="l-claim-track" aria-hidden="true">
                      <span className="l-claim-said" style={{ width: vpos(c.said === 'door' ? 10 : 100) }} />
                      <span className="l-claim-dot" style={{ left: vpos(c.m) }} />
                    </span>
                    <span className="l-claim-m" style={{ left: vpos(c.m) }}>{fmtM(c.m)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="l-claims-key" aria-hidden="true">
            <span className="said" /> what it claimed <span className="dot" /> where its guess really was <span className="axis">1 m to 10,000 km</span>
          </p>
          <figcaption className="l-source">Evaluation, Nov 25, 2026: the cloud stranger without map search tried 12 public photos; these are the 10 where it also claimed how close it was.</figcaption>
        </figure>
      </div>
    </section>
  );
}

// ---------- privacy architecture ----------
/** Real lines sent in the Nov 29, 2026 run of the Zlín sample, 192 m (public/run/nov29b/4-proof.jpg). Use exactly, or none. */
const SENT = [
  { type: 'house number', text: '32 REVOLUCI' },
  { type: 'street sign', text: 'Třída Tomáše Bati' },
  { type: 'street sign', text: 'Zlín-město' },
];
function Privacy() {
  const items: { icon: ReactNode; text: string }[] = [
    { icon: <img src="/landing/zlin-thumb.jpg" alt="" width={64} height={48} />, text: 'Your photo' },
    { icon: <I.Pin />, text: 'Its location data' },
    { icon: <I.Eye />, text: 'Reads the clues' },
    { icon: <I.Here />, text: 'Measures the distance' },
    { icon: <I.Hide />, text: 'Hides clues, saves a clean copy' },
  ];
  return (
    <section className="l-sec l-privacy" aria-labelledby="l-priv-h">
      <div className="l-wrap">
        <div className="l-sec-head">
          <h2 className="l-h2" id="l-priv-h">Your photo never leaves this device.</h2>
          <p className="l-sub">Not to read it, not to check it, not to fix it. The only thing that goes online is a few lines of text, and you can see exactly which.</p>
        </div>
        <figure className="l-arch" aria-label="Diagram: your photo and its location stay on your device. Only the words found in it go to a stranger in the cloud, which sends back a guess. Your device measures how close the guess is.">
          <div className="l-box device">
            <p className="l-box-lab">
              <I.Device />
              <span>
                Your device
                <small>Photo stays here</small>
              </span>
            </p>
            <ul className="l-items">
              {items.map((it, i) => (
                <li key={it.text} className={i === 0 ? 'l-photo-row' : undefined}>
                  <span className="l-ico">{it.icon}</span>
                  {it.text}
                </li>
              ))}
            </ul>
          </div>

          {/* grid areas: the sent words sit above the two arrows, "not sent" below, so both arrows meet the cloud box */}
          <div className="l-out">
            <p className="l-wire-lab">Words only</p>
            <ul className="l-sent" aria-label="Real lines sent in a check of the Zlín sample">
              {SENT.map((s) => (
                <li key={s.text}>
                  <i>{s.type}</i>
                  {s.text}
                </li>
              ))}
            </ul>
          </div>
          <div className="l-wires" aria-hidden="true">
            <span className="l-wire out"><Arrow /></span>
            <span className="l-wire back"><Arrow back /></span>
          </div>
          <div className="l-back">
            <p className="l-wire-lab back">A guess</p>
            <div className="l-notsent">
              <p>Not sent</p>
              <ul>
                <li><I.Cross />the photo</li>
                <li><I.Cross />its location</li>
                <li><I.Cross />where each word sits in the photo</li>
              </ul>
            </div>
          </div>

          <div className="l-box cloud">
            <p className="l-box-lab">
              <I.Cloud />
              <span>
                The stranger (cloud)
                <small>Guesses from words alone</small>
              </span>
            </p>
          </div>
          <figcaption className="l-figcap">
            <b>The cloud never learns how close it got.</b> The three lines on the arrow are real: they were sent in a check of the Zlín sample on Nov 29, 2026.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

const Arrow = ({ back }: { back?: boolean }) => <span className={`l-arrow${back ? ' back' : ''}`} aria-hidden="true" />;

// ---------- real results ----------
// Sources: README.md "Measured live on the Zlín sample" table and Evaluation section, results/REPORT.md, public/run/nov28/.
function Results() {
  return (
    <section className="l-sec l-results" aria-labelledby="l-res-h">
      <div className="l-wrap">
        <div className="l-sec-head">
          <h2 className="l-h2" id="l-res-h">Real runs, real numbers</h2>
          <p className="l-sub">Measured on the device, on a public street photo from Zlín, Czechia, and on 22 public photos from 20 countries.</p>
        </div>
        <dl className="l-ledger">
          <div>
            <dt className="l-num risk">192<small> m</small></dt>
            <dd>How close the cloud stranger got to where the Zlín photo was taken, from the words alone. Measured on the device, Nov 29. <b>111–491 m</b> across twelve online runs, Nov 26–29.</dd>
          </div>
          <div>
            <dt className="l-num safe">No guess</dt>
            <dd>After hiding four clues with grey, the cloud stranger couldn’t place the same photo at all. Safe to post needs both: no strong clue left when the device reads the photo again, and a cloud stranger that can’t place it, or nothing left to send. Nov 28, 1 run.</dd>
          </div>
          <div>
            <dt className="l-num">4<small> of 12</small></dt>
            <dd>Of the cloud stranger’s guesses on public photos in our evaluation landed within 1 km of the camera. It has no map search, so a determined person could do better.</dd>
          </div>
          <div>
            <dt className="l-num safe">0</dt>
            <dd>Network requests while the photo was being read, in all 44 reading runs of our evaluation (22 photos, whole photo and close-ups).</dd>
          </div>
          <div>
            <dt className="l-num">2.9<small> s</small></dt>
            <dd>Typical time to read a whole photo on the device: the median over 22 photos, with the model already loaded. The first photo after the browser starts takes longer (20–29 s in our video takes).</dd>
          </div>
          <div>
            <dt className="l-num">77<small>%</small></dt>
            <dd>Of the street names and house numbers in our door and street photos, read correctly on the device (20 of 26).</dd>
          </div>
        </dl>
        <p className="l-note-line">
          Treat a far guess as a good sign, not a guarantee.{' '}
          <a href={`${REPO_URL}#evaluation-phase-0-nov-25`} target="_blank" rel="noopener noreferrer">The full evaluation, failures included, is on GitHub.</a>
        </p>
      </div>
    </section>
  );
}

// ---------- who it's for ----------
const WHO = [
  { title: 'Parents', clues: ['house number', 'street sign', 'school crest'] },
  { title: 'Sellers and renters', clues: ['house number', 'window view', 'shop sign'] },
  { title: 'Anyone posting from home', clues: ['street sign', 'landmark', 'plate'] },
];

function WhoFor({ door, onSample }: { door: Sample; onSample: (s: Sample) => void }) {
  return (
    <section className="l-sec l-who" aria-labelledby="l-who-h">
      <div className="l-wrap l-who-grid">
        <div>
          <h2 className="l-h2" id="l-who-h">For anyone who posts from home</h2>
          <ul className="l-who-list">
            {WHO.map((w) => (
              <li key={w.title}>
                <h3 className="l-h4">{w.title}</h3>
                <p className="l-clues">
                  <span className="sr-only">What can give it away: </span>
                  {w.clues.map((c) => <span key={c} className="l-clue">{c}</span>)}
                </p>
              </li>
            ))}
          </ul>
        </div>
        <button className="sample-card l-sample" onClick={() => onSample(door)}>
          <img src={door.src} alt="" width={150} height={112} loading="lazy" />
          <span>
            <b>{door.title}</b>
            <span>A front door, a house number, a school bag. No location data, so nothing is sent: you’ll see the clues but no distance.</span>
          </span>
        </button>
      </div>
    </section>
  );
}

// ---------- FAQ ----------
const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: 'Is my photo uploaded?',
    a: 'No. Your photo is read by the AI built into your browser, on your device, and a reading result that didn’t come from this device is thrown away. The only thing that goes online is the short list of words Tell found, like “house number: 32”, and you can read every line after the check (“See what was sent”). The photo, its location data and where each word sits in the picture stay on your device. When the page opens it loads a bot check (so the free cloud stranger isn’t abused). Settings load on your first click. While your photo is being read, Tell makes no requests at all. For a photo without location data, nothing goes online at all.',
  },
  {
    q: 'Why not just remove the location data?',
    a: 'You should, and Tell’s saved copy does that for you. But location data is only half of it. A stranger doesn’t need GPS when the house number is on the door and the street sign is behind you. Tell finds what a stranger can read in the picture itself.',
  },
  {
    q: 'What if my browser has no on-device AI?',
    a: (
      <>
        Then Tell stops and tells you, and your photo stays where it is. It never falls back to uploading. Today Tell needs Chrome 139 or newer on a desktop or laptop computer, with two settings turned on: “Prompt API for Gemini Nano with Multimodal Input” in <code>chrome://flags</code>, and “On-device AI” in <code>chrome://settings/system</code>. The first time, Tell asks you to download the model.
      </>
    ),
  },
  {
    q: 'Does Tell show where the stranger thinks I live?',
    a: 'No, never. The guess is used once, on your device, to measure the distance, and then dropped. Tell shows only how close it got. A photo without location data (probably not yours) never reaches the cloud at all: Tell shows the clues it found and the hide tool, and nothing else.',
  },
  {
    q: 'If the stranger guesses wrong, am I safe?',
    a: 'Not necessarily. Our stranger doesn’t search maps, so a determined person could do better. That’s why “Safe to post” needs more than a wrong guess: your device must also find no strong clue left in the photo. And Tell reads words and signs. Faces, a famous view or your caption can still give a place away.',
  },
  {
    q: 'Does it work offline?',
    a: 'Reading does, because it runs on your device. The stranger test needs the internet. When the cloud can’t be reached, a smaller stranger runs on your device instead; it knows far less about the world, so Tell labels it and asks you to check again online before calling anything safe.',
  },
  {
    q: 'Does it work on my phone?',
    a: 'Not in a mobile browser yet: phone browsers don’t have the built-in AI Tell needs. A phone app with the same check is built and in testing.',
  },
];

function Faq() {
  return (
    <section className="l-sec l-faq" aria-labelledby="l-faq-h">
      <div className="l-wrap l-faq-grid">
        <h2 className="l-h2" id="l-faq-h">Questions</h2>
        <div className="l-faq-list">
          {FAQ.map((f) => (
            <details key={f.q} className="l-qa">
              <summary>
                <h3 className="l-h4">{f.q}</h3>
                <span className="l-qa-mark" aria-hidden="true" />
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

// ---------- footer ----------
function Footer() {
  return (
    <footer className="l-foot">
      <div className="l-wrap l-foot-grid">
        <div className="l-foot-main">
          <p className="l-foot-brand">
            <I.Mark />
            Tell
          </p>
          <p className="l-foot-oss">Tell is open source. Read the code, check the claims.</p>
        </div>
        <ul className="l-foot-facts">
          <li>
            <a className="l-foot-link" href={REPO_URL} target="_blank" rel="noopener noreferrer">
              <I.Code />
              GitHub: github.com/Jasekeee/tell
            </a>
          </li>
          {DEMO_VIDEO_URL && (
            <li>
              <a className="l-foot-link" href={DEMO_VIDEO_URL} target="_blank" rel="noopener noreferrer">
                Demo video (2:40)
              </a>
            </li>
          )}
          <li>Apache-2.0</li>
          <li>Built with Firebase AI Logic</li>
          <li>Made for #BuildHybridAI, 2026.</li>
        </ul>
        <p className="l-foot-credit">Sample photo: “Zlín, třída Tomáše Bati, název ulice a orientační číslo” by ŠJů, CC BY 4.0, Wikimedia Commons.</p>
      </div>
    </footer>
  );
}
