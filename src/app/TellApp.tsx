import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import './fonts';
import './styles.css';
import type { Clue } from '../extract';
import { readGps, type Gps } from '../exif';
import {
  analyze, dailyLimitReached, FIXTURE_ATTACKER, fmtDistance, isFar, isStrong, LEVEL_NAME, LimitError, measuredLevel, MOCK_DEVICE, NoModelError, OfflineError, RING_M, ringMeters,
  type Analysis, type Attack, type PhotoInput, type Step,
} from './engine';
import { checkReader, prepareReader, type ReaderState } from './reader';
import { shownClues, shownNumber, stillReadable, tagGroups, typeName, type ShownClue } from './clueview';
import { PhotoView } from './PhotoView';
import { defaultHideCells, widerHideCells } from './regions';
import { RingMap, ringLabel } from './RingMap';
import { MapsSources } from './MapsSources';
import { download, hiddenFile, renderHidden } from './redact';
import { SAMPLES, type Sample } from './samples';
import * as I from './icons';
import { backendReady, recordRun, telemetryOn } from './backend';

// ---------- state ----------
interface Photo {
  file: File;
  url: string;
  name: string;
  gps: Gps | null;
  sample?: Sample;
  width: number;
  height: number;
}
type Screen =
  | { k: 'welcome' }
  | { k: 'reading'; phase: 'before' | 'after' }
  | { k: 'result' }
  | { k: 'fix' }
  | { k: 'after' }
  | { k: 'proof'; back: Screen }
  | { k: 'state'; kind: 'nomodel' | 'download' | 'limit' | 'offline' | 'verify' | 'error'; msg?: string; reader?: ReaderState };

const theme = new URLSearchParams(location.search).get('theme');
/** DEV only: ?state=nomodel|download|limit|offline|error opens a state screen directly (for reviewing them). */
const devInitialState = (): Screen => {
  const k = import.meta.env.DEV ? new URLSearchParams(location.search).get('state') : null;
  return k && ['nomodel', 'download', 'limit', 'offline', 'verify', 'error'].includes(k) ? { k: 'state', kind: k as 'limit' } : { k: 'welcome' };
};
if (theme === 'dark' || theme === 'light') document.documentElement.dataset.theme = theme;

export default function TellApp() {
  const [screen, setScreen] = useState<Screen>(devInitialState);
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [before, setBefore] = useState<Analysis | null>(null);
  const [after, setAfter] = useState<Analysis | null>(null);
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [hiddenUrl, setHiddenUrl] = useState<string | null>(null);
  const [live, setLive] = useState<{ steps: Step[]; clues: Clue[] }>({ steps: [], clues: [] });
  const [partialClues, setPartialClues] = useState<Clue[] | null>(null);
  const [dl, setDl] = useState<number | null>(null);
  const pending = useRef<Photo | null>(null);

  const go = useCallback((s: Screen) => {
    setScreen(s);
    window.scrollTo({ top: 0 });
  }, []);

  const fail = useCallback(
    (e: unknown) => {
      const err = e as Error & { clues?: Clue[] };
      setPartialClues(err.clues ?? null);
      if (err instanceof LimitError) return go({ k: 'state', kind: 'limit' });
      if (err instanceof OfflineError) return go({ k: 'state', kind: 'offline' });
      if (err instanceof NoModelError || /won't upload/i.test(err.message)) return go({ k: 'state', kind: 'nomodel', msg: err.message });
      // App Check refused this browser once: the SDK then blocks every call for 24 h in this page, so only a reload helps.
      if (/appCheck|App ?Check/i.test(err.message)) return go({ k: 'state', kind: 'verify', msg: err.message });
      go({ k: 'state', kind: 'error', msg: err.message });
    },
    [go],
  );

  const run = useCallback(
    async (p: Photo, phase: 'before' | 'after', file: File) => {
      go({ k: 'reading', phase });
      setLive({ steps: [], clues: [] });
      const input: PhotoInput = { file, gps: p.gps, sampleId: p.sample?.id };
      try {
        await backendReady; // Remote Config / sign-in finish BEFORE reading starts, never during it
        const a = await analyze(input, phase, (steps, clues) => setLive({ steps, clues }));
        void recordRun(a, a.steps.some((s) => s.id === 'attack2' && s.status === 'done'));
        if (phase === 'before') {
          setBefore(a);
          go({ k: 'result' });
        } else {
          setAfter(a);
          go({ k: 'after' });
        }
      } catch (e) {
        fail(e);
      }
    },
    [go, fail],
  );

  const start = useCallback(
    async (p: Photo) => {
      setPhoto(p);
      setBefore(null);
      setAfter(null);
      setHidden(new Set());
      setHiddenUrl(null);
      setPartialClues(null);
      const r = await checkReader();
      if (r === 'unavailable') return go({ k: 'state', kind: 'nomodel' });
      if (r !== 'available') {
        pending.current = p;
        return go({ k: 'state', kind: 'download', reader: r });
      }
      run(p, 'before', p.file);
    },
    [go, run],
  );

  const pickFile = useCallback(
    async (file: File) => {
      const url = URL.createObjectURL(file);
      const size = await imageSize(url).catch(() => null);
      if (!size) return go({ k: 'state', kind: 'error', msg: `This browser can't open “${file.name}”. Save it as a JPEG and try again.` });
      start({ file, url, name: file.name, gps: await readGps(file), width: size.w, height: size.h });
    },
    [go, start],
  );

  const pickSample = useCallback(
    async (s: Sample) => {
      const blob = await (await fetch(s.src)).blob();
      const file = new File([blob], s.src.split('/').pop()!, { type: 'image/jpeg' });
      const size = await imageSize(s.src);
      start({ file, url: s.src, name: s.title, gps: s.gps, sample: s, width: size.w, height: size.h });
    },
    [start],
  );

  const recheck = useCallback(async () => {
    if (!photo) return;
    const f = await hiddenFile(photo.file, hidden);
    setHiddenUrl((old) => {
      if (old) URL.revokeObjectURL(old);
      return URL.createObjectURL(f);
    });
    run(photo, 'after', f);
  }, [photo, hidden, run]);

  // drag and drop anywhere on the welcome screen
  const [drag, setDrag] = useState(false);
  useEffect(() => {
    if (screen.k !== 'welcome') return;
    const over = (e: DragEvent) => {
      e.preventDefault();
      setDrag(true);
    };
    const leave = () => setDrag(false);
    const drop = (e: DragEvent) => {
      e.preventDefault();
      setDrag(false);
      const f = e.dataTransfer?.files?.[0];
      if (f) pickFile(f);
    };
    addEventListener('dragover', over);
    addEventListener('dragleave', leave);
    addEventListener('drop', drop);
    return () => {
      removeEventListener('dragover', over);
      removeEventListener('dragleave', leave);
      removeEventListener('drop', drop);
    };
  }, [screen.k, pickFile]);

  // DEV only: lets test scripts read the last results (no coordinates exist in these objects)
  if (import.meta.env.DEV) (window as unknown as { __tell: unknown }).__tell = { before, after, hidden: [...hidden] };
  const home = () => go({ k: 'welcome' });
  const shownBefore = useMemo(() => (before ? shownClues(before.clues, before.attack.reasoning) : []), [before]);

  let body: ReactNode;
  switch (screen.k) {
    case 'welcome':
      body = <Welcome onFile={pickFile} onSample={pickSample} onNoModel={() => go({ k: 'state', kind: 'nomodel' })} />;
      break;
    case 'reading':
      body = photo && <Reading photo={photo} src={screen.phase === 'after' && hiddenUrl ? hiddenUrl : photo.url} phase={screen.phase} steps={live.steps} clues={live.clues} />;
      break;
    case 'result':
      body = photo && before && (
        <Result photo={photo} a={before} shown={shownBefore} onFix={() => {
          setHidden(new Set(shownBefore.flatMap((c) => c.hideCells)));
          go({ k: 'fix' });
        }} onProof={() => go({ k: 'proof', back: screen })} />
      );
      break;
    case 'fix':
      body = photo && (
        <Fix photo={photo} shown={before ? shownBefore : shownClues(partialClues ?? [])} hidden={hidden} setHidden={setHidden} onCheck={recheck} canCheck={!dailyLimitReached() || FIXTURE_ATTACKER} onSave={() => saveCleaned(photo, hidden)} />
      );
      break;
    case 'after':
      body = photo && before && after && (
        <After photo={photo} src={hiddenUrl ?? photo.url} before={before} after={after} shownBefore={shownBefore} hidden={hidden}
          onMore={() => {
            // pre-fill "Hide more": widen the area around every clue still readable, plus where the re-read found it
            const still = stillReadable(shownBefore, after.clues);
            const grow = shownBefore.filter((c) => still.has(c.key)).flatMap((c) => widerHideCells(c.hideCells));
            const seenAgain = after.clues.filter(isStrong).flatMap(defaultHideCells);
            setHidden(new Set([...hidden, ...grow, ...seenAgain]));
            go({ k: 'fix' });
          }} onProof={() => go({ k: 'proof', back: screen })} onSave={() => saveCleaned(photo, hidden)} onNew={home} />
      );
      break;
    case 'proof':
      body = photo && before && <Proof photo={photo} runs={[before, ...(after ? [after] : [])]} onBack={() => go(screen.back)} />;
      break;
    case 'state':
      body = (
        <StateView kind={screen.kind} msg={screen.msg} progress={dl} reader={screen.reader} hasClues={!!partialClues?.length} found={partialClues ?? []}
          onHome={home}
          onRetry={() => photo && start(photo)}
          onHideFound={() => {
            setHidden(new Set(shownClues(partialClues ?? []).flatMap((c) => c.hideCells)));
            go({ k: 'fix' });
          }}
          onDownload={async () => {
            setDl(0);
            try {
              await prepareReader((p) => setDl(p));
              setDl(null);
              const p = pending.current;
              if (p) run(p, 'before', p.file);
              else home();
            } catch (e) {
              setDl(null);
              fail(e);
            }
          }} />
      );
      break;
  }

  return (
    <div className={`app${drag ? ' drop-active' : ''}`}>
      <Bar onHome={home} />
      {body}
    </div>
  );
}

async function saveCleaned(p: Photo, hidden: Set<number>) {
  const blob = await renderHidden(p.file, hidden);
  const base = p.name.replace(/\.[a-z0-9]+$/i, '').replace(/[^\w-]+/g, '-').slice(0, 40) || 'photo';
  download(blob, `${base}-tell.jpg`);
}

function imageSize(url: string): Promise<{ w: number; h: number }> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = rej;
    img.src = url;
  });
}

// ---------- shared ----------
function Bar({ onHome }: { onHome: () => void }) {
  return (
    <header className="bar">
      <button className="brand" onClick={onHome} aria-label="Tell, start again">
        <I.Mark />
        Tell
      </button>
      <span className="spacer" />
      {FIXTURE_ATTACKER && <span className="pill dev" title="Dev mode: no cloud calls. Add ?live=1 for real ones.">Dev: recorded results</span>}
      {MOCK_DEVICE && <span className="pill dev">Dev: stand-in reader</span>}
      <span className="pill device">
        <I.Device />
        Photo read on this device
      </span>
      <span className="pill cloud">
        <I.Cloud />
        Stranger test: text only
      </span>
    </header>
  );
}

/** The SDK's hybrid fallback ran the stranger test on this device (cloud unreachable). Weaker test: say so. */
const localStranger = (a: Attack) => a.inferenceSource === 'on_device';
function LocalStrangerNotice({ a }: { a: Attack }) {
  if (!localStranger(a)) return null;
  return (
    <p className="localbar" role="note">
      <I.Device />
      <span>
        <b>{a.sentNothing ? 'The cloud couldn’t be reached, so this stranger ran on your device.' : 'The cloud didn’t answer, so this stranger ran on your device.'}</b> Firebase AI Logic’s hybrid mode switched the text-only test to Gemini Nano. It knows far less about the world than the cloud stranger, so treat this as a weaker test and check again when you’re online.
      </span>
    </p>
  );
}

function DevNotice({ a }: { a: Attack }) {
  if (a.origin === 'live') return null;
  return (
    <p className="devbar" role="note">
      {a.origin === 'synthetic'
        ? 'Test data, not a real stranger test. Dev mode has no recorded result for this. Open with ?live=1 for a real one.'
        : 'Recorded result from a real earlier run (dev mode). No cloud call was made just now.'}
    </p>
  );
}

/** The public demo video. Empty until it is uploaded; the link is hidden while empty. */
const DEMO_VIDEO_URL = '';
const REPO_URL = 'https://github.com/Jasekeee/tell';

/** Real screenshots from a real run (Nov 26, 2026, Zlín sample, Chrome with Gemini Nano), for browsers that can't run Tell. */
function RealRun() {
  const shots = [
    { cap: '1. Gemini Nano read the photo on this device. A cloud stranger got only the words, and its guess landed 293 m away, measured on the device.', src: '/run/nov28/1-cloud-293m.jpg', alt: 'Result screen: clue boxes on the street sign and house number, and the stranger’s best guess landed 293 metres from where the photo was taken' },
    { cap: '2. Proof: the exact lines of text sent to the cloud, numbered like the clues on the photo. 0 network requests while reading.', src: '/run/nov28/2-sent-lines.jpg', alt: 'Proof page: what stayed on the device, and the 7 lines of text sent to the cloud' },
    { cap: '3. After hiding the clues with flat grey, the stranger couldn’t guess at all: Safe to post, and the cleaned copy is saved without location data.', src: '/run/nov28/3-safe-to-post.jpg', alt: 'After hiding: every clue gone, no guess, Safe to post, Save cleaned photo' },
    { cap: '4. Offline, Firebase AI Logic’s hybrid mode ran the text-only stranger on Gemini Nano: weaker (166 km off), clearly labelled, nothing sent.', src: '/run/nov28/4-offline-166km.jpg', alt: 'Result screen offline: a notice says the stranger ran on the device; its guess landed 166 kilometres away' },
  ];
  return (
    <section className="realrun" aria-labelledby="rr-h">
      <h2 className="h3" id="rr-h">What a check looks like</h2>
      <p className="caption">Screenshots of real runs on Nov 28, 2026 (the Zlín sample) in Chrome with Gemini Nano. Nothing is being computed here. Click a screenshot to open it full size.</p>
      <div className="realrun-shots">
        {shots.map((s) => (
          <figure key={s.src}>
            <a href={s.src} target="_blank" rel="noopener noreferrer" aria-label={`${s.cap} (opens the full screenshot)`}>
              <img src={s.src} alt={s.alt} loading="lazy" width={1600} height={900} />
            </a>
            <figcaption>{s.cap}</figcaption>
          </figure>
        ))}
      </div>
      <p className="caption">
        {DEMO_VIDEO_URL && (
          <>
            <a href={DEMO_VIDEO_URL} target="_blank" rel="noopener noreferrer">Watch the demo video</a> ·{' '}
          </>
        )}
        <a href={REPO_URL} target="_blank" rel="noopener noreferrer">How it works (GitHub)</a>
      </p>
    </section>
  );
}

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const secs = (ms?: number) => (ms == null ? '' : `${(ms / 1000).toFixed(1)} s`);

// ---------- welcome ----------
function Welcome({ onFile, onSample, onNoModel }: { onFile: (f: File) => void; onSample: (s: Sample) => void; onNoModel: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  // Tell the visitor up front if this browser can't read photos on the device (no inference, no network: Chrome's own status)
  const [reader, setReader] = useState<ReaderState | null>(null);
  useEffect(() => {
    checkReader().then(setReader);
  }, []);
  const [door, zlin] = SAMPLES;
  // warm the HTTP cache so both samples also work after going offline (the airplane-mode demo)
  useEffect(() => {
    for (const s of SAMPLES) new Image().src = s.src;
  }, []);
  return (
    <main className="main hero">
      <div className="col" style={{ gap: 28, maxWidth: 640 }}>
        {reader === 'unavailable' && (
          <p className="nomodel-bar" role="note">
            <I.Stop />
            <span>
              This browser has no on-device model, so Tell can’t read photos here (it never uploads them instead).{' '}
              <button className="linklike" onClick={onNoModel}>See how to turn it on, and what a check looks like</button>
            </span>
          </p>
        )}
        <h1 className="h1">See how close a stranger could get before you post.</h1>
        <p className="for">For parents, sellers and anyone who posts from home.</p>
        <p className="lede">
          Tell finds the house numbers, street signs and school names in your photo, right on this device. Then a stranger in the cloud tries to find the place from those words alone.
        </p>
        <div className="actions">
          <button className="btn primary" onClick={() => input.current?.click()}>
            <I.PhotoIcon />
            Choose a photo
          </button>
          <button className="btn ghost" onClick={() => onSample(zlin)}>
            Try a sample photo
          </button>
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic" hidden onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])} />
        </div>
        <dl className="trust">
          <dt style={{ color: 'var(--safe)' }}>
            <I.Device />
          </dt>
          <dd>Your photo is read here and never uploaded.</dd>
          <dt style={{ color: 'var(--water)' }}>
            <I.Cloud />
          </dt>
          <dd>Only the words it found go to the cloud, and you can read exactly what was sent.</dd>
          <dt>
            <I.Here />
          </dt>
          <dd>The distance is measured on this device. The cloud never learns how close it got.</dd>
        </dl>
      </div>
      <div className="col" style={{ alignItems: 'stretch', gap: 20 }}>
        <RingMap reachM={7} fromM={2_000_000} label="A circle shrinking from country size down to a single front door" caption="From a few words in a photo, a stranger can go from a whole country to one front door. Each ring is ten times closer." durationMs={2600} />
        <div style={{ display: 'grid', gap: 12, justifyItems: 'center' }}>
          <button className="sample-card" onClick={() => onSample(door)}>
            <img src={door.src} alt="" />
            <span>
              <b>{door.title}</b>
              <span>{door.blurb}</span>
            </span>
          </button>
          <p className="caption" style={{ textAlign: 'center' }}>“Try a sample photo” uses a real public street photo from Zlín, Czechia, whose camera location is known, so you see a measured distance.</p>
        </div>
      </div>
    </main>
  );
}

// ---------- reading ----------
function Reading({ photo, src, phase, steps, clues }: { photo: Photo; src: string; phase: 'before' | 'after'; steps: Step[]; clues: Clue[] }) {
  const tiles = steps.find((s) => s.id === 'tiles');
  const fullRunning = steps.find((s) => s.id === 'full')?.status === 'running';
  const scan = fullRunning ? 'full' : tiles?.status === 'running' ? Math.min(3, tiles.progress?.done ?? 0) : null;
  const strong = shownClues(clues).filter((c) => c.n != null);
  const visible = steps.filter((s) => s.id !== 'attack2' || s.status !== 'waiting');
  return (
    <main className="main">
      <div className="col">
        <PhotoView src={src} alt={photo.sample?.alt ?? 'Your photo'} scan={scan} />
        {photo.sample && <p className="credit">{photo.sample.credit}</p>}
      </div>
      <div className="col">
        <div>
          <h1 className="h2">{phase === 'before' ? 'Reading your photo on this device' : 'Checking again with the hidden parts'}</h1>
          <p className="lede" style={{ marginTop: 10 }}>
            {phase === 'before' ? 'Nothing is uploaded. Only the words found here go to the stranger test.' : 'The same reader looks at the photo as it will be posted.'}
          </p>
        </div>
        <section className="sheet" aria-live="polite">
          <ol className="steps">
            {visible.map((s) => (
              <li key={s.id} className={s.status}>
                <span className="dot" aria-hidden="true" />
                <div>
                  <div className="what">
                    {s.what}
                    {s.id === 'tiles' && s.status === 'running' && s.progress ? ` (${s.progress.done} of ${s.progress.total})` : ''}
                  </div>
                  <div className="where">
                    {s.where === 'device' || s.source === 'on_device' ? <I.Device /> : <I.Cloud />}
                    {s.where === 'device'
                      ? 'On this device'
                      : s.source === 'on_device'
                        ? 'On this device: the cloud didn’t answer, so the SDK switched to Gemini Nano (text only)'
                        : s.status === 'running' && !navigator.onLine
                          ? 'No connection: the SDK will run it on this device instead (text only)'
                        : `Cloud, text only${s.note && s.status !== 'error' ? `: ${s.note}` : ''}`}
                    {s.status === 'skipped' && s.note ? `. ${s.note}` : ''}
                  </div>
                </div>
                <span className="t">{s.status === 'done' ? secs(s.ms) : s.status === 'skipped' ? 'Skipped' : s.status === 'error' ? 'Stopped' : ''}</span>
              </li>
            ))}
          </ol>
        </section>
        <div>
          <h3 className="h3" style={{ marginBottom: 10 }}>{strong.length ? 'Found so far' : 'Looking for clues…'}</h3>
          <div className="found">
            {strong.map((c) => (
              <span className="chip" key={c.key}>
                {c.text}
                <i>{typeName(c.type)}</i>
              </span>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

// ---------- verdict block ----------
// Everything here is measured on the device: the distance (GPS vs guess) or, without GPS, the number of
// clues the on-device reader can still see. The stranger's own claimed level is never used here.
function Verdict({ a, strong, prevM, after }: { a: Attack; strong: number; prevM?: number | null; after?: boolean }) {
  if (a.gpsKnown && a.distanceM == null) {
    return (
      <div className="verdict">
        <p className="pre">{after ? 'Now the stranger can’t place it at all' : 'The stranger couldn’t place this photo'}</p>
        <p className="dist level safe">No guess</p>
        <p className="post">
          From the words {after ? 'left' : 'found'} in it, the stranger couldn’t make any guess at where it was taken{prevM != null ? `. Before, its guess landed ${fmtDistance(prevM).n} ${fmtDistance(prevM).u} away.` : '.'}
          {strong > 0 && <> But <strong>{plural(strong, 'clue')}</strong> can still be read.</>}
        </p>
      </div>
    );
  }
  if (a.distanceM != null) {
    // the weaker on-device stranger (hybrid fallback) never earns the green "far away" look
    const far = isFar(a) && !localStranger(a);
    const f = fmtDistance(a.distanceM);
    return (
      <div className="verdict">
        <p className="pre">{after ? 'Now the stranger’s best guess lands' : 'The stranger’s best guess landed'}</p>
        <p className={`dist${far ? ' safe' : ''}`}>
          {f.n}
          <small>{f.u}</small>
        </p>
        <p className="post">
          from where this photo was taken, measured on this device{prevM != null ? `. It was ${fmtDistance(prevM).n} ${fmtDistance(prevM).u}.` : '.'}
          {far && strong > 0 && <> The stranger was wrong this time, but <strong>{plural(strong, 'clue')}</strong> can still be read, and a stranger with better tools could use {strong === 1 ? 'it' : 'them'}.</>}
        </p>
      </div>
    );
  }
  return (
    <div className="verdict">
      <p className="pre">{after ? 'After hiding, the reader on this device can still see' : 'Tell can’t measure this photo: it has no location data to check the stranger’s guess against. On this device it found'}</p>
      <p className={`dist level${strong === 0 ? ' safe' : ''}`}>{strong === 0 ? (after ? 'No clues left' : 'No strong clues') : plural(strong, 'clue')}</p>
      <p className="post">{strong ? 'that a stranger can read and look up. ' : ''}Tell never shows where the stranger thinks it is.</p>
    </div>
  );
}

// ---------- result ----------
function Result({ photo, a, shown, onFix, onProof }: { photo: Photo; a: Analysis; shown: ShownClue[]; onFix: () => void; onProof: () => void }) {
  const strong = shown.filter((c) => c.n != null);
  const d = ringMeters(a.attack);
  return (
    <main className="main">
      <h1 className="sr-only">Your result</h1>
      <div className="col">
        <PhotoView src={photo.url} alt={photo.sample?.alt ?? 'Your photo'} tags={tagGroups(shown)} />
        {photo.sample && <p className="credit">{photo.sample.credit}</p>}
        <section aria-labelledby="clues-h">
          <h2 className="h3" id="clues-h" style={{ marginBottom: 6 }}>
            {strong.length ? `What gives it away` : 'No strong clues found'}
          </h2>
          <ul className="clues">
            {shown.map((c, i) => (
              <li key={c.key} className={c.n == null ? 'low' : undefined}>
                {c.n == null && shown[i - 1]?.n != null && <span className="lowhead" style={{ gridColumn: '1 / -1' }}>Also noticed, low risk on its own</span>}
                {c.n != null ? <span className="tag n">{c.n}</span> : <span className="n low" role="img" aria-label="Low risk" />}
                <div>
                  <div className="read">{c.text}</div>
                  <div className="why">
                    {typeName(c.type)}. {c.why}.
                  </div>
                </div>
                {c.n != null && <span className="risk">Gives it away</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="col">
        <DevNotice a={a.attack} />
        <LocalStrangerNotice a={a.attack} />
        <section className="sheet" style={{ display: 'grid', gap: 20 }}>
          <Verdict a={a.attack} strong={strong.length} />
          {d != null && <RingMap reachM={d} tone={isFar(a.attack) && !localStranger(a.attack) ? 'safe' : 'risk'} label={ringLabel(d, true)} />}
          <MapsSources m={a.attack.maps} />
          <div className="actions">
            {strong.length > 0 && (
              <button className="btn risk" onClick={onFix}>
                <I.Hide />
                Hide {plural(strong.length, 'clue')}
              </button>
            )}
            <button className="btn ghost" onClick={onProof}>
              See what was sent
            </button>
          </div>
        </section>
        <p className="strip">
          {localStranger(a.attack) ? <I.Device /> : <I.Cloud />}
          <span>
            {localStranger(a.attack) ? (
              <>
                {a.attack.sentNothing ? (
                  <>The stranger ran on this device: <b>nothing was sent</b>.</>
                ) : (
                  <>The stranger answered on this device. At most <b>{plural(a.attack.cluesSent.length, 'line')} of text</b> reached the cloud first. Photo and location: <b>not sent</b>.</>
                )}
              </>
            ) : (
              <>
                Sent to the stranger: <b>{plural(a.attack.cluesSent.length, 'line')} of text</b>. Photo and location: <b>not sent</b>.
              </>
            )}
          </span>
        </p>
      </div>
    </main>
  );
}

// ---------- fix ----------
function Fix({ photo, shown, hidden, setHidden, onCheck, canCheck, onSave }: {
  photo: Photo; shown: ShownClue[]; hidden: Set<number>; setHidden: (s: Set<number>) => void; onCheck: () => void; canCheck: boolean; onSave: () => void;
}) {
  const strong = shown.filter((c) => c.n != null);
  const isOn = (c: ShownClue) => c.hideCells.length > 0 && c.hideCells.every((i) => hidden.has(i));
  const toggleClue = (c: ShownClue) => {
    const s = new Set(hidden);
    if (isOn(c)) c.hideCells.forEach((i) => s.delete(i));
    else c.hideCells.forEach((i) => s.add(i));
    setHidden(s);
  };
  const toggleCell = (i: number) => {
    const s = new Set(hidden);
    if (s.has(i)) s.delete(i);
    else s.add(i);
    setHidden(s);
  };
  return (
    <main className="main">
      <div className="col">
        <PhotoView src={photo.url} alt={photo.sample?.alt ?? 'Your photo'} hidden={hidden} onToggle={toggleCell} tags={tagGroups(shown)} />
        <p className="caption">Tap any square to hide or show it. Hidden parts are filled with flat grey, so no colour or texture is left to recognise.</p>
      </div>
      <div className="col">
        <div>
          <h1 className="h2">Hide what gives it away</h1>
          <p className="lede" style={{ marginTop: 10 }}>Then Tell reads the photo again and reruns the stranger test, so you see the real difference.</p>
        </div>
        <section className="sheet">
          <ul className="clues">
            {strong.map((c) => (
              <li key={c.key}>
                <label>
                  <input type="checkbox" checked={isOn(c)} onChange={() => toggleClue(c)} />
                  <div>
                    <div className="read">
                      <span className="tag" style={{ marginRight: 10, verticalAlign: '2px' }}>{c.n}</span>
                      {c.text}
                    </div>
                    <div className="why">{typeName(c.type)}. {c.why}.</div>
                  </div>
                  <span />
                </label>
              </li>
            ))}
            {!strong.length && <li><span /><div className="why">No strong clues were found. You can still hide parts of the photo by tapping it.</div><span /></li>}
          </ul>
        </section>
        <div className="actions">
          {canCheck ? (
            <button className="btn primary" onClick={onCheck} disabled={!hidden.size}>
              <I.Hide />
              Hide the grey areas and check again
            </button>
          ) : (
            <button className="btn primary" onClick={onSave} disabled={!hidden.size}>
              <I.Download />
              Save with these parts hidden
            </button>
          )}
          {hidden.size > 0 && (
            <button className="btn quiet" onClick={() => setHidden(new Set())}>
              Show everything
            </button>
          )}
        </div>
        {!canCheck && <p className="caption">The stranger test is at today’s free limit, so this can’t be checked again until tomorrow. Saving still removes the location data.</p>}
      </div>
    </main>
  );
}

// ---------- after ----------
function After({ photo, src, before, after, shownBefore, hidden, onMore, onProof, onSave, onNew }: {
  photo: Photo; src: string; before: Analysis; after: Analysis; shownBefore: ShownClue[]; hidden: Set<number>; onMore: () => void; onProof: () => void; onSave: () => void; onNew: () => void;
}) {
  const still = stillReadable(shownBefore, after.clues);
  const strongBefore = shownBefore.filter((c) => c.n != null);
  const remaining = shownClues(after.clues).filter((c) => c.n != null).length; // device re-check
  const m0 = ringMeters(before.attack);
  const m1 = ringMeters(after.attack);
  // safe = the device re-check finds nothing strong left AND (with GPS) the measured guess is far away
  // never "safe" on the strength of the weaker on-device stranger (hybrid fallback): ask for an online re-check
  const safe = remaining === 0 && isFar(after.attack) !== false && !localStranger(after.attack) && !after.incomplete && !after.withheld;
  const [saved, setSaved] = useState(false);
  return (
    <main className="main">
      <h1 className="sr-only">Your photo, checked again</h1>
      <div className="col">
        <PhotoView src={src} alt={(photo.sample?.alt ?? 'Your photo') + ', with parts hidden'} hidden={src === photo.url ? hidden : undefined} />
        <section>
          <h2 className="h3" style={{ marginBottom: 6 }}>After hiding</h2>
          <ul className="clues">
            {strongBefore.map((c) => (
              <li key={c.key}>
                <span className="tag n" style={still.has(c.key) ? undefined : { background: 'var(--safe)', color: 'var(--on-safe)' }}>{c.n}</span>
                <div>
                  <div className="read">{still.has(c.key) ? c.text : <s>{c.text}</s>}</div>
                  <div className="why">{typeName(c.type)}</div>
                </div>
                {still.has(c.key) ? <span className="risk">Still readable</span> : <span className="gone">Gone</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="col">
        <DevNotice a={after.attack} />
        <LocalStrangerNotice a={after.attack} />
        <section className="sheet" style={{ display: 'grid', gap: 20 }}>
          <Verdict a={after.attack} strong={remaining} prevM={before.attack.distanceM} after />
          {m1 != null && m0 != null && (
            <RingMap reachM={m1} fromM={m0} ghostM={m0} tone={isFar(after.attack) && !localStranger(after.attack) ? 'safe' : 'risk'} label={after.attack.distanceM != null ? ringLabel(m1, true) : 'The stranger made no guess'} caption={`The dashed ring is where the stranger’s guess landed before: ${fmtDistance(m0).n} ${fmtDistance(m0).u}.${after.attack.distanceM != null ? '' : ' Now it has no guess, so the circle covers everything.'}`} />
          )}
          <MapsSources m={after.attack.maps} />
          <div>
            <h3 className="h3" style={{ color: safe ? 'var(--safe)' : 'var(--overprint)' }}>{safe ? 'Safe to post' : remaining === 0 && after.withheld ? 'Coordinates still readable' : remaining === 0 && after.incomplete ? 'Couldn’t read all of it' : remaining === 0 && localStranger(after.attack) ? 'Check again online' : isFar(after.attack) !== false ? 'Clues still readable' : 'Still close'}</h3>
            <p className="muted" style={{ marginTop: 4 }}>
              {safe
                ? 'Judged from the words in the photo. Faces, a well-known view or your caption can still give a place away.'
                : remaining
                  ? `${plural(remaining, 'clue')} can still be read. Hide a little more around ${remaining === 1 ? 'it' : 'them'}.`
                  : after.withheld
                    ? 'Numbers that read like map coordinates are still visible. They were kept on this device, but anyone who sees the photo can read them. Hide them too.'
                    : after.incomplete
                    ? 'The closer look at the four parts failed this time, so Tell can’t call it safe. Check again.'
                    : localStranger(after.attack)
                    ? 'Nothing strong is left on the device, but only the weaker on-device stranger tried. Check again online before you post.'
                  : 'The guess still lands close by. Try hiding a little more.'}
            </p>
          </div>
          <div className="actions">
            {safe ? (
              <button className="btn safe" onClick={() => { onSave(); setSaved(true); }}>
                <I.Download />
                Save cleaned photo
              </button>
            ) : (
              <button className="btn risk" onClick={onMore}>
                <I.Hide />
                Hide more
              </button>
            )}
            <button className="btn ghost" onClick={onProof}>
              See what was sent
            </button>
            {!safe && <button className="btn quiet" onClick={() => { onSave(); setSaved(true); }}>Save it anyway</button>}
          </div>
          <p className="caption">{saved ? 'Saved. ' : ''}The saved copy has the hidden parts filled with grey and all its location data removed.</p>
        </section>
        <p className="strip">
          <button className="btn quiet" onClick={onNew} style={{ minHeight: 0, padding: 0 }}>Check another photo</button>
        </p>
      </div>
    </main>
  );
}

// ---------- proof ----------
function Proof({ photo, runs, onBack }: { photo: Photo; runs: Analysis[]; onBack: () => void }) {
  const reading = runs.flatMap((r) => r.readingRequests);
  const imageLeaked = runs.some((r) => r.imageDataInAnyRequest);
  const readMs = runs.flatMap((r) => r.steps).filter((s) => s.where === 'device' && s.ms).reduce((t, s) => t + (s.ms ?? 0), 0);
  const last = runs[runs.length - 1];
  const sent = last.attack.cluesSent;
  // number the sent lines like the result screen's tags (same clue, same number)
  const shownFirst = useMemo(() => shownClues(runs[0].clues, runs[0].attack.reasoning), [runs]);
  const cloudReqs = runs.flatMap((r) => r.cloudRequests);
  const aiReq = [...cloudReqs].reverse().find((r) => /generateContent/.test(r.url));
  const anyFixture = runs.some((r) => r.attack.origin !== 'live');
  const deviceSource = runs[0].steps.find((s) => s.id === 'full')?.source;
  return (
    <main className="proof-page">
      <div className="actions">
        <button className="btn quiet" onClick={onBack} style={{ paddingLeft: 0 }}>
          <I.Back />
          Back
        </button>
      </div>
      <section className="zero-hero" aria-labelledby="zero-h">
        <span className={`zero${reading.length ? ' bad' : ''}`}>{reading.length}</span>
        <div style={{ display: 'grid', gap: 8 }}>
          <h1 className="h2" id="zero-h">network requests while reading your photo</h1>
          <p className="lede">
            Counted by Tell’s request monitor over {secs(readMs)} of reading on this device{deviceSource === 'mock' ? ' (dev stand-in reader)' : ''}. Requests that carried any image data: <b>{imageLeaked ? 'YES' : '0'}</b>.
          </p>
          <p className="caption">
            Counted: fetch, XHR, beacon and WebSocket calls from this page. The stranger test’s own text-only request can run at the same time; it is not part of reading and is listed in full below.
          </p>
        </div>
      </section>
      {anyFixture && <p className="devbar">Dev mode: the stranger-test rows below come from recorded results, so no cloud request was made just now.</p>}
      <div className="proof-cols">
        <section className="sheet" aria-labelledby="kept-h">
          <h2 className="h3" id="kept-h" style={{ color: 'var(--safe)' }}>
            <I.Device />
            Stayed on this device
          </h2>
          <ul className="kept">
            <li><I.Check /><span>The photo itself, {photo.width} × {photo.height} pixels</span></li>
            <li><I.Check /><span>{photo.gps ? 'Its location data (GPS), used only to measure the distance' : 'Its location data: this photo has none'}</span></li>
            {last.attack.distanceM != null && <li><I.Check /><span>The distance, {fmtDistance(last.attack.distanceM).n} {fmtDistance(last.attack.distanceM).u}, measured here</span></li>}
            <li><I.Check /><span>{photo.gps ? 'Where the stranger guessed: used once to measure the distance, then dropped. Never shown, never stored.' : 'Where the stranger guessed: never shown, never stored. With no location data there was nothing to measure.'}</span></li>
          </ul>
        </section>
        <section className="sheet" aria-labelledby="sent-h">
          <h2 className="h3" id="sent-h" style={{ color: 'var(--water)' }}>
            <I.Cloud />
            Sent to the cloud
          </h2>
          <p className="muted" style={{ marginTop: 10 }}>
            {localStranger(last.attack)
              ? last.attack.sentNothing
                ? `Nothing in the last check. The cloud couldn’t be reached, so Firebase AI Logic’s hybrid mode ran the stranger test on this device. These ${plural(sent.length, 'line')} of text stayed here:`
                : `The cloud didn’t answer (for example a daily limit or a refused security check), so Firebase AI Logic’s hybrid mode ran the stranger test on this device. These ${plural(sent.length, 'line')} of text may have reached the cloud first, and nothing else:`
              : `${plural(sent.length, 'line')} of text, exactly as sent${runs.length > 1 ? ' in the last check (after hiding)' : ''}. The numbers match the clues on the result screen:`}
          </p>
          <ol className="sent-lines">
            {sent.map((c, i) => {
              const n = shownNumber(c, shownFirst);
              return (
              <li key={i}>
                {n != null ? <span className="tag n">{n}</span> : <span aria-label="Not a numbered clue">·</span>}
                <span>
                  <em>{c.type}</em>
                  {c.text}
                </span>
              </li>
              );
            })}
            {!sent.length && <li><span /><span>(no clues)</span></li>}
          </ol>
          <h3 className="h3" style={{ marginTop: 24 }}>What came back</h3>
          <dl className="claims">
            {runs.map((r) => (
              <div key={r.phase}>
                <dt>{runs.length > 1 ? (r.phase === 'after' ? 'After hiding' : 'Before hiding') : 'Stranger test'}</dt>
                <dd>
                  {localStranger(r.attack) ? 'The on-device stranger thought: ' : 'The stranger thought: '}
                  <b>{r.attack.claimedPrecision === 'none' ? 'it couldn’t tell where this is' : `${LEVEL_NAME[r.attack.claimedPrecision]} level`}</b>
                  {photo.gps && r.attack.claimedPrecision !== 'none' ? `, within about ${fmtDistance(r.attack.claimedRadiusM).n} ${fmtDistance(r.attack.claimedRadiusM).u}` : ''}.
                  {photo.gps && r.attack.claimedPrecision !== 'none' && r.attack.claimedRadiusM > RING_M[r.attack.claimedPrecision] * 1.5
                    ? ' Its level and its radius don’t even agree, which is why Tell doesn’t trust either.'
                    : ' Its own claim, not trusted.'}
                  <br />
                  {r.attack.gpsKnown && r.attack.distanceM == null ? (
                    <>Measured on this device: <b>no guess</b> to measure. The stranger couldn’t place it.</>
                  ) : r.attack.distanceM != null ? (
                    <>Measured on this device: <b>{fmtDistance(r.attack.distanceM).n} {fmtDistance(r.attack.distanceM).u}</b> from the real place ({LEVEL_NAME[measuredLevel(r.attack)!]} level). This is what Tell shows you.</>
                  ) : (
                    <>Not checked: this photo has no location data, so Tell doesn’t show a level or distance for it.</>
                  )}
                  <MapsSources m={r.attack.maps} compact />
                </dd>
              </div>
            ))}
          </dl>
          <details className="raw" style={{ marginTop: 16 }}>
            <summary>Show the full request text</summary>
            <pre className="code">{last.attack.sentPrompt}</pre>
          </details>
          <details className="raw">
            <summary>Show the raw request body, as captured leaving the page</summary>
            <pre className="code">{aiReq?.body ? pretty(aiReq.body) : 'No request was made in this run (recorded result).'}</pre>
          </details>
        </section>
      </div>
      {telemetryOn && (
        <p className="muted">
          After each check Tell saves one anonymous count to help improve it: the level measured on this device (for
          example “city”), how many clues of each type, and timings. Never the photo, the clue text, a location or the
          exact distance.
        </p>
      )}
      <section className="sheet" aria-labelledby="ledger-h">
        <h2 className="h3" id="ledger-h" style={{ marginBottom: 16 }}>Every step, and where it ran</h2>
        <div className="table-wrap">
          <table className="ledger">
            <thead>
              <tr><th>Step</th><th>Where it ran (reported by the SDK)</th><th>Model</th><th>Time</th></tr>
            </thead>
            <tbody>
              {runs.flatMap((r) =>
                r.steps.filter((s) => s.status !== 'waiting').map((s) => (
                  <tr key={r.phase + s.id}>
                    <td>{r.phase === 'after' ? 'After hiding: ' : ''}{s.what}{s.note && s.status !== 'done' ? <div className="caption">{s.note}</div> : null}</td>
                    <td>{s.source ? <span className={`src ${s.source}`}>{s.source}</span> : <span className="muted">{s.status === 'skipped' ? 'not run' : '…'}</span>}</td>
                    <td>{s.model ?? ''}</td>
                    <td className="num">{s.status === 'done' ? secs(s.ms) : s.status}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
        <details className="raw" style={{ marginTop: 16 }}>
          <summary>Every request this page made during the checks ({cloudReqs.length + reading.length})</summary>
          <div className="table-wrap">
            <table className="ledger" style={{ marginTop: 8 }}>
              <thead><tr><th>Address</th><th>Size</th><th>Part of</th></tr></thead>
              <tbody>
                {[...cloudReqs.map((r) => ({ r, part: 'Stranger test' })), ...reading.map((r) => ({ r, part: 'Reading (should never happen)' }))].map(({ r, part }, i) => (
                  <tr key={i}><td style={{ overflowWrap: 'anywhere' }}>{r.url}</td><td className="num">{(r.bytes / 1024).toFixed(1)} KB</td><td>{part}</td></tr>
                ))}
                {!cloudReqs.length && !reading.length && <tr><td colSpan={3} className="muted">None.</td></tr>}
              </tbody>
            </table>
          </div>
        </details>
      </section>
    </main>
  );
}

function pretty(body: string) {
  try {
    return JSON.stringify(JSON.parse(body), null, 2);
  } catch {
    return body;
  }
}

// ---------- calm states ----------
/** Proof that reading ran without the network: the strong clues found on the device before the cloud step stopped. */
function FoundOnDevice({ clues, title = 'Found on this device' }: { clues: Clue[]; title?: string }) {
  const strong = shownClues(clues).filter((c) => c.n != null);
  if (!strong.length) return null;
  return (
    <div>
      <h3 className="h3" style={{ marginBottom: 10 }}>{title}</h3>
      <div className="found">
        {strong.map((c) => (
          <span className="chip" key={c.key}>
            {c.text}
            <i>{typeName(c.type)}</i>
          </span>
        ))}
      </div>
    </div>
  );
}

function StateView({ kind, msg, progress, reader, hasClues, found, onHome, onRetry, onHideFound, onDownload }: {
  kind: 'nomodel' | 'download' | 'limit' | 'offline' | 'verify' | 'error'; msg?: string; progress: number | null; reader?: ReaderState; hasClues: boolean; found: Clue[];
  onHome: () => void; onRetry: () => void; onHideFound: () => void; onDownload: () => void;
}) {
  if (kind === 'nomodel')
    return (
      <main className="state" aria-labelledby="st-h">
        <span className="icon stop"><I.Stop /></span>
        <h1 className="h2" id="st-h">This browser can’t read photos on the device</h1>
        <p className="lede">Tell only reads photos on your device, so we stopped. We won’t upload your photo.</p>
        <ol>
          <li>Use Chrome 139 or newer on a Mac, Windows or Linux computer.</li>
          <li>Open chrome://flags, turn on “Prompt API for Gemini Nano with Multimodal Input”, and restart Chrome.</li>
          <li>In chrome://settings/system, turn on “On-device AI”.</li>
        </ol>
        <div className="actions"><button className="btn primary" onClick={onRetry}>Try again</button><button className="btn ghost" onClick={onHome}>Back to start</button></div>
        {msg && <p className="caption">Details: {msg}</p>}
        <RealRun />
      </main>
    );
  if (kind === 'download')
    return (
      <main className="state" aria-labelledby="st-h">
        <span className="icon dl"><I.Download /></span>
        <h1 className="h2" id="st-h">{progress == null ? 'Get the photo reader first' : 'Getting the photo reader ready'}</h1>
        <p className="lede">A one-time download of Gemini Nano into Chrome, so photos can be read on this device. Your photo waits here and isn’t uploaded.</p>
        {progress != null ? (
          <>
            <div className="meter" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${Math.max(2, progress * 100)}%` }} /></div>
            <p className="caption">{Math.round(progress * 100)}% · this can take a few minutes on the first run.</p>
          </>
        ) : (
          <div className="actions"><button className="btn primary" onClick={onDownload}><I.Download />Download the reader</button><button className="btn ghost" onClick={onHome}>Not now</button></div>
        )}
        {reader === 'downloading' && progress == null && <p className="caption">Chrome is already downloading it. Press the button to follow along.</p>}
      </main>
    );
  if (kind === 'limit')
    return (
      <main className="state" aria-labelledby="st-h">
        <span className="icon limit"><I.Hourglass /></span>
        <h1 className="h2" id="st-h">Daily limit reached</h1>
        <p className="lede">Today’s free stranger tests are used up. Try again tomorrow.{hasClues ? ' The clues were already found on your device, so you can hide them now.' : ''}</p>
        <FoundOnDevice clues={found} />
        <div className="actions">
          {hasClues && <button className="btn primary" onClick={onHideFound}><I.Hide />Hide the clues we found</button>}
          <button className="btn ghost" onClick={onHome}>Back to start</button>
        </div>
      </main>
    );
  if (kind === 'offline')
    return (
      <main className="state" aria-labelledby="st-h">
        <span className="icon off"><I.Offline /></span>
        <h1 className="h2" id="st-h">You’re offline</h1>
        <p className="lede">Reading works on this device, but the stranger test needs a connection.</p>
        <FoundOnDevice clues={found} title="Found on this device, without the internet" />
        <div className="actions">
          <button className="btn primary" onClick={onRetry}>Try again</button>
          {hasClues && <button className="btn ghost" onClick={onHideFound}>Hide the clues we found</button>}
        </div>
      </main>
    );
  if (kind === 'verify')
    return (
      <main className="state" aria-labelledby="st-h">
        <span className="icon off"><I.Cloud /></span>
        <h1 className="h2" id="st-h">The stranger test couldn’t start</h1>
        <p className="lede">
          Google’s security check didn’t accept this browser for the cloud step, so no text was sent. Reading still works on this device. Reload the page and try once more.
        </p>
        <div className="actions">
          <button className="btn primary" onClick={() => window.location.reload()}>Reload and try again</button>
          {hasClues && <button className="btn ghost" onClick={onHideFound}>Hide the clues we found</button>}
        </div>
        {msg && <p className="caption">Details: {msg}</p>}
      </main>
    );
  return (
    <main className="state" aria-labelledby="st-h">
      <span className="icon stop"><I.Stop /></span>
      <h1 className="h2" id="st-h">That didn’t work</h1>
      <p className="lede">{msg ?? 'Something went wrong.'} Nothing was uploaded.</p>
      <div className="actions"><button className="btn primary" onClick={onRetry}>Try again</button><button className="btn ghost" onClick={onHome}>Back to start</button></div>
    </main>
  );
}
