'use client';

import { HOUSE_TYPES } from '@app/shared';
import { typeName } from '@/components/map/legend';
import { MAX_OVERLAYS, OVERLAYS, type OverlayId, type Shading } from '@/lib/map-style';

const COMING = [
  { label: 'Recorded crime', note: 'Coming soon' },
  { label: 'Schools', note: 'Coming soon' },
  { label: 'Stations and stops', note: 'Coming soon' },
  { label: 'Conservation areas', note: 'Coming soon' },
  { label: 'Planning applications', note: 'Planned' },
];

const radio = 'flex min-h-11 items-center gap-3 rounded-2xl border border-border bg-white px-3 text-sm font-bold has-[:checked]:border-primary has-[:checked]:bg-accent';

interface Props {
  shading: Shading;
  onShading: (shading: Shading) => void;
  overlays: readonly OverlayId[];
  onOverlays: (overlays: OverlayId[]) => void;
}

/** One shading, and up to three layers on top (§6.6). */
export function LayerPanel({ shading, onShading, overlays, onOverlays }: Props) {
  const full = overlays.length >= MAX_OVERLAYS;
  return (
    <div className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-base font-extrabold">Colour the map by</legend>
        <label className={radio}>
          <input type="radio" name="shading" checked={shading.kind === 'greenspace'} onChange={() => onShading({ kind: 'greenspace' })} />
          Green space score
        </label>
        <label className={radio}>
          <input type="radio" name="shading" checked={shading.kind === 'price'} onChange={() => onShading({ kind: 'price', type: shading.kind === 'price' ? shading.type : 'T' })} />
          Median house price
        </label>
        {shading.kind === 'price' && (
          <div role="group" aria-label="House type" className="ml-1 flex flex-wrap gap-2">
            {HOUSE_TYPES.map((type) => (
              <button key={type} type="button" aria-pressed={shading.type === type} onClick={() => onShading({ kind: 'price', type })}
                className={`min-h-11 rounded-full border px-4 text-sm font-bold ${shading.type === type ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-white'}`}>
                {typeName(type)[0]!.toUpperCase() + typeName(type).slice(1)}
              </button>
            ))}
          </div>
        )}
        <label className={radio}>
          <input type="radio" name="shading" checked={shading.kind === 'none'} onChange={() => onShading({ kind: 'none' })} />
          No colour
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-base font-extrabold">Show on top</legend>
        <p className="text-sm text-muted-foreground">Up to {MAX_OVERLAYS} at once.</p>
        {(Object.keys(OVERLAYS) as OverlayId[]).map((id) => {
          const on = overlays.includes(id);
          return (
            <label key={id} className={`${radio} ${!on && full ? 'opacity-60' : ''}`}>
              <input type="checkbox" checked={on} disabled={!on && full}
                onChange={() => onOverlays(on ? overlays.filter((o) => o !== id) : [...overlays, id])} />
              {OVERLAYS[id].label}
            </label>
          );
        })}
        <p className="text-xs text-muted-foreground">Flood and surface-water figures describe an area, not any one property.</p>
      </fieldset>

      <section aria-label="Layers on the way">
        <h2 className="mb-2 text-base font-extrabold">On the way</h2>
        <ul className="flex flex-col gap-2">
          {COMING.map(({ label, note }) => (
            <li key={label} className="flex min-h-11 items-center justify-between rounded-2xl border border-dashed border-border px-3 text-sm text-muted-foreground">
              {label}
              <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-bold">{note}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
