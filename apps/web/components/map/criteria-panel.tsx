'use client';

import {
  formatDistanceKm, formatDistanceM, IMPORTANCE_LABELS, metrics, nearestChoice, NEAR_CHOICES, normaliseTypes, PROFILE_IDS, profileCriteria, SCORE_IDS, SCORE_LABEL, STATION_CHOICES, typesName, type Units,
  type Criteria, type HouseType, type Importance, type Place, type ProfileId, type ScoreId,
} from '@app/shared';
import { useId, useState, type ReactNode } from 'react';
import { FeatureGate } from '@/components/feature-gate';
import { HouseTypes } from '@/components/map/house-types';
import { InfoTip } from '@/components/map/info-tip';
import { SearchBox } from '@/components/map/search-box';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/analytics';
import { useUnits } from '@/lib/units';
import { parseMoney, rangeText } from '@/lib/money';

const segment = (on: boolean) => `min-h-11 flex-1 rounded-xl px-2 text-sm font-bold ${on ? 'bg-primary text-primary-foreground' : 'text-foreground'}`;

/** A set of choices that works as one control: radio buttons drawn as a segmented bar. */
function Segmented<T extends string | number>({ label, value, options, onChange }: {
  label: string;
  value: T | undefined;
  options: readonly { value: T | undefined; text: string; aria?: string }[];
  onChange: (value: T | undefined) => void;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{label}</legend>
      <div className="flex gap-1 rounded-2xl bg-muted p-1">
        {options.map((option) => (
          <label key={String(option.value ?? 'any')} className={`relative flex cursor-pointer items-center justify-center text-center has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary ${segment(value === option.value)}`}>
            <input type="radio" name={name} className="sr-only" aria-label={option.aria} checked={value === option.value} onChange={() => onChange(option.value)} />
            {option.text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

const PRICE_HELP = 'The middle price homes in the area sold for over the last two years, for the types of home you pick. Enter a range such as 650k to 700k, or leave one end empty. Areas with too few sales can’t be checked, so they’re greyed out.';
const HELP = {
  profile: 'A starting set of priorities. Pick the one nearest to you, then change anything.',
  flood: 'Where the Environment Agency says a river or the sea could flood the area. “No high risk” leaves out the areas most likely to flood (about a 1 in 100 chance each year, or more). “Lowest risk only” also leaves out medium risk. It describes the area, not any one property. Rain flooding is separate.',
  surface: 'Where heavy rain can collect on streets and ground, even with no river nearby, because drains and the ground can’t cope. An area is marked where more than a tenth of it is affected. It describes the area, not any one property.',
  station: 'How far the middle of the area’s people is from the nearest rail, tube or tram stop, in a straight line.',
  conservation: 'Areas with a conservation area covering more than a tenth of them. They have extra rules about changing the outside of buildings.',
  places: 'Work, family, a school: only areas whose centre is within the distance you choose, in a straight line, are kept. It’s not a journey time.',
  compare: 'Comparing within a region spreads out the colours where, say, nearly all of London scores well for transport. Each area is ranked among the areas in its own region.',
} as const;

type TileId = 'price' | 'flood' | 'surface' | 'station' | 'conservation' | 'places';

/** One must-have: a small tile that shows its choice, and opens to the controls when pressed. */
function Tile({ title, value, active, open, onToggle, help, controls }: {
  title: string; value: string; active: boolean; open: boolean; onToggle: () => void; help: string; controls: string;
}) {
  return (
    <div className={`relative rounded-2xl border-2 ${open ? 'border-primary' : active ? 'border-primary bg-accent' : 'border-border bg-card'}`}>
      <button type="button" aria-expanded={open} aria-controls={controls} onClick={onToggle}
        className="flex min-h-16 w-full flex-col items-start justify-center rounded-2xl px-3 py-2 pr-11 text-left focus-visible:outline-2 focus-visible:outline-primary">
        <span className="text-xs text-muted-foreground">{title}</span>
        <span className="text-sm font-extrabold">{value}</span>
      </button>
      <span className="absolute top-0 right-0"><InfoTip title={title}>{help}</InfoTip></span>
    </div>
  );
}

const CUSTOM = -1;
const METRES_PER_UNIT = { metric: 1000, imperial: 1609.344 } as const;

/** How far from a station: a few set distances, or "Custom" to type one. In miles the unit sits beside the bar, so each choice is one short number. */
function StationChoice({ value, units, onChange }: { value: number | undefined; units: Units; onChange: (metres: number | undefined) => void }) {
  const presets = STATION_CHOICES[units];
  const near = value === undefined ? undefined : nearestChoice(presets, value);
  const [asked, setAsked] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const custom = asked || (near !== undefined && !presets.includes(near));
  const word = units === 'imperial' ? 'miles' : 'km';
  const shown = (m: number) => formatDistanceM(m, units);
  const current = value === undefined ? '' : String(+(value / METRES_PER_UNIT[units]).toFixed(2));

  function type(text: string) {
    if (text.trim() === '') return setProblem(null);
    const n = Number(text.replace(',', '.'));
    if (!Number.isFinite(n) || n <= 0 || n > 50) return setProblem(`Enter a distance between 0.1 and 50 ${word}.`);
    setProblem(null);
    onChange(Math.round(n * METRES_PER_UNIT[units]));
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <Segmented<number> label="Distance to a station" value={custom ? CUSTOM : near}
            onChange={(v) => { setProblem(null); setAsked(v === CUSTOM); if (v !== CUSTOM) onChange(v); }}
            options={[
              { value: undefined, text: 'Any' },
              ...presets.map((m) => ({ value: m, text: units === 'imperial' ? shown(m).replace(/ miles?$/, '') : shown(m), aria: shown(m) })),
              { value: CUSTOM, text: 'Custom' },
            ]} />
        </div>
        {units === 'imperial' && <span className="text-sm font-bold" aria-hidden="true">miles</span>}
      </div>
      {custom && (
        <label className="flex flex-col gap-1 text-sm font-bold">
          Furthest distance to a station, in {word}
          <input key={units} type="text" inputMode="decimal" autoComplete="off" defaultValue={current} placeholder={units === 'imperial' ? 'for example 0.75' : 'for example 1.2'}
            onChange={(e) => type(e.target.value)} aria-describedby="station-problem"
            className="min-h-11 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal" />
        </label>
      )}
      <p id="station-problem" role="status" className="text-sm text-danger empty:hidden">{problem}</p>
    </div>
  );
}

function PriceRange({ criteria, onChange, types, setTypes }: { criteria: Criteria; onChange: (c: Criteria) => void; types: HouseType[]; setTypes: (t: HouseType[]) => void }) {
  const f = criteria.filters;
  const [problem, setProblem] = useState<string | null>(null);

  function commit(form: HTMLFormElement) {
    const data = new FormData(form);
    const read = (name: string) => {
      const text = String(data.get(name) ?? '').trim();
      return text === '' ? { empty: true as const } : { value: parseMoney(text) };
    };
    const min = read('min');
    const max = read('max');
    if (('value' in min && min.value === null) || ('value' in max && max.value === null)) return setProblem('Enter a price such as 650k or £650,000.');
    const lo = 'value' in min ? min.value! : undefined;
    const hi = 'value' in max ? max.value! : undefined;
    if (lo !== undefined && hi !== undefined && lo > hi) return setProblem('“From” can’t be higher than “To”.');
    setProblem(null);
    const next = { ...f };
    if (lo === undefined && hi === undefined) delete next.price;
    else next.price = { types, ...(lo !== undefined && { min: lo }), ...(hi !== undefined && { max: hi }) };
    onChange({ ...criteria, filters: next });
  }
  const field = (name: 'min' | 'max', label: string, current: number | undefined, placeholder: string) => (
    <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm font-bold">
      {label}
      <input name={name} type="text" inputMode="decimal" autoComplete="off" placeholder={placeholder} defaultValue={current === undefined ? '' : `£${current.toLocaleString('en-GB')}`}
        key={`${name}${current ?? ''}`} aria-describedby="price-problem"
        className="min-h-11 w-full rounded-xl border border-border bg-card px-3 text-sm font-normal" />
    </label>
  );
  return (
    <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); commit(e.currentTarget); }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) commit(e.currentTarget); }}>
      <HouseTypes chosen={types} onChange={(next) => { setTypes(next); if (f.price) onChange({ ...criteria, filters: { ...f, price: { ...f.price, types: next } } }); }} />
      <div className="flex gap-2">
        {field('min', 'From', f.price?.min, 'No minimum')}
        {field('max', 'To', f.price?.max, 'No maximum')}
      </div>
      <p id="price-problem" role="status" className="text-xs text-danger empty:hidden">{problem}</p>
      <p className="text-xs text-muted-foreground">{PRICE_HELP}</p>
      <button type="submit" className="sr-only">Apply price range</button>
    </form>
  );
}

interface Props {
  criteria: Criteria;
  onChange: (criteria: Criteria) => void;
  /** Areas in view that count as matches, for the button at the bottom. */
  matching: number | null;
  onShowMatches: () => void;
  /** Called when the visitor picks a place to add: where it is is needed to draw it. */
  onPinAdded?: (place: Place) => void;
  /** Asks the page to let the visitor tap the map to put a pin down. Without it, only searching is offered. */
  onPlacePin?: () => void;
  /** How many places the visitor's plan allows. */
  maxPins: number;
}

/** What matters to you (§6.2): a starting profile, must-haves that grey areas out, and how much each score matters. */
export function CriteriaPanel({ criteria, onChange, matching, onShowMatches, onPinAdded, onPlacePin, maxPins }: Props) {
  const units = useUnits();
  const [open, setOpen] = useState<TileId | null>(null);
  const [adding, setAdding] = useState(false);
  // The types are kept here until there's a price to go with them.
  const [draftTypes, setDraftTypes] = useState<HouseType[]>(() => normaliseTypes([]));
  const f = criteria.filters;
  const setFilters = (change: Partial<Criteria['filters']>) => onChange({ ...criteria, filters: { ...f, ...change } });
  const toggle = (id: TileId) => setOpen((now) => (now === id ? null : id));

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
  const types = f.price ? normaliseTypes(f.price.types) : draftTypes;
  const nearChoices = NEAR_CHOICES[units].filter((km) => km <= metrics.criteria.near_places_max_km);

  const summary: Record<TileId, string> = {
    price: f.price ? `${f.price.types.length === 4 ? '' : `${typesName(f.price.types)}, `}${rangeText(f.price.min, f.price.max)}` : 'Any price',
    flood: f.maxFloodZone === undefined ? 'Any' : f.maxFloodZone === 1 ? 'Lowest risk only' : 'No high risk',
    surface: f.maxSurfaceWaterRisk === undefined ? 'Any' : f.maxSurfaceWaterRisk === 2 ? 'No high risk' : 'Low risk or none',
    station: f.maxStationDistanceM === undefined ? 'Any distance' : `Within ${formatDistanceM(f.maxStationDistanceM, units)}`,
    conservation: f.excludeConservationAreas ? 'Left out' : 'Included',
    places: f.pins.length === 0 ? 'None added' : f.pins.length === 1 ? `${f.pins[0]!.label}, ${formatDistanceKm(f.pins[0]!.maxKm, units)}` : `${f.pins.length} places`,
  };
  const active: Record<TileId, boolean> = {
    price: !!f.price, flood: f.maxFloodZone !== undefined, surface: f.maxSurfaceWaterRisk !== undefined, station: f.maxStationDistanceM !== undefined,
    conservation: !!f.excludeConservationAreas, places: f.pins.length > 0,
  };
  const names: Record<TileId, string> = { price: 'Budget', flood: 'River and sea flooding', surface: 'Surface water', station: 'Station', conservation: 'Conservation areas', places: 'Places you care about' };
  const tile = (id: TileId) => (
    <Tile key={id} title={names[id]} value={summary[id]} active={active[id]} open={open === id} onToggle={() => toggle(id)} controls={`editor-${id}`}
      help={{ price: PRICE_HELP, flood: HELP.flood, surface: HELP.surface, station: HELP.station, conservation: HELP.conservation, places: HELP.places }[id]} />
  );

  const editor: Record<TileId, ReactNode> = {
    price: <PriceRange criteria={criteria} onChange={onChange} types={types} setTypes={setDraftTypes} />,
    flood: (
      <Segmented label="River and sea flooding" value={f.maxFloodZone} onChange={(v) => setFilters({ maxFloodZone: v })}
        options={[{ value: undefined, text: 'Any' }, { value: 2, text: 'No high risk' }, { value: 1, text: 'Lowest risk only' }]} />
    ),
    surface: (
      <Segmented label="Surface water risk" value={f.maxSurfaceWaterRisk} onChange={(v) => setFilters({ maxSurfaceWaterRisk: v })}
        options={[{ value: undefined, text: 'Any' }, { value: 2, text: 'No high risk' }, { value: 1, text: 'Low risk or none' }]} />
    ),
    station: (
      <StationChoice value={f.maxStationDistanceM} units={units} onChange={(v) => setFilters({ maxStationDistanceM: v })} />
    ),
    conservation: (
      <label className="flex min-h-11 items-center gap-3 text-sm font-bold">
        <input type="checkbox" checked={!!f.excludeConservationAreas} onChange={(e) => setFilters({ excludeConservationAreas: e.target.checked || undefined })} />
        Leave out areas that are mostly in one
      </label>
    ),
    places: (
      <FeatureGate feature="near_places">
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
                <select value={nearestChoice(nearChoices, pin.maxKm)} onChange={(e) => setPin(i, Number(e.target.value))} className="min-h-11 rounded-xl border border-border bg-card px-3 font-bold" aria-label={`Furthest from ${pin.label}`}>
                  {(nearChoices.includes(nearestChoice(nearChoices, pin.maxKm)) ? nearChoices : [...nearChoices, pin.maxKm].sort((a, b) => a - b)).map((km) => <option key={km} value={km}>{formatDistanceKm(km, units)}</option>)}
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
          <div className="flex flex-col gap-2">
            <button type="button" onClick={() => setAdding(true)} className="min-h-11 w-full rounded-2xl border border-dashed border-primary px-3 text-sm font-bold text-primary">
              Add a place you care about ({maxPins - f.pins.length} left)
            </button>
            {onPlacePin && (
              <button type="button" onClick={onPlacePin} className="min-h-11 w-full rounded-2xl border border-dashed border-primary px-3 text-sm font-bold text-primary">
                Or tap the map to drop a pin
              </button>
            )}
          </div>
        ) : null}
      </FeatureGate>
    ),
  };

  return (
    <div className="flex flex-col gap-5">
      <FeatureGate feature="starting_profiles">
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label htmlFor="profile" className="text-sm font-bold text-muted-foreground">Starting point</label>
            <InfoTip title="Starting point">{HELP.profile}</InfoTip>
          </div>
          <select id="profile" value={criteria.profile} onChange={(e) => chooseProfile(e.target.value as ProfileId | 'custom')}
            className="min-h-11 w-full rounded-full border border-primary bg-card pl-4 text-sm font-bold">
            {PROFILE_IDS.map((id) => <option key={id} value={id}>{metrics.profiles[id].label}: {metrics.profiles[id].description}</option>)}
            <option value="custom">My own</option>
          </select>
        </div>
      </FeatureGate>

      <section aria-labelledby="must-have" className="flex flex-col gap-2">
        <h2 id="must-have" className="text-base font-extrabold">Must have</h2>
        <p className="-mt-1 text-xs text-muted-foreground">Press one to change it. An area that doesn’t pass is greyed out on the map. Nothing is ruled out until you choose.</p>
        <div className="grid grid-cols-2 gap-2">{(['price', 'flood', 'surface', 'station', 'conservation', 'places'] as const).map(tile)}</div>
        {open && (
          <div id={`editor-${open}`} role="group" aria-label={names[open]} className="flex flex-col gap-3 rounded-2xl border-2 border-primary bg-card p-3">
            <h3 className="text-sm font-extrabold">{names[open]}</h3>
            {editor[open]}
            <Button variant="soft" onClick={() => setOpen(null)}>Done</Button>
          </div>
        )}
      </section>

      <section aria-labelledby="how-much" className="flex flex-col gap-3">
        <h2 id="how-much" className="text-base font-extrabold">How much each matters</h2>
        <p className="-mt-2 text-xs text-muted-foreground">An area counts as a match when it passes your must-haves and its overall match is at least {metrics.criteria.min_match}%. If nothing matters yet, every area that passes your must-haves counts.</p>
        {SCORE_IDS.map((id) => (
          <div key={id}>
            <div className="mb-1 flex items-center justify-between">
              <p className="text-sm font-bold">{SCORE_LABEL[id]}</p>
              <InfoTip title={SCORE_LABEL[id]}>{metrics.metrics[id].description}</InfoTip>
            </div>
            <Segmented label={`How much ${SCORE_LABEL[id]} matters`} value={criteria.weights[id]} onChange={(v) => setWeight(id, (v ?? 0) as Importance)}
              options={IMPORTANCE_LABELS.map((text, value) => ({ value: value as Importance, text }))} />
          </div>
        ))}
      </section>

      <FeatureGate feature="compare_within">
        <section aria-labelledby="compare">
          <div className="mb-1 flex items-center justify-between">
            <h2 id="compare" className="text-base font-extrabold">Compare</h2>
            <InfoTip title="Compare">{HELP.compare}</InfoTip>
          </div>
          <Segmented label="Compare areas within" value={criteria.compare} onChange={(v) => { onChange({ ...criteria, compare: v ?? 'england' }); void track('compare_within_toggled', { to: v ?? 'england' }); }}
            options={[{ value: 'england', text: 'With all England' }, { value: 'region', text: 'Within my region' }]} />
        </section>
      </FeatureGate>

      {/* Stays at the foot of the panel, with room above and below it and a soft edge so the settings behind don't run into it. */}
      <div className="sticky bottom-0 -mx-4 -mb-4 bg-background px-4 pt-3 pb-5 shadow-[0_-10px_12px_-8px_rgba(0,0,0,0.18)]">
        <Button variant="strong" onClick={onShowMatches} className="w-full">{matching === null ? 'See matching areas' : `See ${matching.toLocaleString('en-GB')} matching ${matching === 1 ? 'area' : 'areas'}`}</Button>
      </div>
    </div>
  );
}
