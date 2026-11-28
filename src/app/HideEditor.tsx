/**
 * The manual hide tool on the Fix screen: a square brush over the photo, with undo.
 * Mouse, touch and pen: press and drag. A stroke that starts on a hidden cell shows the photo again (eraser),
 * otherwise it hides. Keyboard: the brush area is one Tab stop; arrows move the brush (Shift: one small step),
 * Space or Enter hides under it, Delete or Backspace shows it again, Cmd/Ctrl+Z undoes. Spec: docs/hide-spec.md.
 */
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { GRID, brushRect, cellIndex, rectBox, rectCells } from './regions';
import * as I from './icons';
import './hide.css';

export const BRUSH_SIZES = { small: 8, large: 16 } as const; // cells per side on the GRID (1/12 and 1/6 of the photo)
export type BrushSize = keyof typeof BRUSH_SIZES;
const HISTORY_MAX = 60;

/** The hidden mask with an undo history. Every change (brush stroke, clue checkbox, "Show everything") is one step. */
export function useHideHistory(hidden: Set<number>, setHidden: (s: Set<number>) => void) {
  const past = useRef<Set<number>[]>([]);
  const [depth, setDepth] = useState(0);
  const snapshot = useCallback(() => {
    past.current.push(hidden);
    if (past.current.length > HISTORY_MAX) past.current.shift();
    setDepth(past.current.length);
  }, [hidden]);
  const commit = useCallback((next: Set<number>) => {
    snapshot();
    setHidden(next);
  }, [snapshot, setHidden]);
  const undo = useCallback(() => {
    const prev = past.current.pop();
    setDepth(past.current.length);
    if (!prev) return false;
    setHidden(prev);
    return true;
  }, [setHidden]);
  return { commit, snapshot, undo, canUndo: depth > 0 };
}

const pct = (v: number) => `${(v * 100).toFixed(3)}%`;
const clamp = (v: number) => Math.min(GRID - 1, Math.max(0, v));

function paint(into: Set<number>, row: number, col: number, size: number, erase: boolean) {
  for (const i of rectCells(brushRect(row, col, size))) {
    if (erase) into.delete(i);
    else into.add(i);
  }
}

export interface HideBrushProps {
  hidden: Set<number>;
  /** Live update during a stroke (no history entry). */
  setHidden: (s: Set<number>) => void;
  /** Called once when a change starts, to save the undo step. */
  snapshot: () => void;
  /** One-step change from the keyboard (saves the undo step itself). */
  commit: (s: Set<number>) => void;
  size: number;
  enabled: boolean;
  onAnnounce: (msg: string) => void;
  onFocusChange?: (focused: boolean) => void;
}

/** The brush surface, laid over the photo inside PhotoView. */
export function HideBrush({ hidden, setHidden, snapshot, commit, size, enabled, onAnnounce, onFocusChange }: HideBrushProps) {
  const ref = useRef<HTMLDivElement>(null);
  const stroke = useRef<{ id: number; erase: boolean; work: Set<number>; last: { row: number; col: number } } | null>(null);
  const [hover, setHover] = useState<{ row: number; col: number } | null>(null);
  const [cursor, setCursor] = useState({ row: GRID / 2, col: GRID / 2 });
  const [kbd, setKbd] = useState(false); // keyboard focus: show the brush square at the cursor
  const help = useId();

  const cellAt = (e: PointerEvent<HTMLDivElement>) => {
    const b = ref.current!.getBoundingClientRect();
    return { row: clamp(Math.floor(((e.clientY - b.top) / b.height) * GRID)), col: clamp(Math.floor(((e.clientX - b.left) / b.width) * GRID)) };
  };
  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (!enabled || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    ref.current?.setPointerCapture(e.pointerId);
    const at = cellAt(e);
    const erase = hidden.has(cellIndex(at.row, at.col));
    snapshot();
    const work = new Set(hidden);
    paint(work, at.row, at.col, size, erase);
    stroke.current = { id: e.pointerId, erase, work, last: at };
    setHidden(new Set(work));
    setKbd(false);
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const at = cellAt(e);
    if (e.pointerType === 'mouse') setHover(at);
    const s = stroke.current;
    if (!s || s.id !== e.pointerId) return;
    // fill the gap since the last event, so a fast drag leaves no holes
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(at.row - s.last.row), Math.abs(at.col - s.last.col)) / Math.max(1, size / 2)));
    for (let k = 1; k <= steps; k++)
      paint(s.work, Math.round(s.last.row + ((at.row - s.last.row) * k) / steps), Math.round(s.last.col + ((at.col - s.last.col) * k) / steps), size, s.erase);
    s.last = at;
    setHidden(new Set(s.work));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const s = stroke.current;
    if (!s || s.id !== e.pointerId) return;
    stroke.current = null;
    onAnnounce(s.erase ? 'Part of the photo shown again.' : 'Part of the photo hidden.');
  };

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!enabled) return;
    const step = e.shiftKey ? 1 : size;
    const mv: Record<string, [number, number]> = { ArrowUp: [-step, 0], ArrowDown: [step, 0], ArrowLeft: [0, -step], ArrowRight: [0, step] };
    if (mv[e.key]) {
      e.preventDefault();
      const next = { row: clamp(cursor.row + mv[e.key][0]), col: clamp(cursor.col + mv[e.key][1]) };
      setCursor(next);
      setKbd(true);
      onAnnounce(`Brush ${Math.round(((next.col + 0.5) / GRID) * 100)}% across, ${Math.round(((next.row + 0.5) / GRID) * 100)}% down${hidden.has(cellIndex(next.row, next.col)) ? ', hidden' : ''}.`);
    } else if (e.key === ' ' || e.key === 'Enter' || e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      const erase = e.key === 'Delete' || e.key === 'Backspace';
      const next = new Set(hidden);
      paint(next, cursor.row, cursor.col, size, erase);
      commit(next);
      setKbd(true);
      onAnnounce(erase ? 'Part of the photo shown again.' : 'Part of the photo hidden.');
    }
  };

  const at = kbd ? cursor : hover;
  const br = at ? brushRect(at.row, at.col, size) : null;
  const box = br ? rectBox({ r0: Math.max(0, br.r0), c0: Math.max(0, br.c0), r1: Math.min(GRID, br.r1), c1: Math.min(GRID, br.c1) }) : null;
  return (
    <div
      ref={ref}
      className={`hide-brush${enabled ? ' on' : ''}`}
      role="application"
      aria-roledescription="hide brush"
      aria-label="Photo: brush over it to hide parts"
      aria-describedby={help}
      aria-disabled={!enabled || undefined}
      tabIndex={enabled ? 0 : -1}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={() => setHover(null)}
      onKeyDown={onKey}
      onFocus={() => {
        // a click focuses it too: show the keyboard square only for keyboard focus
        const kb = ref.current?.matches(':focus-visible') ?? false;
        setKbd(kb);
        onFocusChange?.(kb);
      }}
      onBlur={() => {
        setKbd(false);
        onFocusChange?.(false);
      }}
    >
      <span id={help} className="sr-only">Arrow keys move the brush, Shift with an arrow moves it a little. Space hides the part under it, Delete shows it again. Command or Control Z undoes.</span>
      {enabled && box && (
        <span className="brush-cursor" aria-hidden="true" style={{ left: pct(box.x), top: pct(box.y), width: pct(box.w), height: pct(box.h) }} />
      )}
    </div>
  );
}

/** Brush on/off, brush size and Undo, under the photo. */
export function HideTools({ enabled, setEnabled, size, setSize, canUndo, onUndo, focused }: {
  enabled: boolean; setEnabled: (v: boolean) => void; size: BrushSize; setSize: (s: BrushSize) => void; canUndo: boolean; onUndo: () => void; focused?: boolean;
}) {
  return (
    <div className="hide-tools" role="toolbar" aria-label="Hide tools">
      <button type="button" className="tool" aria-pressed={enabled} aria-label="Brush over the photo to hide more" title="Brush over anything Tell missed" onClick={() => setEnabled(!enabled)}>
        <I.Hide />
        Brush
      </button>
      <span className="tool-group" role="group" aria-label="Brush size">
        <span className="tool-lab" aria-hidden="true">Brush size</span>
        {(Object.keys(BRUSH_SIZES) as BrushSize[]).map((k) => (
          <button key={k} type="button" className="tool" aria-pressed={size === k} disabled={!enabled} onClick={() => setSize(k)}>
            {k === 'small' ? 'Small' : 'Large'}
          </button>
        ))}
      </span>
      <button type="button" className="tool" aria-label="Undo the last change" title="Undo (⌘Z / Ctrl+Z)" disabled={!canUndo} onClick={onUndo}>
        <UndoIcon />
        Undo
      </button>
      {focused && <span className="tool-hint" aria-hidden="true">Arrows move · Space hides · Delete shows</span>}
    </div>
  );
}

const UndoIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 14 4 9l5-5" />
    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
  </svg>
);

/** Cmd/Ctrl+Z anywhere on the screen (not while typing in a text field). */
export function useUndoKey(undo: () => void) {
  useEffect(() => {
    const k = (e: globalThis.KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || (t.tagName === 'INPUT' && !['checkbox', 'radio', 'button'].includes((t as HTMLInputElement).type)) || t.tagName === 'TEXTAREA')) return;
      e.preventDefault();
      undo();
    };
    addEventListener('keydown', k);
    return () => removeEventListener('keydown', k);
  }, [undo]);
}
