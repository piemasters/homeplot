'use client';

import { HOUSE_TYPES, metrics, normaliseTypes, type HouseType } from '@app/shared';
import { useId, type ReactNode } from 'react';
import { MAX_OVERLAYS, OVERLAYS, type OverlayId, type Shading } from '@/lib/map-style';

const COMING = [
  { label: 'Recorded crime', note: 'Coming soon' },
  { label: 'Schools', note: 'Coming soon' },
  { label: 'Stations and stops', note: 'Coming soon' },
  { label: 'Conservation areas', note: 'Coming soon' },
  { label: 'Planning applications', note: 'Planned' },
];

const TYPE_LABEL = metrics.prices.property_types;
const chip = (on: boolean) => `min-h-11 rounded-full border px-4 text-sm font-bold ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-white'}`;

/** Switches for the types of home in the price shading. At least one stays on; "All" switches on all four. */
function HouseTypes({ chosen, onChange }: { chosen: readonly HouseType[]; onChange: (types: HouseType[]) => void }) {
  const all = chosen.length === HOUSE_TYPES.length;
  return (
    <div role="group" aria-label="Types of home" className="ml-1 flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={all} onClick={() => onChange([...HOUSE_TYPES])} className={chip(all)}>All</button>
        {HOUSE_TYPES.map((type) => {
          const on = chosen.includes(type);
          const lastOne = on && chosen.length === 1;
          return (
            <button key={type} type="button" aria-pressed={on} aria-disabled={lastOne || undefined} className={chip(on)}
              onClick={() => { if (!lastOne) onChange(normaliseTypes(on ? chosen.filter((t) => t !== type) : [...chosen, type])); }}>
              {type === 'F' ? 'Flats' : TYPE_LABEL[type]}
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">Switch types on or off to see, say, detached and semi-detached together, or all types. The price is the middle of all those sales together.</p>
    </div>
  );
}

const DESCRIPTION: Record<OverlayId, string> = {
  flood: 'Where the Environment Agency says a river or the sea could flood. Zone 3 is the highest chance: at least 1 in 100 each year from a river, or 1 in 200 from the sea. Zone 2 is lower. Rain isn’t included. Drawn as blue stripes.',
  surface_water: 'Where heavy rain can collect on streets and ground, even with no river nearby, because drains and the ground can’t cope. Shown where the chance is at least 1 in 100 in any year (medium or high). Drawn as a teal tint.',
};

const card = 'rounded-2xl border border-border bg-white has-[:checked]:border-primary has-[:checked]:bg-accent';

/** One choice with a plain-English description under it, tied to the input so a screen reader reads both. */
function Choice({ type, name, checked, disabled, onChange, title, children }: {
  type: 'radio' | 'checkbox';
  name?: string;
  checked: boolean;
  disabled?: boolean;
  onChange: () => void;
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <div className={`${card} ${disabled ? 'opacity-60' : ''}`}>
      <label className="flex min-h-11 items-center gap-3 px-3 text-sm font-bold">
        <input type={type} name={name} checked={checked} disabled={disabled} onChange={onChange} aria-describedby={id} />
        {title}
      </label>
      <p id={id} className="px-3 pb-2 pl-9 text-xs leading-snug text-muted-foreground">{children}</p>
    </div>
  );
}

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
        <Choice type="radio" name="shading" title="Green space score" checked={shading.kind === 'greenspace'} onChange={() => onShading({ kind: 'greenspace' })}>
          How much public green space is close by, and how near the closest park is, from 0 to 100 compared with all of England.
        </Choice>
        <Choice type="radio" name="shading" title="Median house price" checked={shading.kind === 'price'}
          onChange={() => onShading({ kind: 'price', types: shading.kind === 'price' ? shading.types : [...HOUSE_TYPES] })}>
          The middle price homes sold for in the last 24 months, for the types of home you choose below.
        </Choice>
        {shading.kind === 'price' && <HouseTypes chosen={shading.types} onChange={(types) => onShading({ kind: 'price', types })} />}
        <Choice type="radio" name="shading" title="No colour" checked={shading.kind === 'none'} onChange={() => onShading({ kind: 'none' })}>
          Just the streets, with anything you switch on below.
        </Choice>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-base font-extrabold">Show on top</legend>
        <p className="text-sm text-muted-foreground">Up to {MAX_OVERLAYS} at once.</p>
        {(Object.keys(OVERLAYS) as OverlayId[]).map((id) => {
          const on = overlays.includes(id);
          return (
            <Choice key={id} type="checkbox" title={OVERLAYS[id].label} checked={on} disabled={!on && full}
              onChange={() => onOverlays(on ? overlays.filter((o) => o !== id) : [...overlays, id])}>
              {DESCRIPTION[id]}
            </Choice>
          );
        })}
        <p className="text-xs text-muted-foreground">Both describe an area, not any one property. An area is marked where more than a tenth of it is affected. Many places have one and not the other.</p>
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
