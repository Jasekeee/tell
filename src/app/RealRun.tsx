/**
 * "See a real check": a walkthrough of screenshots from a real run, for browsers that can't run Tell.
 * Static images only; nothing is computed here. To swap in fresh screenshots, edit RUN below (one place).
 */
import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import * as I from './icons';
import { DEMO_VIDEO_URL, REPO_URL } from './links';

/** The run the screenshots come from. Shown as a permanent label, so it must match the images. */
const RUN = {
  date: 'Nov 28, 2026',
  shots: [
    {
      step: 'Result',
      title: 'The stranger got within 293 m',
      cap: 'The photo was read on this device. A stranger in the cloud got only the words, and its guess landed 293 m away, measured on the device.',
      src: '/run/nov28/1-cloud-293m.jpg',
      alt: 'Result screen: clue boxes on the street sign and house number, and the stranger’s best guess landed 293 metres from where the photo was taken',
    },
    {
      step: 'After hiding',
      title: 'Safe to post',
      cap: 'After hiding the clues with flat grey, the stranger couldn’t guess at all: Safe to post, and the cleaned copy is saved without location data.',
      src: '/run/nov28/3-safe-to-post.jpg',
      alt: 'After hiding: every clue gone, no guess, Safe to post, Save cleaned photo',
    },
    {
      step: 'Proof',
      title: 'Exactly what was sent',
      cap: 'Proof: the exact lines of text sent to the cloud, numbered like the clues on the photo. 0 network requests while reading.',
      src: '/run/nov28/2-sent-lines.jpg',
      alt: 'Proof page: what stayed on the device, and the lines of text sent to the cloud',
    },
    {
      step: 'Offline',
      title: 'Offline, a weaker stranger',
      cap: 'Offline, a smaller stranger ran on the device instead, from the same words: weaker (166 km off), clearly labelled, nothing sent.',
      src: '/run/nov28/4-offline-166km.jpg',
      alt: 'Result screen offline: a notice says the stranger ran on the device; its guess landed 166 kilometres away',
    },
  ],
};

export function RealRun({ headingLevel = 1 }: { headingLevel?: 1 | 2 }) {
  const [i, setI] = useState(0);
  const n = RUN.shots.length;
  const go = useCallback((k: number) => setI(((k % n) + n) % n), [n]);
  const shot = RUN.shots[i];
  const H = headingLevel === 1 ? 'h1' : 'h2';
  // swipe on touch screens: a horizontal drag of 40 px or more turns the page
  const x0 = useRef<number | null>(null);
  const down = (e: PointerEvent) => { if (e.pointerType !== 'mouse') x0.current = e.clientX; };
  const up = (e: PointerEvent) => {
    if (x0.current == null) return;
    const dx = e.clientX - x0.current;
    x0.current = null;
    if (Math.abs(dx) >= 40) go(i + (dx < 0 ? 1 : -1));
  };
  const key = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(i + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(i - 1); }
  };
  return (
    <section className="rr" aria-labelledby="rr-h" aria-roledescription="carousel">
      <div className="rr-head">
        <H className="h2" id="rr-h">What a check looks like</H>
        <p className="rr-label">
          <I.PhotoIcon />
          Screenshots of a real run on {RUN.date}. Nothing is running now.
        </p>
      </div>
      <ol className="rr-steps" aria-label="Steps">
        {RUN.shots.map((s, k) => (
          <li key={s.src}>
            <button type="button" aria-current={k === i ? 'step' : undefined} onClick={() => go(k)}>
              <span className="rr-n">{k + 1}</span>
              {s.step}
            </button>
          </li>
        ))}
      </ol>
      <div className="rr-stage" tabIndex={0} onKeyDown={key} onPointerDown={down} onPointerUp={up} aria-label={`Screenshot ${i + 1} of ${n}. Use the left and right arrow keys to move.`}>
        <figure className="rr-fig" aria-live="polite">
          <a href={shot.src} target="_blank" rel="noopener noreferrer" className="rr-img" aria-label={`${shot.title}: open the full screenshot`}>
            <img key={shot.src} src={shot.src} alt={shot.alt} width={1600} height={900} />
          </a>
          <figcaption className="rr-cap">
            <span className="rr-count">{i + 1} of {n}</span>
            <b>{shot.title}</b>
            <span>{shot.cap}</span>
            <span className="rr-nav">
              <button type="button" className="btn ghost" onClick={() => go(i - 1)} aria-label="Previous screenshot"><I.Back /></button>
              <button type="button" className="btn primary" onClick={() => go(i + 1)}>
                {i === n - 1 ? 'Start again' : 'Next'}
                <span className="rr-next" aria-hidden="true"><I.Back /></span>
              </button>
            </span>
          </figcaption>
        </figure>
      </div>
      {/* preload the other screenshots so the stepper never waits */}
      <div hidden>{RUN.shots.filter((_, k) => k !== i).map((s) => <img key={s.src} src={s.src} alt="" loading="lazy" />)}</div>
      <p className="realrun-built">
        Built with Firebase AI Logic: the reading runs on the device, the stranger in the cloud.{' '}
        <a href={REPO_URL} target="_blank" rel="noopener noreferrer">How it works</a>
        {DEMO_VIDEO_URL && (
          <>
            {'. '}
            <a href={DEMO_VIDEO_URL} target="_blank" rel="noopener noreferrer">Watch the demo video</a>
          </>
        )}
      </p>
    </section>
  );
}
