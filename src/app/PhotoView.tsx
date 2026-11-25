import { GRID, cellRC, cellsBox, components } from './regions';
import type { TagGroup } from './clueview';

export interface PhotoViewProps {
  src: string;
  alt: string;
  tags?: TagGroup[];
  /** Cells painted with the neutral "Hidden" fill. */
  hidden?: Set<number>;
  /** Fix mode: every cell becomes a toggle button. */
  onToggle?: (cell: number) => void;
  /** Reading: 'full' outlines the photo; 0-3 highlights that quarter. */
  scan?: 'full' | number | null;
}

const pct = (v: number) => `${(v * 100).toFixed(3)}%`;

export function PhotoView({ src, alt, tags = [], hidden, onToggle, scan = null }: PhotoViewProps) {
  const hiddenSet = hidden ?? new Set<number>();
  const groups = components(hiddenSet).map(cellsBox).filter((b) => b != null);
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
      {!onToggle &&
        [...hiddenSet].map((i) => {
          const { row, col } = cellRC(i);
          return <div key={i} className="cell hidden" style={{ left: pct(col / GRID), top: pct(row / GRID), width: pct(1 / GRID + 0.002), height: pct(1 / GRID + 0.002) }} />;
        })}
      {onToggle && (
        <div className="grid-pick" role="group" aria-label="Photo grid: choose the parts to hide">
          {Array.from({ length: GRID * GRID }, (_, i) => {
            const { row, col } = cellRC(i);
            const on = hiddenSet.has(i);
            return <button key={i} type="button" aria-pressed={on} aria-label={`Row ${row + 1}, column ${col + 1}: ${on ? 'hidden' : 'visible'}`} onClick={() => onToggle(i)} />;
          })}
        </div>
      )}
      {groups.map((b, k) => (
        <span key={k} className="hidden-lab" style={{ position: 'absolute', left: pct(b.x + b.w / 2), top: pct(b.y + b.h / 2), transform: 'translate(-50%, -50%)' }}>
          Hidden
        </span>
      ))}
      {tags.map((g, k) => (
        <div key={k} className="region" style={{ left: pct(g.box.x), top: pct(g.box.y), width: pct(g.box.w), height: pct(g.box.h), opacity: onToggle ? 0.9 : 1 }}>
          <span className="tags" style={g.atBottom ? { left: 'auto', right: 3 } : undefined}>
            {g.nums.map((n) => (
              <span key={n} className="tag">
                {n}
              </span>
            ))}
          </span>
        </div>
      ))}
    </div>
  );
}

function quarterHole(q: number) {
  const x0 = q & 1 ? 50 : 0, y0 = q & 2 ? 50 : 0, x1 = x0 + 50, y1 = y0 + 50;
  // the whole frame minus the active quarter
  return `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${x0}% ${y0}%, ${x0}% ${y1}%, ${x1}% ${y1}%, ${x1}% ${y0}%, ${x0}% ${y0}%)`;
}
