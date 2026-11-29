/**
 * "See a real check": a walkthrough of screenshots from a real run, for browsers that can't run Tell.
 * Static images only; nothing is computed here. To swap in fresh screenshots, edit RUN below (one place).
 */
import { useCallback, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import * as I from './icons';
import { DEMO_VIDEO_URL, REPO_URL } from './links';

/** The run the screenshots come from. Shown as a permanent label, so it must match the images. */
type Shot = { step: string; title: string; cap: string; src: string; alt: string; nogps?: boolean };
const RUN: { date: string; shots: Shot[] } = {
  date: 'Nov 29, 2026',
  shots: [
    {
      step: 'Result',
      title: 'The stranger got within 192 m',
      cap: 'The photo was read on the device. A stranger in the cloud got only three lines of text, and its guess landed 192 m away, measured on the device against the photo’s own location.',
      src: '/run/nov29b/1-result-192m.jpg',
      alt: 'Result screen: three numbered clues on the street sign and house number, and the stranger’s best guess landed 192 metres from where the photo was taken',
    },
    {
      step: 'Hide',
      title: 'Hide only the clues',
      cap: 'Tell greys out only the clues it found: the house number and the street sign. Anything it missed can be brushed over by hand.',
      src: '/run/nov29b/2-hide.jpg',
      alt: 'Hide screen: flat grey "Hidden" areas over the house number and the street sign, with every clue ticked',
    },
    {
      step: 'After hiding',
      title: 'Safe to post',
      cap: 'Tell read the hidden copy again on the device and found no words left, so there was nothing to send. Safe to post needs both: no strong clue left, and a cloud stranger that can’t place it or nothing to send. The saved copy has no location data.',
      src: '/run/nov29b/3-after.jpg',
      alt: 'After hiding: every clue gone, nothing sent, Safe to post, Save cleaned photo',
    },
    {
      step: 'Proof',
      title: 'Exactly what was sent',
      cap: 'Proof: 0 network requests while the photo was read, and the exact lines of text sent to the cloud, numbered like the clues on the photo.',
      src: '/run/nov29b/4-proof.jpg',
      alt: 'Proof page: 0 network requests while reading, what stayed on the device, and the lines of text sent to the cloud',
    },
    {
      step: 'Offline',
      title: 'Offline, a weaker stranger',
      cap: 'Offline, a smaller stranger ran on the device instead, from the same words: weaker (128 km off), clearly labelled, and never “Safe to post”.',
      src: '/run/nov29b/5-offline-128km.jpg',
      alt: 'Result screen offline: a notice says the stranger ran on the device; its guess landed 128 kilometres away',
    },
    {
      step: 'No location data',
      title: 'No location data: nothing sent',
      cap: 'A photo without location data, like one from someone else: Tell still finds the clues on the device, but asks no stranger, so nothing leaves the device and no guess is ever shown.',
      src: '/run/nov29b/6-door-result.jpg',
      alt: 'Result screen for the front-door sample: 3 clues found on the device, Can’t measure, nothing was sent',
      nogps: true,
    },
  ],
};

export function RealRun({ headingLevel = 1, startAt }: { headingLevel?: 1 | 2; startAt?: 'nogps' }) {
  // a visitor who picked the photo without location data starts at that part of the run
  const [i, setI] = useState(() => Math.max(0, startAt ? RUN.shots.findIndex((s) => s.nogps) : 0));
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
            <img key={shot.src} src={shot.src} alt={shot.alt} width={1440} height={960} />
          </a>
          <figcaption className="rr-cap">
            <span className="rr-count">{i + 1} of {n}</span>
            <b>{shot.title}</b>
            <span className="rr-text">{shot.cap}</span>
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
