/**
 * The signature: log-scale range rings around where the photo was taken, and the magenta circle
 * that shows how close the stranger's best guess landed. It is a drawn distance scale, not a map:
 * real map tiles would send the photo's location to a map server.
 */
import { useEffect, useMemo, useRef } from 'react';
import { RING_M, fmtDistance, levelOfMeters, LEVEL_NAME } from './engine';

const RINGS = (['door', 'street', 'district', 'city', 'region', 'country'] as const).map((l) => ({ level: l, m: RING_M[l] }));
const SIZE = 520;
const C = SIZE / 2;
const MAX_R = C - 6;
export const ringR = (m: number) => MAX_R * Math.min(1, Math.max(0.035, (Math.log10(Math.max(m, 1)) - 0.55) / (6.25 - 0.55)));

function rng(seed: number) {
  return () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
}
function contourPaths(seed = 11): string[] {
  const r = rng(seed);
  const out: string[] = [];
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
      out.push(d + 'Z');
    }
  }
  return out;
}

const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

export interface RingMapProps {
  reachM: number;
  /** Start of the animation. Default: the outer edge (the circle shrinks in from "anywhere"). */
  fromM?: number;
  /** A dashed circle for the previous result (after hiding). */
  ghostM?: number;
  /** neutral: no guess, but the photo isn't safe yet (clues still readable) */
  tone?: 'risk' | 'safe' | 'neutral';
  /** Whether ▲ is a real, known place (photo has GPS). */
  known?: boolean;
  label: string; // accessible description
  caption?: string | null;
  animate?: boolean;
  durationMs?: number;
}

export function RingMap({ reachM, fromM, ghostM, tone = 'risk', known = true, label, caption, animate = true, durationMs = 2200 }: RingMapProps) {
  const reach = useRef<SVGCircleElement>(null);
  const contours = useMemo(() => contourPaths(), []);
  const target = ringR(reachM);
  const start = ringR(fromM ?? 2_000_000);
  const here = levelOfMeters(reachM);
  const stroke = tone === 'safe' ? 'var(--safe)' : tone === 'neutral' ? 'var(--rule-strong)' : 'var(--overprint)';
  const wash = tone === 'safe' ? 'var(--safe-wash)' : tone === 'neutral' ? 'transparent' : 'var(--overprint-wash)';

  useEffect(() => {
    const el = reach.current;
    if (!el) return;
    if (!animate || reduced()) {
      el.setAttribute('r', target.toFixed(1));
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / durationMs);
      el.setAttribute('r', (start + (target - start) * ease(t)).toFixed(1));
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    el.setAttribute('r', start.toFixed(1));
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, start, animate, durationMs]);

  const defaultCaption = known
    ? '▲ is where the photo was taken, from its own location data. This is a distance scale, not a map, so no map service learns where you were.'
    : 'This photo has no location data, so Tell shows only how precise the stranger’s guess is, never a distance or a place.';

  return (
    <figure className="ring">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={label}>
        <defs>
          <clipPath id="ring-clip">
            <circle cx={C} cy={C} r={MAX_R} />
          </clipPath>
        </defs>
        <circle cx={C} cy={C} r={MAX_R} fill="var(--raised)" />
        <g clipPath="url(#ring-clip)">
          <g fill="none" stroke="var(--contour)" strokeWidth="1.2" opacity="0.38">
            {contours.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
          <path d={`M-10 ${SIZE * 0.8} C ${SIZE * 0.25} ${SIZE * 0.66}, ${SIZE * 0.42} ${SIZE * 0.96}, ${SIZE * 0.72} ${SIZE * 0.78} S ${SIZE * 0.95} ${SIZE * 0.56}, ${SIZE + 10} ${SIZE * 0.6}`} fill="none" stroke="var(--water)" strokeWidth="3" opacity="0.3" />
        </g>
        <g fill="none" stroke="var(--ink)" strokeOpacity="0.32" strokeWidth="1.2" strokeDasharray="2 5">
          {RINGS.map((g) => (
            <circle key={g.level} cx={C} cy={C} r={ringR(g.m)} />
          ))}
        </g>
        <circle cx={C} cy={C} r={MAX_R} fill="none" stroke="var(--rule-strong)" strokeWidth="1.5" />
        {ghostM != null && <circle cx={C} cy={C} r={ringR(ghostM)} fill="none" stroke="var(--overprint)" strokeWidth="2.5" strokeDasharray="7 6" opacity="0.85" />}
        <circle ref={reach} cx={C} cy={C} r={target} fill={wash} stroke={stroke} strokeWidth="4" />
        {/* one clean axis: every ring is labelled straight above the centre */}
        <line x1={C} y1={C - 14} x2={C} y2={C - ringR(RING_M.country)} stroke="var(--ink)" strokeOpacity="0.18" strokeWidth="1" />
        {RINGS.map((g) => (
          <text key={g.level} className={`ring-lab${g.level === here ? ' here' + (tone === 'safe' ? ' safe' : '') : ''}`} x={C + 6} y={C - ringR(g.m) - 6}>
            {LEVEL_NAME[g.level]}
          </text>
        ))}
        <path d={`M${C} ${C - 10} L${C + 9} ${C + 6} L${C - 9} ${C + 6}Z`} fill="var(--ink)" />
      </svg>
      {caption !== null && <figcaption className="caption">{caption ?? defaultCaption}</figcaption>}
    </figure>
  );
}

export const ringLabel = (m: number, known: boolean) =>
  known ? `The stranger’s best guess is ${fmtDistance(m).spoken} from where the photo was taken.` : `The stranger can narrow it down to ${LEVEL_NAME[levelOfMeters(m)].toLowerCase()} level.`;
