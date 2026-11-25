import type { MapsAnswer } from './maps';

/** "Google Maps" exactly as Google requires: unmodified, not translated, never wrapped. */
export const GoogleMaps = () => (
  <span className="gmaps" translate="no">
    Google Maps
  </span>
);

/**
 * Shown directly after the stranger's answer (the verdict), only for photos with GPS and only when
 * the stranger used Maps. Never shows the guessed coordinates.
 */
export function MapsSources({ m, compact }: { m: MapsAnswer | null; compact?: boolean }) {
  if (!m) return null;
  return (
    <div className={`maps-src${compact ? ' compact' : ''}`}>
      <p className="maps-note">
        The stranger looked places up with <GoogleMaps />.
        {m.placeName && (
          <>
            {' '}
            Its guess, in its own words: <b>{m.placeName}</b>.
          </>
        )}
        {!m.sources.length && ' It found no matching places for this answer.'}
      </p>
      {m.sources.length > 0 && (
        <ul className="maps-list" aria-label="Sources from Google Maps">
          {m.sources.map((s) => (
            <li key={s.uri}>
              <a href={s.uri} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
                {s.title}
              </a>
              <GoogleMaps />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
