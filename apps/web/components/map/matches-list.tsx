'use client';

import {
  formatDistanceKm, formatDistanceM, RADIUS_CHOICES, type Units,
  matchArea, priceBasis, priceFor, rank, SCORE_LABEL, strengths, normaliseTypes, typesName, distanceKm,
  type AreaFigures, type Criteria, type PaletteName, type Place,
} from '@app/shared';
import { useEffect, useMemo, useState } from 'react';
import { FeatureGate } from '@/components/feature-gate';
import { MatchBadge } from '@/components/map/match-badge';
import { SearchBox } from '@/components/map/search-box';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/analytics';
import { rangeText } from '@/lib/money';
import { MAX_NOTE, type Saved } from '@/lib/shortlist';
import { useUnits } from '@/lib/units';

const LIMIT = 20;
const pounds = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });
const names = (ids: readonly string[]) => ids.map((id) => SCORE_LABEL[id as keyof typeof SCORE_LABEL]).join(', ');
const tab = (on: boolean) => `min-h-11 flex-1 rounded-xl px-3 text-sm font-bold ${on ? 'bg-card shadow' : ''}`;

interface Props {
  /** The areas in view, and every area loaded so far (for "near a place"). */
  inView: readonly AreaFigures[];
  loaded: readonly AreaFigures[];
  criteria: Criteria;
  palette: PaletteName;
  selectedCode: string | null;
  saved: readonly Saved[];
  onOpen: (area: AreaFigures, rank: number | null) => void;
  onOpenSaved: (saved: Saved) => void;
  onRemoveSaved: (code: string) => void;
  onNote: (code: string, note: string) => void;
  onEditCriteria: () => void;
  onChipRemoved: (chip: string) => void;
}

/** The filters in force, as short labels the visitor can take off. */
function chips(criteria: Criteria, units: Units): { id: string; text: string }[] {
  const f = criteria.filters;
  const out: { id: string; text: string }[] = [];
  if (f.price) out.push({ id: 'price', text: `${typesName(normaliseTypes(f.price.types))} ${rangeText(f.price.min, f.price.max)}` });
  if (f.maxFloodZone !== undefined) out.push({ id: 'flood', text: f.maxFloodZone === 1 ? 'Lowest flood risk' : 'No high flood risk' });
  if (f.maxSurfaceWaterRisk !== undefined) out.push({ id: 'surface_water', text: f.maxSurfaceWaterRisk === 1 ? 'Surface water low' : 'Surface water not high' });
  if (f.maxStationDistanceM !== undefined) out.push({ id: 'station', text: `Station within ${formatDistanceM(f.maxStationDistanceM, units)}` });
  if (f.excludeConservationAreas) out.push({ id: 'conservation', text: 'Outside conservation areas' });
  f.pins.forEach((pin, i) => out.push({ id: `pin${i}`, text: `${pin.label} within ${formatDistanceKm(pin.maxKm, units)}` }));
  if (criteria.compare === 'region') out.push({ id: 'compare', text: 'Within my region' });
  return out;
}

/** The top matches (§6.2), worked out here from the areas the map has loaded with the same function that colours the map. */
export function MatchesList({ inView, loaded, criteria, palette, selectedCode, saved, onOpen, onOpenSaved, onRemoveSaved, onNote, onEditCriteria, onChipRemoved }: Props) {
  const units = useUnits();
  const [view, setView] = useState<'matches' | 'shortlist'>('matches');
  const [scope, setScope] = useState<'view' | 'place'>('view');
  const [place, setPlace] = useState<Place | null>(null);
  const [wanted, setRadius] = useState(3);
  // The nearest of the distances offered in the unit shown, so what is listed is what the box says.
  const radius = RADIUS_CHOICES[units].reduce((best, km) => (Math.abs(km - wanted) < Math.abs(best - wanted) ? km : best));

  const pool = useMemo(() => {
    if (scope === 'view') return inView;
    if (!place) return [];
    return loaded.filter((a) => a.level === 'oa' && a.lat !== null && a.lng !== null && distanceKm(a.lat, a.lng, place.lat, place.lng) <= radius);
  }, [scope, inView, loaded, place, radius]);

  const scored = useMemo(() => pool.map((area) => ({ area, result: matchArea(area, criteria) })), [pool, criteria]);
  const ranked = useMemo(() => rank(scored), [scored]);
  const passing = ranked.length;
  const top = ranked.slice(0, LIMIT);

  useEffect(() => {
    if (view === 'matches') void track('results_list_opened', { scope: scope === 'view' ? 'view' : 'near_place', result_count: passing });
    // Only when the list is opened or its scope changes, not on every pan.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, scope]);

  const active = chips(criteria, units);
  const nothingMatters = Object.values(criteria.weights).every((w) => w === 0);
  const typeNames = criteria.filters.price ? normaliseTypes(criteria.filters.price.types) : normaliseTypes([]);

  return (
    <section aria-label="Matches" className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-extrabold" aria-live="polite">{view === 'shortlist' ? `Shortlist · ${saved.length}` : `${passing.toLocaleString('en-GB')} ${passing === 1 ? 'match' : 'matches'}`}</h2>
          <p className="text-xs text-muted-foreground">{criteria.profile === 'custom' ? 'Your own priorities' : `Starting point: ${criteria.profile}`}</p>
        </div>
        <Button variant="soft" onClick={onEditCriteria}>Criteria</Button>
      </div>

      {active.length > 0 && (
        <ul aria-label="Filters in use" className="flex flex-wrap gap-1.5">
          {active.map((chip) => (
            <li key={chip.id} className="flex items-center rounded-full border border-primary bg-accent pl-2.5 text-xs font-bold">
              {chip.text}
              <button type="button" onClick={() => onChipRemoved(chip.id)} className="inline-flex min-h-7 min-w-7 items-center justify-center rounded-full" aria-label={`Remove: ${chip.text}`}>×</button>
            </li>
          ))}
        </ul>
      )}

      <div role="group" aria-label="Matches or shortlist" className="flex gap-1 rounded-2xl bg-muted p-1">
        <button type="button" aria-pressed={view === 'matches'} className={tab(view === 'matches')} onClick={() => setView('matches')}>Matches</button>
        <FeatureGate feature="shortlist">
          <button type="button" aria-pressed={view === 'shortlist'} className={tab(view === 'shortlist')} onClick={() => setView('shortlist')}>Shortlist · {saved.length}</button>
        </FeatureGate>
      </div>

      {view === 'matches' ? (
        <>
          <div role="group" aria-label="Where to look" className="flex gap-1 rounded-2xl bg-muted p-1">
            <button type="button" aria-pressed={scope === 'view'} className={tab(scope === 'view')} onClick={() => setScope('view')}>In this view</button>
            <button type="button" aria-pressed={scope === 'place'} className={tab(scope === 'place')} onClick={() => setScope('place')}>Near a place</button>
          </div>
          {scope === 'place' && (
            <div className="flex flex-col gap-2">
              <SearchBox onPick={setPlace} />
              <label className="flex items-center gap-2 text-sm font-bold">
                Within
                <select value={radius} onChange={(e) => setRadius(Number(e.target.value))} className="min-h-11 rounded-xl border border-border bg-card px-3">
                  {RADIUS_CHOICES[units].map((km) => <option key={km} value={km}>{formatDistanceKm(km, units)}</option>)}
                </select>
                {place && <span className="min-w-0 truncate font-normal text-muted-foreground">of {place.label}</span>}
              </label>
              {!place && <p className="text-sm text-muted-foreground">Search for a place or postcode to see the best matches around it.</p>}
            </div>
          )}
          {top.length === 0 ? (
            <p className="rounded-2xl bg-muted p-3 text-sm">
              {scope === 'place' && !place ? '' : inView.length === 0 && scope === 'view' ? 'Zoom the map in to see areas.' : 'No areas here pass everything you asked for. Try taking off a filter, or look somewhere else.'}
            </p>
          ) : (
            <ol className="flex flex-col gap-2">
              {top.map(({ area, result }, i) => {
                const { strong, weak } = strengths(result);
                const price = priceFor(area, typeNames);
                return (
                  <li key={area.code}>
                    <button type="button" onClick={() => onOpen(area, i + 1)} aria-current={selectedCode === area.code ? 'true' : undefined}
                      className={`flex w-full items-center gap-3 rounded-2xl border p-3 text-left ${selectedCode === area.code ? 'border-2 border-primary bg-accent' : 'border-border bg-card'}`}>
                      <MatchBadge match={result.match} band={result.band} palette={palette} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-extrabold">{area.name ?? 'Area'}</span>
                        {area.street && <span className="block text-xs font-bold">Near {area.street}</span>}
                        {price && <span className="block text-xs text-muted-foreground">{typesName(typeNames)} {pounds.format(price.median)}, {priceBasis(price, { place: false })}</span>}
                        {strong.length > 0 && <span className="block text-xs">Strong: <span className="font-bold text-success">{names(strong)}</span></span>}
                        {weak.length > 0 && <span className="block text-xs">Weaker: <span className="font-bold text-danger">{names(weak)}</span></span>}
                        <span className="sr-only">{result.match === null ? `Rank ${i + 1}.` : `Match ${result.match} out of 100. Rank ${i + 1}.`}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
          {nothingMatters && <p className="rounded-2xl bg-muted p-3 text-sm">You haven’t said anything matters yet, so every area that passes your must-haves is listed, in no particular order. Set what matters in the criteria to rank them.</p>}
          {passing > LIMIT && <p className="text-xs text-muted-foreground">Showing the best {LIMIT} of {passing.toLocaleString('en-GB')}. Zoom in, or add a filter, to narrow the list.</p>}
          <p className="text-xs text-muted-foreground">Matches are worked out on your device from the areas the map has loaded, and compare {criteria.compare === 'region' ? 'each area with its region' : 'each area with all of England'}.</p>
        </>
      ) : saved.length === 0 ? (
        <p className="rounded-2xl bg-muted p-3 text-sm">Nothing saved yet. Open an area and choose “Save to shortlist”. Your list and notes stay on this device.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {saved.map((item) => (
            <li key={item.code} className="flex flex-col gap-2 rounded-2xl border border-border bg-card p-3">
              <div className="flex items-start justify-between gap-2">
                <button type="button" className="min-h-11 min-w-0 flex-1 text-left font-extrabold" onClick={() => onOpenSaved(item)}>
                  {item.name ?? item.code}
                  <span className="block text-xs font-normal text-muted-foreground">{item.code}</span>
                </button>
                <button type="button" className="min-h-11 px-3 text-sm font-bold text-primary underline" onClick={() => onRemoveSaved(item.code)}>Remove<span className="sr-only"> {item.name ?? item.code}</span></button>
              </div>
              <label className="text-xs font-bold">
                Your note
                <textarea defaultValue={item.note} maxLength={MAX_NOTE} rows={2} onBlur={(e) => onNote(item.code, e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border p-2 text-sm font-normal" />
              </label>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
