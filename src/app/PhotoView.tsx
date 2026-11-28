import type { ReactNode } from 'react';
import { GRID, cellsBox, components, rowRuns } from './regions';
import type { TagGroup } from './clueview';
import './hide.css';

export interface PhotoViewProps {
  src: string;
  alt: string;
  tags?: TagGroup[];
  /** Cells painted with the neutral "Hidden" fill. */
  hidden?: Set<number>;
  /** The photo at `src` already has these cells painted grey (the re-encoded copy): draw only the "Hidden" labels. */
  labelsOnly?: Set<number>;
  /** Fix mode: the hide brush, drawn over the photo. */
  children?: ReactNode;
  /** Reading: 'full' outlines the photo; 0-3 highlights that quarter. */
  scan?: 'full' | number | null;
}

const pct = (v: number) => `${(v * 100).toFixed(3)}%`;
/** A "Hidden" label only where it fits (a brushed dab smaller than this gets the fill alone). */
const LABEL_MIN_W = 7 / GRID, LABEL_MIN_H = 3 / GRID;
/** A box this short gets its number tag above it, so the tag doesn't cover the small sign it marks. */
const SMALL_H = 0.14;

export function PhotoView({ src, alt, tags = [], hidden, labelsOnly, children, scan = null }: PhotoViewProps) {
  const fill = hidden ?? new Set<number>();
  const labelled = labelsOnly ?? fill;
  const labels = components(labelled).map(cellsBox).filter((b) => b != null && b.w >= LABEL_MIN_W && b.h >= LABEL_MIN_H);
  return (
    <div className="photo">
      <img src={src} alt={alt} draggable={false} />
      {typeof scan === 'number' && (
        <>
          <div className="scan-dim" style={{ clipPath: quarterHole(scan) }} />
          <div className="scan" style={{ left: scan & 1 ? '50%' : 0, top: scan & 2 ? '50%' : 0, width: '50%', height: '50%' }} />
        </>
      )}
      {scan === 'full' && <div className="scan" style={{ inset: 0 }} />}
      {fill.size > 0 && (
        // one solid shape, row runs merged, crisp edges: no seams of the original between cells
        <svg className="hide-fill" viewBox={`0 0 ${GRID} ${GRID}`} preserveAspectRatio="none" aria-hidden="true" shapeRendering="crispEdges">
          <path d={rowRuns(fill).map(([r, c0, c1]) => `M${c0} ${r}h${c1 - c0}v1h${c0 - c1}z`).join('')} />
        </svg>
      )}
      {labels.map((b, k) => (
        <span key={k} className="hidden-lab" aria-hidden="true" style={{ position: 'absolute', left: pct(b!.x + b!.w / 2), top: pct(b!.y + b!.h / 2), transform: 'translate(-50%, -50%)' }}>
          Hidden
        </span>
      ))}
      {tags.map((g, k) => (
        <div key={k} className={`region${g.rough ? ' rough' : ''}${g.box.h < SMALL_H && g.box.y > SMALL_H ? ' small' : ''}`} style={{ left: pct(g.box.x), top: pct(g.box.y), width: pct(g.box.w), height: pct(g.box.h) }}>
          {g.nums.length > 0 && (
            <span className="tags" style={g.atBottom ? { left: 'auto', right: 3 } : undefined}>
              {g.nums.map((n) => (
                <span key={n} className="tag">
                  {n}
                </span>
              ))}
            </span>
          )}
        </div>
      ))}
      {children}
    </div>
  );
}

function quarterHole(q: number) {
  const x0 = q & 1 ? 50 : 0, y0 = q & 2 ? 50 : 0, x1 = x0 + 50, y1 = y0 + 50;
  // the whole frame minus the active quarter
  return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${x0}% ${y0}%, ${x0}% ${y1}%, ${x1}% ${y1}%, ${x1}% ${y0}%, ${x0}% ${y0}%)`;
}
