'use client';

import { useRef, useState, type ReactNode } from 'react';

export type SheetState = 'peek' | 'half' | 'full';
/** Heights in CSS: also used to lift the legend clear of the sheet. */
export const SHEET_HEIGHT: Record<SheetState, string> = { peek: '5.5rem', half: '46dvh', full: '86dvh' };
const ORDER: SheetState[] = ['peek', 'half', 'full'];

interface Props {
  state: SheetState;
  onState: (state: SheetState) => void;
  title: string;
  children: ReactNode;
}

/** A panel that rises from the bottom of the map in three heights (§8). Drag the handle, or press it to step up. */
export function BottomSheet({ state, onState, title, children }: Props) {
  const [drag, setDrag] = useState<number | null>(null);
  const start = useRef<{ y: number; index: number } | null>(null);

  function move(event: React.PointerEvent) {
    if (!start.current) return;
    setDrag(start.current.y - event.clientY);
  }
  function release(event: React.PointerEvent) {
    if (!start.current) return;
    const moved = start.current.y - event.clientY;
    const { index } = start.current;
    start.current = null;
    setDrag(null);
    if (Math.abs(moved) < 8) return onState(ORDER[(index + 1) % ORDER.length]!); // a press, not a drag
    onState(ORDER[Math.max(0, Math.min(ORDER.length - 1, index + (moved > 0 ? 1 : -1)))]!);
  }

  return (
    <section aria-label={title} data-sheet={state}
      className="pointer-events-auto absolute inset-x-0 bottom-0 z-20 flex flex-col rounded-t-3xl bg-background shadow-[0_-6px_20px_rgba(31,36,33,0.18)] motion-safe:transition-[height] motion-safe:duration-200"
      style={{ height: drag === null ? SHEET_HEIGHT[state] : `calc(${SHEET_HEIGHT[state]} + ${drag}px)`, maxHeight: '92dvh' }}>
      <button type="button" aria-expanded={state !== 'peek'} aria-label={`${title}: ${state === 'full' ? 'make smaller' : 'make bigger'}`}
        className="flex min-h-11 w-full flex-none touch-none items-center justify-center"
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); start.current = { y: event.clientY, index: ORDER.indexOf(state) }; }}
        onClick={(event) => { if (event.detail === 0) onState(ORDER[(ORDER.indexOf(state) + 1) % ORDER.length]!); }} // from the keyboard
        onPointerMove={move} onPointerUp={release} onPointerCancel={() => { start.current = null; setDrag(null); }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowUp') onState(ORDER[Math.min(ORDER.length - 1, ORDER.indexOf(state) + 1)]!);
          if (event.key === 'ArrowDown') onState(ORDER[Math.max(0, ORDER.indexOf(state) - 1)]!);
        }}>
        <span aria-hidden="true" className="h-1.5 w-10 rounded-full bg-border" />
      </button>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </section>
  );
}
