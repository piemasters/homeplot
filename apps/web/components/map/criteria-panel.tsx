'use client';

import {
  IMPORTANCE_LABELS, metrics, normaliseTypes, PROFILE_IDS, profileCriteria, SCORE_IDS, SCORE_LABEL, STATION_OPTIONS,
  type Criteria, type HouseType, type Importance, type Place, type ProfileId, type ScoreId,
} from '@app/shared';
import { useId, useState, type ReactNode } from 'react';
import { HouseTypes } from '@/components/map/house-types';
import { SearchBox } from '@/components/map/search-box';
import { FeatureGate } from '@/components/feature-gate';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/analytics';

const segment = (on: boolean) => `min-h-11 flex-1 rounded-xl px-2 text-sm font-bold ${on ? 'bg-primary text-primary-foreground' : 'text-foreground'}`;
const tile = 'flex flex-col gap-2 rounded-2xl border border-border bg-white p-3';

/** A set of choices that works as one control: radio buttons drawn as a segmented bar. */
function Segmented<T extends string | number>({ label, value, options, onChange }: {
  label: string;
  value: T | undefined;
  options: readonly { value: T | undefined; text: string }[];
  onChange: (value: T | undefined) => void;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{label}</legend>
      <div className="flex gap-1 rounded-2xl bg-muted p-1">
        {options.map((option) => (
          <label key={String(option.value ?? 'any')} className={`relative flex cursor-pointer items-center justify-center text-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary ${segment(value === option.value)} flex-1`}>
            <input type="radio" name={name} className="sr-only" checked={value === option.value} onChange={() => onChange(option.value)} />
            {option.text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Must({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={tile}>
      <h3 className="text-sm font-extrabold">{title}</h3>
      {children}
    </section>
  );
}

const PRICE_STEPS = [200_000, 300_000, 400_000, 500_000, 600_000, 750_000, 1_000_000, 1_500_000, 2_000_000];
const money = (n: number) => (n >= 1_000_000 ? `£${+(n / 1_000_000).toFixed(2)}m` : `£${n / 1000}k`);
const distance = (m: number) => (m >= 1000 ? `${m / 1000} km` : `${m} m`);

interface Props {
  criteria: Criteria;
  onChange: (criteria: Criteria) => void;
  /** Areas in view that pass every filter, for the button at the bottom. */
  matching: number | null;
  onShowMatches: () => void;
  /** Called when the visitor picks a place to add: where it is is needed to draw it. */
  onPinAdded?: (place: Place) => void;
  /** How many places the visitor's plan allows. */
  maxPins: number;
}

/** What matters to you (§6.2): a starting profile, must-haves that grey areas out, and how much each score matters. */
export function CriteriaPanel({ criteria, onChange, matching, onShowMatches, onPinAdded, maxPins }: Props) {
  const [adding, setAdding] = useState(false);
  // The types are kept here until there's a price to go with them.
  const [draftTypes, setDraftTypes] = useState<HouseType[]>(() => normaliseTypes([]));
  const f = criteria.filters;
  const setFilters = (change: Partial<Criteria['filters']>) => onChange({ ...criteria, filters: { ...f, ...change } });

  function chooseProfile(id: ProfileId | 'custom') {
    if (id === 'custom') return onChange({ ...criteria, profile: 'custom' });
    void track('profile_chosen', { profile_id: id });
    onChange({ ...criteria, profile: id, weights: profileCriteria(id).weights });
  }
  const setWeight = (id: ScoreId, value: Importance) => onChange({ ...criteria, profile: 'custom', weights: { ...criteria.weights, [id]: value } });

  function addPin(place: Place) {
    setAdding(false);
    const label = place.label.split(',')[0]!.slice(0, 40);
    const pin = { label, lat: place.lat, lng: place.lng, maxKm: 5 };
    onChange({ ...criteria, filters: { ...f, pins: [...f.pins, pin].slice(0, maxPins) } });
    void track('pin_added', { pins_count: f.pins.length + 1, max_km: 5 });
    onPinAdded?.(place);
  }
  const setPin = (index: number, maxKm: number) => setFilters({ pins: f.pins.map((pin, i) => (i === index ? { ...pin, maxKm } : pin)) });
  const types = f.maxPrice ? normaliseTypes(f.maxPrice.types) : draftTypes;

  return (
    <div className="flex flex-col gap-5">
      <FeatureGate feature="starting_profiles">
      <div>
        <label htmlFor="profile" className="mb-1 block text-sm font-bold text-muted-foreground">Starting point</label>
        <select id="profile" value={criteria.profile} onChange={(e) => chooseProfile(e.target.value as ProfileId | 'custom')}
          className="min-h-11 w-full rounded-full border border-primary bg-white px-4 text-sm font-bold">
          {PROFILE_IDS.map((id) => <option key={id} value={id}>{metrics.profiles[id].label}: {metrics.profiles[id].description}</option>)}
          <option value="custom">My own</option>
        </select>
      </div>
      </FeatureGate>

      <section aria-labelledby="must-have" className="flex flex-col gap-2">
        <h2 id="must-have" className="text-base font-extrabold">Must have</h2>
        <p className="-mt-1 text-xs text-muted-foreground">An area that doesn’t pass is striped grey on the map. Nothing is ruled out until you choose.</p>

        <Must title="Budget">
          <HouseTypes chosen={types} onChange={(next) => { setDraftTypes(next); if (f.maxPrice) setFilters({ maxPrice: { ...f.maxPrice, types: next } }); }} />
          <label className="flex items-center gap-2 text-sm">
            <span className="font-bold">Up to</span>
            <select value={f.maxPrice?.price ?? ''} aria-label="Most to pay, for the middle price of the types of home chosen above"
              onChange={(e) => setFilters(e.target.value ? { maxPrice: { types, price: Number(e.target.value) } } : { maxPrice: undefined })}
              className="min-h-11 flex-1 rounded-xl border border-border bg-white px-3 text-sm font-bold">
              <option value="">Any price</option>
              {PRICE_STEPS.map((p) => <option key={p} value={p}>{money(p)}</option>)}
              {f.maxPrice && !PRICE_STEPS.includes(f.maxPrice.price) && <option value={f.maxPrice.price}>{money(f.maxPrice.price)}</option>}
            </select>
          </label>
          <p className="text-xs text-muted-foreground">The middle price of recent sales in the area, for the types you switch on. Areas with too few sales can’t be checked, so they’re greyed out.</p>
        </Must>

        <Must title="River and sea flooding">
          <Segmented label="River and sea flooding" value={f.maxFloodZone} onChange={(v) => setFilters(v === undefined ? { maxFloodZone: undefined } : { maxFloodZone: v })}
            options={[{ value: undefined, text: 'Any' }, { value: 2, text: 'Not zone 3' }, { value: 1, text: 'Zone 1 only' }]} />
        </Must>

        <Must title="Surface water (heavy rain)">
          <Segmented label="Surface water risk" value={f.maxSurfaceWaterRisk} onChange={(v) => setFilters(v === undefined ? { maxSurfaceWaterRisk: undefined } : { maxSurfaceWaterRisk: v })}
            options={[{ value: undefined, text: 'Any' }, { value: 2, text: 'Not high' }, { value: 1, text: 'Low or none' }]} />
        </Must>

        <Must title="Station">
          <Segmented label="Distance to a station" value={f.maxStationDistanceM} onChange={(v) => setFilters(v === undefined ? { maxStationDistanceM: undefined } : { maxStationDistanceM: v })}
            options={[{ value: undefined, text: 'Any' }, ...STATION_OPTIONS.slice(0, 3).map((m) => ({ value: m, text: distance(m) }))]} />
          <p className="text-xs text-muted-foreground">In a straight line, to a rail, tube or tram stop.</p>
        </Must>

        <Must title="Conservation areas">
          <label className="flex min-h-11 items-center gap-3 text-sm font-bold">
            <input type="checkbox" checked={!!f.excludeConservationAreas} onChange={(e) => setFilters({ excludeConservationAreas: e.target.checked || undefined })} />
            Leave out areas that are mostly in one
          </label>
        </Must>

        <FeatureGate feature="near_places">
        <Must title="Places you care about">
          {f.pins.length === 0 && !adding && <p className="text-xs text-muted-foreground">Work, family, a school: only areas within the distance you choose are kept. It’s a straight line, not a journey time.</p>}
          <ul className="flex flex-col gap-2">
            {f.pins.map((pin, i) => (
              <li key={`${pin.label}${i}`} className="flex flex-col gap-1 rounded-xl bg-muted p-2 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <strong className="min-w-0 flex-1 truncate">{pin.label}</strong>
                  <button type="button" className="min-h-11 rounded-full px-3 text-sm font-bold text-primary underline"
                    onClick={() => setFilters({ pins: f.pins.filter((_, j) => j !== i) })}>Remove<span className="sr-only"> {pin.label}</span></button>
                </div>
                <label className="flex items-center gap-2">
                  Within
                  <select value={pin.maxKm} onChange={(e) => setPin(i, Number(e.target.value))} className="min-h-11 rounded-xl border border-border bg-white px-3 font-bold" aria-label={`Furthest from ${pin.label}`}>
                    {[1, 2, 3, 5, 8, 10, 15, 25].filter((km) => km <= metrics.criteria.near_places_max_km).map((km) => <option key={km} value={km}>{km} km</option>)}
                  </select>
                </label>
              </li>
            ))}
          </ul>
          {adding ? (
            <div className="flex flex-col gap-2">
              <SearchBox onPick={addPin} />
              <Button variant="soft" onClick={() => setAdding(false)}>Cancel</Button>
            </div>
          ) : f.pins.length < maxPins ? (
            <button type="button" onClick={() => setAdding(true)} className="min-h-11 rounded-2xl border border-dashed border-primary px-3 text-sm font-bold text-primary">
              Add a place you care about ({maxPins - f.pins.length} left)
            </button>
          ) : null}
        </Must>
        </FeatureGate>
      </section>

      <section aria-labelledby="how-much" className="flex flex-col gap-3">
        <h2 id="how-much" className="text-base font-extrabold">How much each matters</h2>
        {SCORE_IDS.map((id) => (
          <div key={id}>
            <p className="mb-1 text-sm font-bold">{SCORE_LABEL[id]}</p>
            <Segmented label={`How much ${SCORE_LABEL[id]} matters`} value={criteria.weights[id]} onChange={(v) => setWeight(id, (v ?? 0) as Importance)}
              options={IMPORTANCE_LABELS.map((text, value) => ({ value: value as Importance, text }))} />
          </div>
        ))}
      </section>

      <FeatureGate feature="compare_within">
      <section aria-labelledby="compare">
        <h2 id="compare" className="mb-1 text-base font-extrabold">Compare</h2>
        <Segmented label="Compare areas within" value={criteria.compare} onChange={(v) => { onChange({ ...criteria, compare: v ?? 'england' }); void track('compare_within_toggled', { to: v ?? 'england' }); }}
          options={[{ value: 'england', text: 'With all England' }, { value: 'region', text: 'Within my region' }]} />
        <p className="mt-1 text-xs text-muted-foreground">Comparing within a region spreads out the colours where, say, nearly all of London scores well for transport. Each area is ranked among the areas in its own region.</p>
      </section>
      </FeatureGate>

      <Button onClick={onShowMatches} className="sticky bottom-0">{matching === null ? 'See matching areas' : `See ${matching.toLocaleString('en-GB')} matching ${matching === 1 ? 'area' : 'areas'}`}</Button>
    </div>
  );
}
