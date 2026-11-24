import { useEffect, useMemo, useState } from 'react';
import { appCheckReady } from './firebase';
import { readGps, type Gps } from './exif';
import { extract, prepareOnDevice, mergeClues, type ExtractionRun, type Clue } from './extract';
import { runAttacker, redactForDisplay, type AttackResult } from './attack';
import { GROUNDING_MODES, THINKING_SETTINGS, getAttackerConfig, setAttackerOverride, type GroundingMode, type ThinkingSetting } from './config';
import { haversineMeters, parseLatLng } from './geo';
import { buildMarkdownTable, type ResultRow } from './results';
import './App.css';

type Verdict = 'ok' | 'bad';
type Mode = 'full' | 'tiles';
const clueKey = (c: Clue) => `${c.type}|${c.text}`;

export default function App() {
  const [modelState, setModelState] = useState('not prepared');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string>('');
  const [gps, setGps] = useState<Gps | null>(null);
  const [manualTruth, setManualTruth] = useState('');
  const [runs, setRuns] = useState<Partial<Record<Mode, ExtractionRun>>>({});
  const [verdicts, setVerdicts] = useState<Record<Mode, Record<string, Verdict>>>({ full: {}, tiles: {} });
  const [missed, setMissed] = useState('');
  const [attackFrom, setAttackFrom] = useState<'both' | Mode>('both');
  const [attack, setAttack] = useState<AttackResult | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [grounding, setGrounding] = useState<GroundingMode>(getAttackerConfig().grounding);
  const [thinking, setThinking] = useState<ThinkingSetting>(getAttackerConfig().thinking);
  const [results, setResults] = useState<ResultRow[]>(() => JSON.parse(localStorage.getItem('tell-results') ?? '[]'));

  useEffect(() => localStorage.setItem('tell-results', JSON.stringify(results)), [results]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  // Manual ground truth is a DEV-ONLY test aid. It must never ship: letting anyone type coordinates
  // and see the distance would turn the app into an oracle that leaks the attacker's guess.
  const manualGps = import.meta.env.DEV && !gps ? parseLatLng(manualTruth) : null;
  const truth = gps ?? manualGps;
  const truthSource: 'exif' | 'manual' | 'none' = gps ? 'exif' : manualGps ? 'manual' : 'none';
  const ownPhoto = truth !== null;
  const distanceM = useMemo(() => {
    const g = attack?.guess;
    if (!truth || !g || g.guessLat === null || g.guessLng === null) return null;
    return Math.round(haversineMeters(truth, { lat: g.guessLat, lng: g.guessLng }));
  }, [truth?.lat, truth?.lng, attack]); // eslint-disable-line react-hooks/exhaustive-deps

  async function guard(label: string, fn: () => Promise<void>) {
    setBusy(label);
    setError('');
    try {
      await fn();
    } catch (e) {
      const msg = (e as Error).message;
      setError(
        msg.includes('429')
          ? 'Free-tier limit reached (5 attacker calls per minute per model). Wait ~30 seconds and try again.'
          : msg,
      );
    } finally {
      setBusy('');
    }
  }

  const onPrepare = () =>
    guard('Preparing on-device model…', async () => {
      setModelState('checking…');
      await prepareOnDevice((p) => setModelState(`downloading ${Math.round(p * 100)}%`));
      setModelState('ready');
    });

  async function onPick(f: File | undefined) {
    if (!f) return;
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setRuns({});
    setVerdicts({ full: {}, tiles: {} });
    setMissed('');
    setManualTruth('');
    setAttack(null);
    setError('');
    setGps(await readGps(f));
  }

  const onExtract = (mode: Mode) =>
    guard(`Extracting (${mode}) on device…`, async () => {
      const run = await extract(file!, mode);
      setRuns((r) => ({ ...r, [mode]: run }));
    });

  const attackClues = (): Clue[] => {
    const lists = (attackFrom === 'both' ? (['full', 'tiles'] as Mode[]) : [attackFrom])
      .map((m) => runs[m]?.clues ?? []);
    return mergeClues(lists);
  };

  const onAttack = () =>
    guard('Attacker running in cloud (clue text only)…', async () => {
      setAttackerOverride({ grounding, thinking });
      setAttack(await runAttacker(attackClues()));
    });

  function score(mode: Mode) {
    const run = runs[mode];
    if (!run) return undefined;
    const v = verdicts[mode];
    return {
      found: run.clues.length,
      correct: run.clues.filter((c) => v[clueKey(c)] === 'ok').length,
      incorrect: run.clues.filter((c) => v[clueKey(c)] === 'bad').length,
      latencyMs: run.totalMs,
      perCallMs: run.calls.map((c) => c.latencyMs),
      outgoingRequests: run.outgoingRequests.length,
      localFetches: run.localFetches.length,
    };
  }

  function onSaveRow() {
    if (!file) return;
    const row: ResultRow = {
      photo: file.name,
      groundTruth: truthSource,
      full: score('full'),
      tiles: score('tiles'),
      missed: missed.trim(),
      attacker: attack
        ? {
            grounding: attack.grounding,
            model: attack.model,
            thinking: attack.thinking,
            precision: attack.guess?.precision ?? 'parse-error',
            radiusMeters: attack.guess?.radiusMeters ?? null,
            distanceM,
            latencyMs: attack.latencyMs,
            cluesSent: attackClues().length,
          }
        : undefined,
    };
    setResults((r) => [...r.filter((x) => x.photo !== row.photo), row]);
  }

  function download(name: string, text: string, type: string) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name;
    a.click();
  }

  return (
    <main>
      <h1>Tell — technical spike</h1>
      <p className="muted">
        Debug panel. Photo pixels stay on this device; only clue text goes to the cloud. App Check:{' '}
        {appCheckReady ? 'configured' : <b className="bad">site key missing</b>}
      </p>

      <section>
        <h2>1. On-device model</h2>
        <button onClick={onPrepare} disabled={!!busy}>Prepare on-device model</button> <span>{modelState}</span>
      </section>

      <section>
        <h2>2. Photo</h2>
        <input type="file" accept="image/*" onChange={(e) => onPick(e.target.files?.[0])} />
        {file && (
          <div className="row">
            <img src={preview} alt="" className="preview" />
            <div>
              <div><b>{file.name}</b> ({file.type || 'unknown'}, {Math.round(file.size / 1024)} KB)</div>
              <div>EXIF GPS: {gps ? 'present (kept on device; enables distance)' : 'none → precision ladder only'}</div>
              {!gps && import.meta.env.DEV && (
                <label className="block">
                  Manual ground truth (lat, lng) — test only:{' '}
                  <input
                    value={manualTruth}
                    onChange={(e) => setManualTruth(e.target.value)}
                    placeholder={'39.2715, -76.8299  or  39° 16′ 17.4″ N, 76° 49′ 47.6″ W'}
                    size={44}
                  />{' '}
                  {manualTruth.trim() &&
                    (manualGps ? (
                      <span className="good">✓ {manualGps.lat.toFixed(5)}, {manualGps.lng.toFixed(5)}</span>
                    ) : (
                      <span className="bad">can't read that — use "lat, lng"</span>
                    ))}
                </label>
              )}
            </div>
          </div>
        )}
      </section>

      {file && (
        <section>
          <h2>3. Extract clues on device (ONLY_ON_DEVICE)</h2>
          <button onClick={() => onExtract('full')} disabled={!!busy}>Extract (full image)</button>{' '}
          <button onClick={() => onExtract('tiles')} disabled={!!busy}>Extract (2×2 tiles)</button>
          <div className="grid2">
            {(['full', 'tiles'] as Mode[]).map((m) =>
              runs[m] ? (
                <RunView
                  key={m}
                  run={runs[m]!}
                  verdicts={verdicts[m]}
                  onVerdict={(k, v) => setVerdicts((s) => ({ ...s, [m]: { ...s[m], [k]: v } }))}
                />
              ) : null,
            )}
          </div>
          {(runs.full || runs.tiles) && (
            <label className="block">
              Clues a human can see that the model missed (comma-separated):{' '}
              <input value={missed} onChange={(e) => setMissed(e.target.value)} size={50} />
            </label>
          )}
        </section>
      )}

      {(runs.full || runs.tiles) && (
        <section>
          <h2>4. Attacker (cloud, clue text only)</h2>
          <label>
            Clues from:{' '}
            <select value={attackFrom} onChange={(e) => setAttackFrom(e.target.value as 'both' | Mode)}>
              <option value="both">full + tiles merged</option>
              <option value="full">full</option>
              <option value="tiles">tiles</option>
            </select>
          </label>{' '}
          <label>
            Grounding:{' '}
            <select value={grounding} onChange={(e) => setGrounding(e.target.value as GroundingMode)}>
              {GROUNDING_MODES.map((g) => <option key={g}>{g}</option>)}
            </select>
          </label>{' '}
          <label>
            Thinking:{' '}
            <select value={thinking} onChange={(e) => setThinking(e.target.value as ThinkingSetting)}>
              {THINKING_SETTINGS.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>{' '}
          <button onClick={onAttack} disabled={!!busy}>Run attacker</button>
          {attack && (
            <>
              <div className="kpis">
                <div>Precision: <b>{attack.guess?.precision ?? 'parse error'}</b></div>
                <div>Latency: {attack.latencyMs} ms</div>
                <div>Source: {attack.inferenceSource}</div>
                <div>
                  Distance error:{' '}
                  {ownPhoto ? (distanceM !== null ? <b>{distanceM.toLocaleString()} m</b> : 'no coordinate guess') : 'hidden (no EXIF GPS)'}
                  {truthSource === 'manual' && <span className="muted"> (vs manual ground truth)</span>}
                </div>
              </div>
              <details>
                <summary>Exactly what was sent to the cloud</summary>
                <pre>{attack.sentPrompt}</pre>
              </details>
              <details open>
                <summary>Attacker response (redacted for display)</summary>
                <pre>{JSON.stringify(redactForDisplay(attack, ownPhoto), null, 2)}</pre>
              </details>
              {ownPhoto && attack.groundingSources.length > 0 && (
                <div className="sources">
                  Sources:{' '}
                  {attack.groundingSources.map((s, i) => (
                    <a key={i} href={s.uri} target="_blank" rel="noreferrer">
                      {s.title ?? s.uri}
                      {s.kind === 'maps' && <span translate="no"> · Google Maps</span>}
                    </a>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {busy && <p className="busy">{busy}</p>}
      {error && <p className="bad">{error}</p>}

      <section>
        <h2>5. Results ({results.length})</h2>
        <button onClick={onSaveRow} disabled={!file}>Save this photo's result</button>{' '}
        <button onClick={() => download('tell-results.json', JSON.stringify(results, null, 2), 'application/json')} disabled={!results.length}>
          Export JSON
        </button>{' '}
        <button onClick={() => download('tell-results.md', buildMarkdownTable(results), 'text/markdown')} disabled={!results.length}>
          Export Markdown
        </button>{' '}
        <button onClick={() => confirm('Clear all saved results?') && setResults([])} disabled={!results.length}>Clear</button>
        <pre>{results.length ? buildMarkdownTable(results) : 'No results yet.'}</pre>
      </section>
    </main>
  );
}

function RunView(props: {
  run: ExtractionRun;
  verdicts: Record<string, Verdict>;
  onVerdict: (key: string, v: Verdict) => void;
}) {
  const { run, verdicts, onVerdict } = props;
  return (
    <div className="card">
      <h3>{run.mode}: {run.clues.length} clues · {run.totalMs} ms</h3>
      <div className={run.outgoingRequests.length ? 'bad' : 'good'}>
        Network requests that left the browser during extraction: <b>{run.outgoingRequests.length}</b>
        {run.outgoingRequests.length > 0 && (
          <pre>{run.outgoingRequests.map((r) => `${r.api}: ${r.url}`).join('\n')}</pre>
        )}
      </div>
      {run.localFetches.length > 0 && (
        <div className="muted">
          In-browser only, not network ({run.localFetches.length}):
          <ul className="small">
            {run.localFetches.map((r, i) => <li key={i}>{r.api}: {r.url}</li>)}
          </ul>
        </div>
      )}
      {run.calls.some((c) => c.parseError) && (
        <div className="bad">Model output could not be parsed as clue JSON. See "Per-call debug" below.</div>
      )}
      <table>
        <tbody>
          {run.clues.map((c) => {
            const k = clueKey(c);
            return (
              <tr key={k} className={verdicts[k]}>
                <td>{c.type}</td>
                <td><b>{c.text}</b></td>
                <td>{c.region}</td>
                <td>{c.confidence.toFixed(2)}</td>
                <td>
                  <button onClick={() => onVerdict(k, 'ok')}>✓</button>
                  <button onClick={() => onVerdict(k, 'bad')}>✗</button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <details>
        <summary>Per-call debug</summary>
        {run.calls.map((c) => (
          <div key={c.label}>
            <div>
              <b>{c.label}</b> · {c.imageSize} · inferenceSource=<code>{c.inferenceSource}</code> · {c.latencyMs} ms
              {c.parseError && <span className="bad"> · parse error: {c.parseError}</span>}
            </div>
            <pre>{c.raw}</pre>
          </div>
        ))}
      </details>
    </div>
  );
}
