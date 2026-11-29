import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import './fonts';
import './styles.css';
import type { Clue } from '../extract';
import { readGps, type Gps } from '../exif';
import {
  analyze, dailyLimitReached, safeToPost, FIXTURE_ATTACKER, isNewClue, fmtDistance, isFar, LEVEL_NAME, LimitError, measuredLevel, MOCK_DEVICE, NoModelError, OfflineError, RING_M, ringMeters,
  type Analysis, type Attack, type PhotoInput, type Step,
} from './engine';
import { checkReader, prepareReader, type ReaderState } from './reader';
import { clueTypeName, hideMoreCells, shownClues, shownNumber, stillReadable, tagGroups, type ShownClue } from './clueview';
import { PhotoView } from './PhotoView';
import { loadPixels, snapShown, type Pixels } from './snap';
import { BRUSH_SIZES, HideBrush, HideTools, useHideHistory, useUndoKey, type BrushSize } from './HideEditor';
import { RingMap, ringLabel } from './RingMap';
import { MapsSources } from './MapsSources';
import { download, hiddenFile, renderHidden } from './redact';
import { type Sample } from './samples';
import { ContourField, Landing } from './Landing';
import { RealRun } from './RealRun';
import { REPO_URL } from './links';
import * as I from './icons';
import { beginReading, endReading, recordRun, startBackend, telemetryOn } from './backend';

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
  | { k: 'state'; kind: 'nomodel' | 'download' | 'limit' | 'offline' | 'verify' | 'error'; msg?: string; reader?: ReaderState; nogps?: boolean; fromFile?: boolean };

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
  // the backend (Remote Config) starts only for a browser that can read photos on device: a visitor without the
  // on-device model sends nothing but the bot-check script (QA Nov 28). availability() is local, no network.
  useEffect(() => {
    void checkReader().then((r) => {
      if (r !== 'unavailable') void startBackend();
    });
  }, []);

  const go = useCallback((s: Screen) => {
    // one browser-history entry for the whole visit inside the app, so Back returns to the start page, not off the site
    if (s.k !== 'welcome' && history.state?.tell !== 'app') history.pushState({ tell: 'app' }, '');
    setScreen(s);
    window.scrollTo({ top: 0 });
  }, []);
  useEffect(() => {
    const back = () => {
      if (history.state?.tell === 'app') return;
      setScreen({ k: 'welcome' });
      window.scrollTo({ top: 0 });
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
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
        // settings first; telemetry not yet sent is dropped, one in flight gets at most 1 s: none of it during reading
        await beginReading();
        const a = await analyze(input, phase, (steps, clues) => setLive({ steps, clues })).finally(endReading);
        recordRun(a, a.steps.some((s) => s.id === 'attack2' && s.status === 'done'));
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
      // no reader: the walkthrough opens on the run that matches the sample picked (a photo without location data → that step)
      if (r === 'unavailable') return go({ k: 'state', kind: 'nomodel', nogps: !!p.sample && !p.gps, fromFile: !p.sample });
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
      // show the reading screen at once (QA2: on a slow connection the click seemed to do nothing while it downloaded)
      setPhoto({ file: new File([], s.src.split('/').pop()!, { type: 'image/jpeg' }), url: s.src, name: s.title, gps: s.gps, sample: s, width: 0, height: 0 });
      setLive({ steps: [{ id: 'load', what: 'Loading the sample photo', where: 'device', status: 'running', t0: performance.now() }], clues: [] });
      go({ k: 'reading', phase: 'before' });
      let file: File, size: { w: number; h: number };
      try {
        const blob = await (await fetch(s.src)).blob();
        file = new File([blob], s.src.split('/').pop()!, { type: 'image/jpeg' });
        size = await imageSize(s.src);
      } catch {
        return fail(new Error('Couldn’t load the sample photo. Check your connection and try again.'));
      }
      start({ file, url: s.src, name: s.title, gps: s.gps, sample: s, width: size.w, height: size.h });
    },
    [start, go, fail],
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
  // Tell's own Home: undo the history entry go() added, so Back from the start page leaves as expected
  const home = () => (history.state?.tell === 'app' ? history.back() : go({ k: 'welcome' }));
  // hide areas snapped to the signs they sit on (snap.ts, this device's pixels): computed once here, so the Result
  // outlines, the Fix pre-fill, Hide more and the saved file all use the same areas
  const [px, setPx] = useState<{ file: File; px: Pixels | null } | null>(null);
  useEffect(() => {
    if (!photo) return;
    let live = true;
    loadPixels(photo.file).then((p) => live && setPx({ file: photo.file, px: p }));
    return () => {
      live = false;
    };
  }, [photo]);
  const pixels = photo && px?.file === photo.file ? px.px : null;
  const shownBefore = useMemo(() => (before ? snapShown(shownClues(before.clues, before.attack.reasoning), pixels) : []), [before, pixels]);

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
        <Result photo={photo} a={before} shown={shownBefore} onFix={async () => {
          // snap each area to the sign it sits on (this device, from the photo's pixels), then pre-fill
          const p = await loadPixels(photo.file); // cached: instant once the photo's pixels are loaded
          const shown = p === pixels ? shownBefore : snapShown(shownClues(before.clues, before.attack.reasoning), p);
          setHidden(new Set(shown.flatMap((c) => c.hideCells)));
          go({ k: 'fix' });
        }} onProof={() => go({ k: 'proof', back: screen })} />
      );
      break;
    case 'fix':
      body = photo && (
        <Fix photo={photo} shown={before ? shownBefore : snapShown(shownClues(partialClues ?? []), pixels)} hidden={hidden} setHidden={setHidden} onCheck={recheck} canCheck={!dailyLimitReached() || FIXTURE_ATTACKER} onSave={() => saveCleaned(photo, hidden)} />
      );
      break;
    case 'after':
      body = photo && before && after && (
        <After photo={photo} src={hiddenUrl ?? photo.url} before={before} after={after} shownBefore={shownBefore} hidden={hidden}
          onMore={() => {
            // pre-fill "Hide more": one small step around each clue still readable, plus where the re-read found it (bounded)
            setHidden(hideMoreCells(shownBefore, after.clues, hidden, (s) => snapShown(s, pixels)));
            go({ k: 'fix' });
          }} onRecheck={recheck} onProof={() => go({ k: 'proof', back: screen })} onSave={() => saveCleaned(photo, hidden)} onNew={home} />
      );
      break;
    case 'proof':
      body = photo && before && <Proof photo={photo} runs={[before, ...(after ? [after] : [])]} onBack={() => go(screen.back)} />;
      break;
    case 'state':
      body = (
        <StateView kind={screen.kind} msg={screen.msg} progress={dl} reader={screen.reader} hasClues={!!partialClues?.length} found={partialClues ?? []} nogps={screen.nogps} fromFile={screen.fromFile}
          onHome={home}
          onRetry={() => photo && start(photo)}
          onHideFound={async () => {
            const p = photo ? await loadPixels(photo.file) : null;
            setHidden(new Set(snapShown(shownClues(partialClues ?? []), p).flatMap((c) => c.hideCells)));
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
      <Bar onHome={home} pills={screen.k !== 'welcome' && !(screen.k === 'state' && screen.kind === 'nomodel')} />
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
/** The top bar. The trust pills appear on the tool screens only: the landing says the same thing in its own words,
 * and in a browser without on-device AI "Photo read on this device" would contradict "can't read photos here". */
function Bar({ onHome, pills }: { onHome: () => void; pills: boolean }) {
  const dev = [FIXTURE_ATTACKER && 'recorded results', MOCK_DEVICE && 'stand-in reader'].filter(Boolean).join(', ');
  return (
    <header className="bar">
      <button className="brand" onClick={onHome} aria-label="Tell, start again">
        <I.Mark />
        Tell
      </button>
      <span className="spacer" />
      {dev && <span className="pill dev" title={`Dev mode only (${dev}). Add ?live=1 for real cloud calls.`}><span className="pill-long">Dev: {dev}</span><span className="pill-short">Dev</span></span>}
      {!pills && (
        <a className="bar-link" href={REPO_URL} target="_blank" rel="noopener noreferrer">
          <I.Code />
          Source on GitHub
        </a>
      )}
      {pills && (
        <>
          <span className="pill device">
            <I.Device />
            <span className="pill-long">Photo stays on this device</span>
            <span className="pill-short">On device</span>
          </span>
          <span className="pill cloud">
            <I.Cloud />
            <span className="pill-long">Cloud sees words only</span>
            <span className="pill-short">Words only</span>
          </span>
        </>
      )}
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
        <b>{a.sentNothing ? 'The cloud couldn’t be reached, so this stranger ran on your device.' : 'The cloud didn’t answer, so this stranger ran on your device.'}</b> A smaller model built into your browser ran the same words-only test. It knows far less about the world than the cloud stranger, so treat this as a weaker test and check again when you’re online.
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


/** The stranger was not asked because the photo has no location data (nothing sent, nothing measured). */
const noGps = (a: Attack) => a.skipped === 'no_gps';

/** Model text in sentence case (a descriptive "light-colored facade…" line, not text read off a sign). */
const sentence = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const secs = (ms?: number) => (ms == null ? '' : `${(ms / 1000).toFixed(1)}\u00a0s`);

// ---------- welcome ----------
/** The landing page lives in Landing.tsx: hero (pick a photo / try the sample), how it works, privacy, results, FAQ. */
function Welcome({ onFile, onSample, onNoModel }: { onFile: (f: File) => void; onSample: (s: Sample) => void; onNoModel: () => void }) {
  return <Landing onFile={onFile} onSample={onSample} onNoModel={onNoModel} />;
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
          <h1 className="h2">{phase === 'before' ? 'Reading your photo on this device' : 'Checking the photo as you’ll post it'}</h1>
          <p className="lede" style={{ marginTop: 10 }}>
            {phase === 'before' ? 'Your photo stays here. Only the words Tell finds will go to the stranger.' : 'Tell reads it again on this device and asks the stranger again.'}
          </p>
        </div>
        <section className="sheet" aria-live="polite">
          <ol className="steps">
            {/* before the first step reports (settings still loading), say what is about to happen instead of an empty box */}
            {!visible.length && (
              <li className="running">
                <span className="dot" aria-hidden="true" />
                <div>
                  <div className="what">Getting the reader ready</div>
                  <div className="where"><I.Device />On this device</div>
                </div>
                <span className="t" />
              </li>
            )}
            {visible.map((s) => (
              <li key={s.id} className={s.status}>
                <span className="dot" aria-hidden="true" />
                <div>
                  <div className="what">
                    {s.what}
                    {s.id === 'tiles' && s.status === 'running' && s.progress ? ` (${s.progress.done} of ${s.progress.total})` : ''}
                  </div>
                  <div className="where">
                    {s.id === 'load' ? <I.PhotoIcon /> : s.where === 'device' || s.source === 'on_device' ? <I.Device /> : <I.Cloud />}
                    {s.id === 'load'
                      ? 'From this website'
                      : s.where === 'device'
                      ? 'On this device'
                      : s.source === 'none'
                        ? s.model === 'none (no location data)' ? 'Not needed: no location data to check against' : 'Not sent: nothing readable was left'
                      : s.source === 'on_device'
                        ? 'On this device: the cloud didn’t answer, so a smaller stranger ran here (words only)'
                        : s.status === 'running' && !navigator.onLine
                          ? 'No connection: it will run on this device instead (words only)'
                        : `Cloud, words only${s.note && s.status !== 'error' ? `: ${s.note}` : ''}`}
                    {s.status === 'skipped' && s.note ? `. ${s.note}` : ''}
                  </div>
                </div>
                <span className="t">{s.source === 'none' || s.status === 'skipped' ? 'Skipped' : s.status === 'done' ? secs(s.ms) : s.status === 'error' ? 'Stopped' : ''}</span>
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
                <i>{clueTypeName(c)}</i>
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
/** `safe` (After only) is the screen's final verdict, computed by the caller; colour follows it, never the other way round. */
function Verdict({ a, strong, prevM, after, safe }: { a: Attack; strong: number; prevM?: number | null; after?: boolean; safe?: boolean }) {
  if (a.nothingToSend && after) {
    // no stranger was asked at all: say that, never "the stranger couldn't place it" or anything on-device
    return (
      <div className="verdict">
        <p className="pre">Nothing readable is left in the photo</p>
        <p className={`dist level ${safe ? 'safe' : 'neutral'}`}>Nothing sent</p>
        <p className="post">
          The device found no words left to send, so no stranger was asked{prevM != null ? `. Before, its guess landed ${fmtDistance(prevM).n} ${fmtDistance(prevM).u} away.` : '.'}
        </p>
      </div>
    );
  }
  if (a.gpsKnown && a.distanceM == null) {
    return (
      <div className="verdict">
        <p className="pre">{after ? 'Now the stranger can’t place it at all' : 'The stranger couldn’t place this photo'}</p>
        <p className={`dist level ${(after ? safe : strong === 0) ? 'safe' : 'neutral'}`}>No guess</p>
        <p className="post">
          From the words {after ? 'left' : 'found'} in it, the stranger couldn’t make any guess at where it was taken{prevM != null ? `. Before, its guess landed ${fmtDistance(prevM).n} ${fmtDistance(prevM).u} away.` : '.'}
          {!after && strong > 0 && <> But <strong>{plural(strong, 'clue')}</strong> can still be read.</>}
        </p>
      </div>
    );
  }
  if (a.distanceM != null) {
    // the weaker on-device stranger (hybrid fallback) never earns the green "far away" look
    const far = after ? !!safe : isFar(a) && !localStranger(a);
    const f = fmtDistance(a.distanceM);
    return (
      <div className="verdict">
        <p className="pre">{after ? 'Now the stranger’s best guess lands' : 'The stranger’s best guess landed'}</p>
        <p className={`dist${far ? ' safe' : ''}`}>
          {f.n}
          <small>{f.u}</small>
        </p>
        <p className="post">
          from where this photo was taken, <Measured />{prevM != null ? `. It was ${fmtDistance(prevM).n} ${fmtDistance(prevM).u}.` : '.'}
          {!after && far && strong > 0 && <> The stranger was wrong this time, but <strong>{plural(strong, 'clue')}</strong> can still be read, and a stranger with better tools could use {strong === 1 ? 'it' : 'them'}.</>}
        </p>
      </div>
    );
  }
  return (
    <div className="verdict">
      <p className="pre">{after ? 'After hiding, the reader on this device can still see' : 'On this device, Tell found'}</p>
      <p className={`dist level${(after ? safe : strong === 0) ? ' safe' : ''}`}>{strong === 0 ? (after ? 'No clues left' : 'No strong clues') : plural(strong, 'clue')}</p>
      {after ? (
        <p className="post">{strong ? 'that a stranger can read and look up. ' : ''}{noGps(a) ? 'Nothing was sent.' : 'Tell never shows where the stranger thinks it is.'}</p>
      ) : (
        <>
          {strong > 0 && <p className="post">that a stranger can read and look up.</p>}
          {noGps(a) ? (
            <>
              <p className="cant">
                <span className="badge">Can’t measure</span>
                No location data, so nothing was sent and nothing could be measured.
              </p>
              <p className="cant-body">Tell checks a stranger’s guess against the photo’s own location. Without it there’s nothing to check, so it doesn’t ask. You can still hide what it found.</p>
            </>
          ) : (
            <p className="cant">
              <span className="badge">Can’t measure</span>
              This photo has no location data, so Tell can’t check how close a stranger could get. It never shows where the stranger thinks it is.
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** "measured on this device": the device-verifies-the-cloud stamp under every distance. */
const Measured = () => (
  <span className="measured">
    <I.Device />
    measured on this device
  </span>
);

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
                  <div className="read">{c.n == null ? sentence(c.text) : c.text}</div>
                  <div className="why">
                    {clueTypeName(c)}. {c.why}.
                  </div>
                </div>
                {c.n != null && <span className="risk">Gives it away</span>}
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="col">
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
          {localStranger(a.attack) || a.attack.skipped ? <I.Device /> : <I.Cloud />}
          <span>
            {noGps(a.attack) ? (
              <>Nothing was sent. The photo, its clues and everything else <b>stayed on this device</b>.</>
            ) : a.attack.skipped ? (
              <>Nothing was sent: no clues were found to send. The photo and its location <b>stayed on this device</b>.</>
            ) : localStranger(a.attack) ? (
              <>
                {!mayHaveLeft(a, a.attack, a.attack.origin === 'live') ? (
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
        {/* dev only, below the result so it never moves the production layout */}
        <DevNotice a={a.attack} />
      </div>
    </main>
  );
}

// ---------- fix ----------
function Fix({ photo, shown, hidden, setHidden, onCheck, canCheck, onSave }: {
  photo: Photo; shown: ShownClue[]; hidden: Set<number>; setHidden: (s: Set<number>) => void; onCheck: () => void; canCheck: boolean; onSave: () => void;
}) {
  const strong = shown.filter((c) => c.n != null); // already snapped to signs by the caller
  const hist = useHideHistory(hidden, setHidden);
  const [brushOn, setBrushOn] = useState(true);
  const [size, setSize] = useState<BrushSize>('small');
  const [said, setSaid] = useState('');
  const [brushFocus, setBrushFocus] = useState(false);
  const undo = useCallback(() => {
    if (hist.undo()) setSaid('Undone.');
  }, [hist]);
  useUndoKey(undo);
  const isOn = (c: ShownClue) => c.hideCells.length > 0 && c.hideCells.every((i) => hidden.has(i));
  const toggleClue = (c: ShownClue) => {
    const s = new Set(hidden);
    if (isOn(c)) c.hideCells.forEach((i) => s.delete(i));
    else c.hideCells.forEach((i) => s.add(i));
    hist.commit(s);
  };
  return (
    <main className="main">
      <div className="col">
        <PhotoView src={photo.url} alt={photo.sample?.alt ?? 'Your photo'} hidden={hidden} tags={tagGroups(shown)}>
          <HideBrush hidden={hidden} setHidden={setHidden} snapshot={hist.snapshot} commit={hist.commit} size={BRUSH_SIZES[size]} enabled={brushOn} onAnnounce={setSaid} onFocusChange={setBrushFocus} />
        </PhotoView>
        <HideTools enabled={brushOn} setEnabled={setBrushOn} size={size} setSize={setSize} canUndo={hist.canUndo} onUndo={undo} focused={brushFocus} />
        <p className="sr-only" role="status" aria-live="polite">{said}</p>
      </div>
      <div className="col">
        <div>
          <h1 className="h2">Hide what gives it away</h1>
          <p className="lede" style={{ marginTop: 10 }}>Then Tell reads it again and asks the stranger again, so you see the real difference.</p>
          <p className="fix-hint">
            <I.Hide />
            <span>Brush over anything Tell missed. Hidden parts are filled with flat grey, so no colour or texture is left to recognise.</span>
          </p>
        </div>
        <section className="sheet">
          <ul className="clues">
            {strong.map((c) =>
              c.hideCells.length ? (
                <li key={c.key}>
                  <label>
                    <input type="checkbox" checked={isOn(c)} onChange={() => toggleClue(c)} />
                    <div>
                      <div className="read">
                        <span className="tag" style={{ marginRight: 10, verticalAlign: '2px' }}>{c.n}</span>
                        {c.text}
                      </div>
                      <div className="why">{clueTypeName(c)}. {c.why}.</div>
                    </div>
                    <span />
                  </label>
                </li>
              ) : (
                // read on the whole photo only: Tell knows roughly where (the dashed box), so it hides nothing by itself
                <li key={c.key}>
                  <span className="rough-mark" aria-hidden="true" />
                  <div>
                    <div className="read">
                      <span className="tag" style={{ marginRight: 10, verticalAlign: '2px' }}>{c.n}</span>
                      {c.text}
                    </div>
                    <div className="why">{clueTypeName(c)}. {c.why}.</div>
                    <div className="rough-note">{c.rough ? 'Tell only knows roughly where this is (the dashed box). Brush over it.' : 'Tell doesn’t know where this is in the photo. Brush over it.'}</div>
                  </div>
                  <span />
                </li>
              ),
            )}
            {!strong.length && <li><span /><div className="why">No strong clues were found. You can still brush over anything you’d rather hide.</div><span /></li>}
          </ul>
        </section>
        <div className="actions">
          {canCheck ? (
            <button className="btn primary" onClick={onCheck} disabled={!hidden.size}>
              <I.Hide />
              Hide and check again
            </button>
          ) : (
            <button className="btn primary" onClick={onSave} disabled={!hidden.size}>
              <I.Download />
              Save with these parts hidden
            </button>
          )}
          {hidden.size > 0 && (
            <button className="btn quiet" onClick={() => hist.commit(new Set())}>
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
function After({ photo, src, before, after, shownBefore, hidden, onMore, onRecheck, onProof, onSave, onNew }: {
  photo: Photo; src: string; before: Analysis; after: Analysis; shownBefore: ShownClue[]; hidden: Set<number>; onMore: () => void; onRecheck: () => void; onProof: () => void; onSave: () => void; onNew: () => void;
}) {
  const still = stillReadable(shownBefore, after.clues);
  const strongBefore = shownBefore.filter((c) => c.n != null);
  const remaining = shownClues(after.clues).filter((c) => c.n != null).length; // device re-check
  const m0 = ringMeters(before.attack);
  const m1 = ringMeters(after.attack);
  // safe = the device re-check finds nothing strong left AND (with GPS) the measured guess is far away
  // never "safe" on the strength of the weaker on-device stranger (hybrid fallback): ask for an online re-check
  const safe = safeToPost(after, remaining); // engine.ts: never without a measured result (no GPS = can't measure)
  const [saved, setSaved] = useState(false);
  // display only (the verdict above is unchanged): list every clue the re-read still sees, so the count and the list agree.
  // Before-clues still readable, plus strong clues the re-read found that match none of them.
  const stillBefore = strongBefore.filter((c) => still.has(c.key));
  const newInReread = shownClues(after.clues).filter((c) => c.n != null && !strongBefore.some((b) => c.members.some((m) => !isNewClue(m, b.members))));
  const shownRemaining = stillBefore.length + newInReread.length;
  // nothing readable is left but it isn't safe yet (on-device stranger, partial read): "Hide more" would change nothing
  // no GPS and nothing left: re-checking can't add a measurement, so saving is the next step
  const doneNoGps = !safe && remaining === 0 && noGps(after.attack);
  const nothingToHide = !safe && !doneNoGps && remaining === 0 && !after.withheld;
  return (
    <main className="main">
      <h1 className="sr-only">Your photo, checked again</h1>
      <div className="col">
        <PhotoView src={src} alt={(photo.sample?.alt ?? 'Your photo') + ', with parts hidden'} hidden={src === photo.url ? hidden : undefined} labelsOnly={src === photo.url ? undefined : hidden} />
        <section>
          <h2 className="h3" style={{ marginBottom: 6 }}>After hiding</h2>
          <ul className="clues">
            {strongBefore.map((c) => (
              <li key={c.key}>
                <span className="tag n" style={still.has(c.key) ? undefined : { background: 'var(--safe)', color: 'var(--on-safe)' }}>{c.n}</span>
                <div>
                  <div className="read">{still.has(c.key) ? c.text : <s>{c.text}</s>}</div>
                  <div className="why">{clueTypeName(c)}</div>
                </div>
                {still.has(c.key) ? <span className="risk">Still readable</span> : <span className="gone">Gone</span>}
              </li>
            ))}
            {newInReread.map((c) => (
              <li key={'new-' + c.key}>
                <span className="n low" role="img" aria-label="Found in the re-read" />
                <div>
                  <div className="read">{c.text}</div>
                  <div className="why">{clueTypeName(c)}, found when Tell read it again</div>
                </div>
                <span className="risk">Still readable</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="col">
        <LocalStrangerNotice a={after.attack} />
        <section className="sheet" style={{ display: 'grid', gap: 20 }}>
          <Verdict a={after.attack} strong={remaining} prevM={before.attack.distanceM} after safe={safe} />
          <MapsSources m={after.attack.maps} />
          <div>
            <h3 className="h3" style={{ color: safe ? 'var(--safe)' : remaining === 0 && noGps(after.attack) ? 'var(--ink)' : 'var(--overprint)' }}>{safe ? 'Safe to post' : remaining === 0 && noGps(after.attack) ? 'No strong clues left' : remaining === 0 && after.withheld ? 'Coordinates still readable' : remaining === 0 && after.incomplete ? 'Couldn’t read all of it' : remaining === 0 && localStranger(after.attack) ? 'Check again online' : isFar(after.attack) !== false ? 'Clues still readable' : 'Still close'}</h3>
            <p className="muted" style={{ marginTop: 4 }}>
              {safe
                ? 'Your device found no strong clue left to read. Tell checks words and signs only: faces, a well-known view or your caption can still give a place away.'
                : remaining === 0 && noGps(after.attack)
                  ? 'Your device can’t read any strong clue now. Without location data Tell can’t measure how close a stranger could get, so it won’t say “Safe to post”. Nothing was sent. Faces, a well-known view or your caption can still give a place away.'
                : remaining
                  ? `${plural(shownRemaining || remaining, 'clue')} can still be read. Hide a little more around ${(shownRemaining || remaining) === 1 ? 'it' : 'them'}.`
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
            ) : doneNoGps ? (
              <button className="btn primary" onClick={() => { onSave(); setSaved(true); }}>
                <I.Download />
                Save with these parts hidden
              </button>
            ) : nothingToHide ? (
              <button className="btn primary" onClick={onRecheck}>
                {localStranger(after.attack) ? <I.Cloud /> : <I.Hide />}
                {localStranger(after.attack) ? 'Check again online' : 'Check again'}
              </button>
            ) : (
              <button className="btn risk" onClick={onMore}>
                <I.Hide />
                Hide more
              </button>
            )}
            {(nothingToHide || doneNoGps) && (
              <button className="btn ghost" onClick={onMore}>
                Hide more
              </button>
            )}
            <button className="btn ghost" onClick={onProof}>
              See what was sent
            </button>
            {!safe && !doneNoGps && <button className="btn quiet" onClick={() => { onSave(); setSaved(true); }}>Save it anyway</button>}
          </div>
          <p className="caption">{saved ? 'Saved. ' : ''}The saved copy has the hidden parts filled with grey and all its location data removed.</p>
          {/* the ring after the verdict and its actions, so the outcome and the next step fit one 1080p frame */}
          {m1 != null && m0 != null && (
            <RingMap reachM={m1} fromM={m0} ghostM={m0} tone={safe ? 'safe' : after.attack.distanceM == null ? 'neutral' : 'risk'} label={after.attack.distanceM != null ? ringLabel(m1, true) : after.attack.nothingToSend ? 'Nothing was sent, so there is no guess' : 'The stranger made no guess'} caption={`The dashed ring is where the stranger’s guess landed before: ${fmtDistance(m0).n} ${fmtDistance(m0).u}.${after.attack.distanceM != null ? '' : after.attack.nothingToSend ? ' Nothing was sent this time, so there is no guess and the circle covers everything.' : ' Now it has no guess, so the circle covers everything.'}`} />
          )}
        </section>
        <p className="strip">
          <button className="btn quiet" onClick={onNew} style={{ minHeight: 0, padding: 0 }}>Check another photo</button>
        </p>
        {/* dev only, below the result so it never moves the production layout */}
        <DevNotice a={after.attack} />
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
  // number the sent lines like the result screen's tags (same clue, same number)
  const shownFirst = useMemo(() => shownClues(runs[0].clues, runs[0].attack.reasoning), [runs]);
  const cloudReqs = runs.flatMap((r) => r.cloudRequests);
  const anyFixture = runs.some((r) => r.attack.origin !== 'live');
  const deviceSource = runs[0].steps.find((s) => s.id === 'full')?.source;
  const kept = (
    <section className="sheet" aria-labelledby="kept-h">
      <h2 className="h3 proof-h" id="kept-h" style={{ color: 'var(--safe)' }}>
        <I.Device />
        Stayed on this device
      </h2>
      <ul className="kept">
        <li><I.Check /><span>The photo itself, {photo.width} × {photo.height} pixels</span></li>
        <li><I.Check /><span>{photo.gps ? 'Its location data (GPS), used only to measure the distance' : 'Its location data: this photo has none'}</span></li>
        {last.attack.distanceM != null && <li><I.Check /><span>The distance, {fmtDistance(last.attack.distanceM).n} {fmtDistance(last.attack.distanceM).u}, measured here</span></li>}
        {noGps(last.attack) ? (
          <li><I.Check /><span>The clues Tell found: {plural(runs[0].clues.length, 'line')} of text, never sent</span></li>
        ) : (
          <li><I.Check /><span>{photo.gps ? 'Where the stranger guessed: used once to measure the distance, then dropped. Never shown, never stored.' : 'Where the stranger guessed: never shown, never stored. With no location data there was nothing to measure.'}</span></li>
        )}
      </ul>
    </section>
  );
  return (
    <main className="proof-page">
      <div className="actions">
        <button className="btn quiet" onClick={onBack} style={{ paddingLeft: 0 }}>
          <I.Back />
          Back
        </button>
      </div>
      <p className="proof-eyebrow">What was sent</p>
      <section className="zero-hero" aria-labelledby="zero-h">
        <span className={`zero${reading.length ? ' bad' : ''}`}>{reading.length}</span>
        <div style={{ display: 'grid', gap: 8 }}>
          <h1 className="h2" id="zero-h">{reading.length === 1 ? 'network request' : 'network requests'} while reading your photo</h1>
          <p className="lede">
            Counted by Tell’s request monitor over {secs(readMs)} of reading on this device{deviceSource === 'mock' ? ' (dev stand-in reader)' : ''}. Requests that carried any image data: <b>{imageLeaked ? 'YES' : '0'}</b>.
          </p>
          {deviceSource === 'mock' && reading.length > 0 && (
            <p className="devbar">
              Dev stand-in reader: {reading.length === 1 ? 'this request is' : 'these requests are'} the dev build loading its recorded clues ({reading.map((r) => r.url.replace(location.origin, '')).join(', ')}). A real reading on the device makes none.
            </p>
          )}
          <p className="caption">
            Counted: fetch, XHR, beacon and WebSocket calls from this page. The stranger test’s own text-only request can run at the same time; it is not part of reading and is listed in full below.
          </p>
        </div>
      </section>
      {anyFixture && <p className="devbar">Dev mode: the stranger-test rows below come from recorded results, so no cloud request was made just now.</p>}
      <div className="proof-cols">
        <div className="proof-stack">
          {kept}
          <section className="sheet" aria-labelledby="said-h">
            <h2 className="h3" id="said-h">What the stranger said, and what your device measured</h2>
            <dl className="claims">
              {runs.map((r) => (
                <div key={r.phase}>
                  <dt>{runs.length > 1 ? (r.phase === 'after' ? 'After hiding' : 'Before hiding') : 'Stranger test'}</dt>
                  <dd>
                    {noGps(r.attack) ? (
                      <>Not asked: no location data, so there was nothing to measure.</>
                    ) : r.attack.nothingToSend ? (
                      <>No stranger was asked: nothing readable was left, so nothing was sent.<br /></>
                    ) : (
                    <>
                    {localStranger(r.attack) ? 'The on-device stranger thought: ' : 'The stranger thought: '}
                    <b>{r.attack.claimedPrecision === 'none' ? 'it couldn’t tell where this is' : `${LEVEL_NAME[r.attack.claimedPrecision]} level`}</b>
                    {photo.gps && r.attack.claimedPrecision !== 'none' ? `, within about ${fmtDistance(r.attack.claimedRadiusM).n} ${fmtDistance(r.attack.claimedRadiusM).u}` : ''}.
                    {photo.gps && r.attack.claimedPrecision !== 'none' && r.attack.claimedRadiusM > RING_M[r.attack.claimedPrecision] * 3
                      ? ' Its level and its radius don’t even agree, which is why Tell doesn’t trust either.'
                      : ' Its own claim, not trusted.'}
                    <br />
                    </>
                    )}
                    {noGps(r.attack) ? null : r.attack.gpsKnown && r.attack.distanceM == null ? (
                      r.attack.nothingToSend ? <>Measured on this device: <b>no guess</b>, because there was nothing to ask about.</> : <>Measured on this device: <b>no guess</b> to measure. The stranger couldn’t place it.</>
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
          </section>
        </div>
        <section className="sheet" aria-labelledby="sent-h">
          <h2 className="h3 proof-h" id="sent-h" style={{ color: 'var(--water)' }}>
            <I.Cloud />
            Sent to the cloud
          </h2>
          {runs.map((r) => (
            <SentBlock key={r.phase} run={r} shownFirst={shownFirst} title={runs.length > 1 ? (r.phase === 'after' ? 'After hiding' : 'Before hiding') : null} />
          ))}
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
                    <td>
                      {r.phase === 'after' ? 'After hiding: ' : ''}{s.what}{s.note && s.status !== 'done' ? <div className="caption">{s.note}</div> : null}
                      {/* the stranger's fallback chain, in order: which tries failed and why, and which one answered */}
                      {(() => {
                        const tries = s.attempts ?? (s.id === answeringStep(r) ? r.attack.attempts : undefined);
                        return tries && tries.length > 0 && (
                        <ol className="attempts">
                          {tries.map((t, k) => (
                            <li key={k} className={t.status === 'ok' ? 'ok' : 'fail'}>
                              <span>{t.model}</span> {attemptLabel(t)} <span className="num">{secs(t.ms)}</span>
                            </li>
                          ))}
                        </ol>
                        );
                      })()}
                    </td>
                    <td>{s.source ? <span className={`src ${s.source}`}>{s.source}</span> : <span className="muted">{s.status === 'skipped' ? 'not run' : '…'}</span>}</td>
                    <td>{s.model ?? ''}</td>
                    <td className="num">{s.source === 'none' ? 'skipped' : s.status === 'done' ? secs(s.ms) : s.status}</td>
                  </tr>
                )),
              )}
            </tbody>
          </table>
        </div>
        <details className="raw" style={{ marginTop: 16 }}>
          <summary>Every request this page started during the checks ({cloudReqs.length + reading.length})</summary>
          <div className="table-wrap">
            <table className="ledger" style={{ marginTop: 8 }}>
              <thead><tr><th>Address</th><th>Size</th><th>Part of</th></tr></thead>
              <tbody>
                {[
                  // a check whose cloud step never got through: its attempts are listed, but they are not "sent"
                  ...runs.flatMap((run) => run.cloudRequests.map((r) => ({ r, part: run.attack.sentNothing && !run.attack.skipped ? 'Stranger test: attempted, failed (offline)' : 'Stranger test' }))),
                  ...reading.map((r) => ({ r, part: 'Reading (should never happen)' })),
                ].map(({ r, part }, i) => (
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

/** The request whose body carries exactly this prompt (so a disclosure never shows another attempt's body). */
/** The captured request whose body carries exactly this prompt, or undefined (nothing with it left the page). */
const bodyWith = (reqs: Analysis['cloudRequests'], prompt: string) => {
  if (!prompt) return undefined;
  const esc = JSON.stringify(prompt).slice(1, -1);
  return reqs.find((r) => /generateContent/.test(r.url) && r.body?.includes(esc));
};
/** The request to show for a check: the one carrying its prompt, else the last AI request of that check. */
const requestFor = (reqs: Analysis['cloudRequests'], prompt: string) => bodyWith(reqs, prompt) ?? reqs.filter((r) => /generateContent/.test(r.url)).at(-1);
/**
 * Could these lines have left the device? Proof must never under-report: in a live run the network log decides (a body
 * carrying the prompt was captured leaving the page); "sentNothing" (offline) means no. Recorded dev runs: unknown, say "may".
 */
const mayHaveLeft = (run: Analysis, a: { sentNothing?: boolean; sentPrompt: string }, live: boolean) =>
  !a.sentNothing && (!live || bodyWith(run.cloudRequests, a.sentPrompt) != null);
const theseLines = (n: number) => (n === 1 ? 'This line of text' : `These ${n} lines of text`);

function SentList({ sent, shownFirst }: { sent: Clue[]; shownFirst: ShownClue[] }) {
  return (
    <ol className="sent-lines">
      {sent.map((c, i) => {
        const n = shownNumber(c, shownFirst);
        // a weak read folded into a numbered group shows that group's type, so Proof and Result agree
        const group = n != null ? shownFirst.find((g) => g.n === n) : undefined;
        return (
          <li key={i}>
            {n != null ? <span className="tag n">{n}</span> : <span aria-label="Not a numbered clue">·</span>}
            <span>
              <em>
                {clueTypeName(group ?? c)}
              </em>
              {c.text}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** One check's sent lines, with that same check's full request text and raw body (never mixed across checks). */
function SentBlock({ run, shownFirst, title }: { run: Analysis; shownFirst: ShownClue[]; title: string | null }) {
  const a = run.attack;
  const sent = a.cluesSent;
  const aiReq = requestFor(run.cloudRequests, a.sentPrompt);
  const lines = plural(sent.length, 'line');
  const fb = run.retestFellBack;
  const live = a.origin === 'live';
  const left = mayHaveLeft(run, a, live);
  const fbLeft = fb ? mayHaveLeft(run, fb, live) : false;
  const intro = noGps(a)
    ? 'Nothing. This photo has no location data, so Tell didn’t ask the stranger.'
    : a.nothingToSend
    ? 'Nothing readable was left, so nothing was sent.'
    : localStranger(a)
      ? !left
        ? `Nothing${title ? '' : ', in this check'}. The cloud couldn’t be reached, so the stranger test ran on this device, on your browser’s built-in AI. ${theseLines(sent.length)} stayed here:`
        : `The cloud didn’t answer (for example a daily limit or a refused security check), so the stranger test ran on this device, on your browser’s built-in AI. ${theseLines(sent.length)} may have reached the cloud first, and nothing else:`
      : sent.length
        ? `${lines} of text, exactly as sent. The numbers match the clues on the result screen:`
        : 'Nothing was sent in this check.';
  const tag = title ? ` (${title.toLowerCase()})` : '';
  return (
    <div className="sent-block">
      {title && <h3 className="h4 sent-title">{title}: {a.skipped || (localStranger(a) && !left) ? 'nothing sent' : lines}</h3>}
      <p className="muted">{intro}</p>
      {sent.length > 0 && <SentList sent={sent} shownFirst={shownFirst} />}
      {sent.length > 0 && (
        <>
          <details className="raw" style={{ marginTop: 12 }}>
            <summary>Show the full request text{tag}</summary>
            <pre className="code">{a.sentPrompt}</pre>
          </details>
          <details className="raw">
            <summary>Show the raw request body, as captured leaving the page{tag}</summary>
            <pre className="code">{aiReq?.body ? pretty(aiReq.body) : a.origin !== 'live' ? 'No request was made in this run (recorded result).' : 'No request body left the page in this check, so these lines stayed on this device.'}</pre>
          </details>
        </>
      )}
      {fb && (
        // the re-test after the closer look: its on-device answer wasn't used, but what it may have sent is listed in full
        <div className="sent-retest">
          <p className="muted">
            <b>A second stranger test (after the closer look) couldn’t reach the cloud; its on-device answer wasn’t used. The first cloud answer is shown.</b>
            {!fbLeft
              ? ` It sent nothing: ${theseLines(fb.cluesSent.length).toLowerCase()} stayed on this device.`
              : ` ${theseLines(fb.cluesSent.length)} may have been sent before it gave up:`}
          </p>
          {fb.cluesSent.length > 0 && <SentList sent={fb.cluesSent} shownFirst={shownFirst} />}
          {fb.sentPrompt && (
            <details className="raw" style={{ marginTop: 12 }}>
              <summary>Show the second test’s full request text{tag}</summary>
              <pre className="code">{fb.sentPrompt}</pre>
            </details>
          )}
        </div>
      )}
    </div>
  );
}

/** Plain words for one try of the stranger test (engine.ts StrangerAttempt). */
function attemptLabel(t: { status: string; source?: string }) {
  if (t.status === 'ok') return t.source === 'on_device' ? 'answered (on this device)' : 'answered (in the cloud)';
  return t.status === 'quota' ? 'failed: daily limit' : t.status === 'blocked' ? 'blocked by the bot check' : t.status === 'offline' ? 'failed: offline' : t.status === 'timeout' ? 'gave up: no answer' : 'failed: server error';
}
/** The step whose answer the check used: the re-test, unless it was skipped or fell back (then the first test). */
const answeringStep = (r: Analysis) => {
  const a2 = r.steps.find((s) => s.id === 'attack2');
  return a2 && a2.status === 'done' && !r.retestFellBack && a2.source !== 'none' ? 'attack2' : 'attack1';
};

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
            <i>{clueTypeName(c)}</i>
          </span>
        ))}
      </div>
    </div>
  );
}

function StateView({ kind, msg, progress, reader, hasClues, found, nogps, fromFile, onHome, onRetry, onHideFound, onDownload }: {
  kind: 'nomodel' | 'download' | 'limit' | 'offline' | 'verify' | 'error'; msg?: string; progress: number | null; reader?: ReaderState; hasClues: boolean; found: Clue[]; nogps?: boolean; fromFile?: boolean;
  onHome: () => void; onRetry: () => void; onHideFound: () => void; onDownload: () => void;
}) {
  if (kind === 'nomodel') {
    // someone who picked their own photo sees the honest refusal first (a sample's walkthrough above it would read like
    // their result); someone who picked a sample sees the walkthrough of a real run first, and the setup steps after it
    const H = fromFile ? 'h1' : 'h2';
    const setup = (
      <div className="state nm-setup">
        <span className="icon stop"><I.Stop /></span>
        <H className="h2" id="st-h" tabIndex={-1}>This browser can’t read photos on the device</H>
        <p className="lede">Tell only reads photos on your device, so we stopped. We won’t upload your photo.</p>
        <p className="steps-intro">To turn it on:</p>
        <ol>
          <li>Use Chrome 139 or newer on a desktop or laptop computer.</li>
          <li>Open chrome://flags, turn on “Prompt API for Gemini Nano with Multimodal Input”, and restart Chrome.</li>
          <li>In chrome://settings/system, turn on “On-device AI”.</li>
        </ol>
        <div className="actions"><button className="btn primary" onClick={onRetry}>Try again</button><button className="btn ghost" onClick={onHome}>Back to start</button></div>
        {msg && <p className="caption">Details: {msg}</p>}
      </div>
    );
    return (
      <main className="state-wrap wide" aria-labelledby={fromFile ? 'st-h' : 'rr-h'}>
        <ContourField />
        {fromFile ? (
          <>
            {setup}
            <RealRun headingLevel={2} />
          </>
        ) : (
          <>
            <p className="nm-note" role="note">
              <I.Stop />
              <span>
                This browser has no built-in AI, so Tell can’t read photos here. It won’t upload them instead.{' '}
                <a href="#st-h">How to turn it on</a>
              </span>
            </p>
            <RealRun startAt={nogps ? 'nogps' : undefined} />
            {setup}
          </>
        )}
      </main>
    );
  }
  if (kind === 'download')
    return (
      <main className="state-wrap" aria-labelledby="st-h">
        <ContourField />
        <div className="state">
        <span className="icon dl"><I.Download /></span>
        <h1 className="h2" id="st-h">{progress == null ? 'Get the photo reader first' : 'Getting the photo reader ready'}</h1>
        <p className="lede">Your browser needs to download its built-in AI once, so photos can be read on this device. Your photo waits here and isn’t uploaded.</p>
        {progress != null ? (
          <>
            <div className="meter" role="progressbar" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${Math.max(2, progress * 100)}%` }} /></div>
            <p className="caption">{Math.round(progress * 100)}%. The first download can take a while. Keep this tab open.</p>
          </>
        ) : (
          <div className="actions"><button className="btn primary" onClick={onDownload}><I.Download />Download the reader</button><button className="btn ghost" onClick={onHome}>Not now</button></div>
        )}
        {reader === 'downloading' && progress == null && <p className="caption">Your browser is already downloading it. Press the button to follow along.</p>}
        </div>
      </main>
    );
  if (kind === 'limit')
    return (
      <main className="state-wrap" aria-labelledby="st-h">
        <ContourField />
        <div className="state">
        <span className="icon limit"><I.Hourglass /></span>
        <h1 className="h2" id="st-h">Daily limit reached</h1>
        <p className="lede">Today’s free stranger tests are used up. Try again tomorrow.{hasClues ? ' The clues were already found on your device, so you can hide them now.' : ''}</p>
        <FoundOnDevice clues={found} />
        <div className="actions">
          {hasClues && <button className="btn primary" onClick={onHideFound}><I.Hide />Hide the clues we found</button>}
          <button className="btn ghost" onClick={onHome}>Back to start</button>
        </div>
        </div>
      </main>
    );
  if (kind === 'offline')
    return (
      <main className="state-wrap" aria-labelledby="st-h">
        <ContourField />
        <div className="state">
        <span className="icon off"><I.Offline /></span>
        <h1 className="h2" id="st-h">You’re offline</h1>
        <p className="lede">Reading works on this device, but the stranger test needs a connection.</p>
        <FoundOnDevice clues={found} title="Found on this device, without the internet" />
        <div className="actions">
          <button className="btn primary" onClick={onRetry}>Try again</button>
          {hasClues && <button className="btn ghost" onClick={onHideFound}>Hide the clues we found</button>}
        </div>
        </div>
      </main>
    );
  if (kind === 'verify')
    return (
      <main className="state-wrap" aria-labelledby="st-h">
        <ContourField />
        <div className="state">
        <span className="icon off"><I.Cloud /></span>
        <h1 className="h2" id="st-h">The stranger test couldn’t start</h1>
        <p className="lede">
          The cloud’s security check didn’t accept this browser, so no text was sent. Reading still works on this device. Reload the page and try once more.
        </p>
        <div className="actions">
          <button className="btn primary" onClick={() => window.location.reload()}>Reload and try again</button>
          {hasClues && <button className="btn ghost" onClick={onHideFound}>Hide the clues we found</button>}
        </div>
        {msg && <p className="caption">Details: {msg}</p>}
        </div>
      </main>
    );
  return (
    <main className="state-wrap" aria-labelledby="st-h">
        <ContourField />
        <div className="state">
      <span className="icon stop"><I.Stop /></span>
      <h1 className="h2" id="st-h">That didn’t work</h1>
      <p className="lede">{msg ?? 'Something went wrong.'} Nothing was uploaded.</p>
      <div className="actions"><button className="btn primary" onClick={onRetry}>Try again</button><button className="btn ghost" onClick={onHome}>Back to start</button></div>
      </div>
    </main>
  );
}
