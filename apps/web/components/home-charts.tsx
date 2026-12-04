'use client';

import { useId, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { compactPounds, niceScale, outlierCeiling } from '@app/shared/home-summary';

// Two small charts for the My Home prices tab: a line for the council area's monthly average price, and a dot for each sale nearby.
// Each is one series in the brand colour, with a hairline grid, a 2px line, 4px-radius dots with a ring in the surface colour, and
// the value shown in text rather than coloured. The numbers behind each are always available in the table under it, so the chart
// never gates anything: it is a way into the table, and tapping or arrowing to a point picks the same row there.

const W = 340;
const H = 190;
const M = { left: 46, right: 14, top: 12, bottom: 24 };
const innerW = W - M.left - M.right;
const innerH = H - M.top - M.bottom;
/** A point is picked if the pointer is within this many pixels of it (24 px is the smallest comfortable target). */
const REACH = 24;

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const shortMonth = (month: string) => `${SHORT_MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(2, 4)}`;

/** Where on the chart (in its own units) the pointer is. */
function pointerAt(event: PointerEvent<SVGSVGElement | HTMLElement>, element: Element) {
  const box = element.getBoundingClientRect();
  return { x: ((event.clientX - box.left) / box.width) * W, y: ((event.clientY - box.top) / box.height) * H, scale: W / box.width };
}

export interface LinePoint { label: string; value: number | null }

/** Monthly figures as a line. Moving across it (or pressing the arrow keys) picks a month, which the table under it follows. */
/**
 * `value` is null for a month with no figure: the line breaks there. `format` writes the axis numbers (pounds by default) and
 * `zero` starts the axis at nothing, for counts, so a small change isn't drawn as a large one.
 */
export function LineChart({ points, selected, onSelect, label, format = compactPounds, zero = false }: { points: readonly LinePoint[]; selected: number; onSelect: (index: number) => void; label: string; format?: (value: number) => string; zero?: boolean }) {
  const hint = useId();
  const box = useRef<HTMLDivElement>(null);
  const values = points.flatMap((p) => (p.value === null ? [] : [p.value]));
  if (points.length < 2 || values.length < 2) return null;
  const scale = niceScale(zero ? 0 : Math.min(...values), Math.max(...values));
  const x = (i: number) => M.left + (i / (points.length - 1)) * innerW;
  const y = (v: number) => M.top + innerH - ((v - scale.min) / (scale.max - scale.min)) * innerH;
  const path = points.map((p, i) => (p.value === null ? '' : `${i > 0 && points[i - 1]!.value !== null ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`)).join(' ');
  const pick = (event: PointerEvent<SVGSVGElement>) => {
    const at = pointerAt(event, event.currentTarget);
    onSelect(Math.max(0, Math.min(points.length - 1, Math.round(((at.x - M.left) / innerW) * (points.length - 1)))));
  };
  const key = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : event.key === 'Home' ? -points.length : event.key === 'End' ? points.length : 0;
    if (!step) return;
    event.preventDefault();
    onSelect(Math.max(0, Math.min(points.length - 1, selected + step)));
  };
  // A year label under each January (or the first month if the series starts later).
  const years = points.flatMap((p, i) => (p.label.slice(5, 7) === '01' ? [{ i, text: p.label.slice(0, 4) }] : []));
  const picked = points[selected]!;
  return (
    <div ref={box} tabIndex={0} role="group" aria-label={label} aria-describedby={hint} onKeyDown={key} className="rounded-md outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary">
      <span id={hint} className="sr-only">Use the left and right arrow keys to move between months. The figures are in the table below.</span>
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="block h-auto w-full touch-pan-y select-none" onPointerDown={pick} onPointerMove={(e) => e.pointerType === 'mouse' && pick(e)}>
        {scale.ticks.map((tick) => (
          <g key={tick}>
            <line x1={M.left} x2={W - M.right} y1={y(tick)} y2={y(tick)} className="stroke-border" strokeWidth={1} />
            <text x={M.left - 6} y={y(tick)} textAnchor="end" dominantBaseline="middle" className="fill-muted-foreground text-[10px]">{format(tick)}</text>
          </g>
        ))}
        {years.map(({ i, text }) => <text key={text} x={x(i)} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[10px]">{text}</text>)}
        <path d={path} fill="none" className="stroke-primary" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <line x1={x(selected)} x2={x(selected)} y1={M.top} y2={M.top + innerH} className="stroke-muted-foreground" strokeWidth={1} />
        {picked.value !== null && <circle cx={x(selected)} cy={y(picked.value)} r={4} className="fill-primary stroke-background" strokeWidth={2} />}
      </svg>
    </div>
  );
}

export interface DotPoint { id: number; x: number; value: number }

/** One dot per sale, by date and price. Tapping a dot (or arrowing between them) picks that sale, which the list under it follows. */
export function DotChart({ points, selected, onSelect, label, median, from, to }: {
  points: readonly DotPoint[]; selected: number | null; onSelect: (id: number) => void; label: string; median: number | null; from: number; to: number;
}) {
  const hint = useId();
  const values = points.map((p) => p.value);
  // A few very high sales would squash everyone else against the bottom, so the axis stops at a sensible height and those are drawn
  // at the top edge as hollow dots. Their real price is still shown when picked and in the list.
  const cap = outlierCeiling(values);
  const scale = niceScale(Math.min(...values, median ?? Infinity), Math.min(Math.max(...values, median ?? -Infinity), cap));
  const x = (t: number) => M.left + ((t - from) / (to - from || 1)) * innerW;
  const y = (v: number) => M.top + innerH - ((Math.min(v, scale.max) - scale.min) / (scale.max - scale.min)) * innerH;
  const clipped = values.filter((v) => v > scale.max).length;
  const byDate = [...points].sort((a, b) => a.x - b.x || a.id - b.id);
  const nearest = (event: PointerEvent<SVGSVGElement>) => {
    const at = pointerAt(event, event.currentTarget);
    let best: DotPoint | null = null;
    let bestDistance = REACH * at.scale; // in chart units
    for (const p of points) {
      const d = Math.hypot(x(p.x) - at.x, y(p.value) - at.y);
      if (d < bestDistance) { best = p; bestDistance = d; }
    }
    if (best) onSelect(best.id);
  };
  const key = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (!step || !byDate.length) return;
    event.preventDefault();
    const at = byDate.findIndex((p) => p.id === selected);
    onSelect(byDate[Math.max(0, Math.min(byDate.length - 1, at === -1 ? (step > 0 ? 0 : byDate.length - 1) : at + step))]!.id);
  };
  const ticks = [0, 1, 2, 3].map((i) => from + ((to - from) * i) / 3);
  const toMonth = (t: number) => new Date(t).toISOString().slice(0, 7);
  return (
    <div tabIndex={0} role="group" aria-label={label} aria-describedby={hint} onKeyDown={key} className="rounded-md outline-offset-2 focus-visible:outline-2 focus-visible:outline-primary">
      <span id={hint} className="sr-only">Use the left and right arrow keys to move between sales. The sales are listed in the table below.</span>
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true" className="block h-auto w-full touch-pan-y select-none" onPointerDown={nearest}>
        {scale.ticks.map((tick) => (
          <g key={tick}>
            <line x1={M.left} x2={W - M.right} y1={y(tick)} y2={y(tick)} className="stroke-border" strokeWidth={1} />
            <text x={M.left - 6} y={y(tick)} textAnchor="end" dominantBaseline="middle" className="fill-muted-foreground text-[10px]">{compactPounds(tick)}</text>
          </g>
        ))}
        {ticks.map((t, i) => <text key={i} x={x(t)} y={H - 6} textAnchor={i === 0 ? 'start' : i === 3 ? 'end' : 'middle'} className="fill-muted-foreground text-[10px]">{shortMonth(toMonth(t))}</text>)}
        {median !== null && (
          <g>
            <line x1={M.left} x2={W - M.right} y1={y(median)} y2={y(median)} className="stroke-muted-foreground" strokeWidth={1} />
          </g>
        )}
        {points.map((p) => (p.id === selected ? null : p.value > scale.max
          ? <circle key={p.id} cx={x(p.x)} cy={y(p.value)} r={4} className="fill-background stroke-primary" strokeWidth={1.5} />
          : <circle key={p.id} cx={x(p.x)} cy={y(p.value)} r={4} className="fill-primary stroke-background" strokeWidth={2} fillOpacity={0.8} />))}
        {points.filter((p) => p.id === selected).map((p) => (
          <g key={p.id}>
            <circle cx={x(p.x)} cy={y(p.value)} r={9} className="fill-primary" fillOpacity={0.2} />
            <circle cx={x(p.x)} cy={y(p.value)} r={5} className="fill-primary stroke-background" strokeWidth={2} />
          </g>
        ))}
      </svg>
      {(median !== null || clipped > 0) && (
        <p className="mt-1 text-xs text-muted-foreground">
          {median !== null && <span className="mr-3 inline-flex items-center gap-1.5"><span aria-hidden="true" className="inline-block h-px w-4 bg-muted-foreground" />Typical price, {compactPounds(median)}</span>}
          {clipped > 0 && <span className="inline-flex items-center gap-1.5"><span aria-hidden="true" className="inline-block size-2.5 rounded-full border border-primary" />{clipped === 1 ? 'A sale' : `${clipped} sales`} above {compactPounds(scale.max)}, drawn at the top</span>}
        </p>
      )}
    </div>
  );
}
