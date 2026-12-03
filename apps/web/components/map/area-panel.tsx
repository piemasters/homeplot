import { formatDistanceKm, HOUSE_TYPES, IMPORTANCE_LABELS, matchBands, metrics, priceBands, priceBasis, priceFor, SCORE_LABEL, typesKey, typesName, type AreaFigures, type AreaLevel, type Criteria, type HouseType, type MatchResult, type PaletteName } from '@app/shared';
import { useEffect } from 'react';
import { CloseIcon } from '@/components/icons';
import { FeatureGate } from '@/components/feature-gate';
import { MatchBadge } from '@/components/map/match-badge';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/analytics';
import { useUnits } from '@/lib/units';
import type { Shading } from '@/lib/map-style';

const KIND: Record<AreaLevel, string> = { oa: 'Area', lsoa: 'Neighbourhood', msoa: 'Wider neighbourhood' };
const FLOOD = {
  1: 'Flood zone 1: little chance of river or sea flooding',
  2: 'Flood zone 2: medium chance of river or sea flooding',
  3: 'Flood zone 3: high chance of river or sea flooding',
} as const;
const SURFACE = { 0: 'Surface water flooding: very low risk', 1: 'Surface water flooding: low risk', 2: 'Surface water flooding: medium risk', 3: 'Surface water flooding: high risk' } as const;
const pounds = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });
const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);
const TYPE_LABEL = metrics.prices.property_types;
const typeRow = (type: HouseType) => (type === 'F' ? 'Flats' : TYPE_LABEL[type]);
const compact = (pound: number) => (pound >= 1_000_000 ? `£${+(pound / 1_000_000).toFixed(1)}m` : `£${Math.round(pound / 1000)}k`);

function Warn({ children, on }: { children: string; on: boolean }) {
  return (
    <p className={`flex items-start gap-2 text-sm ${on ? 'font-bold text-warning' : ''}`}>
      {on && <span aria-hidden="true" className="mt-0.5 flex size-5 flex-none items-center justify-center rounded-full bg-warning text-xs text-background">!</span>}
      <span>{children}</span>
    </p>
  );
}

/** The tile at the top: whatever the map is coloured by, in the colour it has on the map. */
function Headline({ area, shading, priceEdges, result, palette }: { area: AreaFigures; shading: Shading; priceEdges?: readonly number[]; result: MatchResult | null; palette: PaletteName }) {
  const dark = (index: number) => index >= 3; // white text only where it reads clearly (4.5:1)
  if (shading.kind === 'match' && result) {
    const text = result.status === 'match' ? `Match ${result.match}%` : result.status === 'fails' ? 'Doesn’t pass your filters' : 'Nothing to match on yet';
    return (
      <div className="flex items-start gap-3">
        {result.status === 'fails' ? (
          <div aria-hidden="true" className="size-14 flex-none rounded-2xl border border-black/20" style={{ background: 'var(--fail)' }} />
        ) : <MatchBadge match={result.match} band={result.band} palette={palette} size="lg" />}
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-extrabold sm:text-lg">{area.name ?? 'Area'}</h2>
          {area.street && <p className="text-sm">Near {area.street}</p>}
          <p className="text-sm font-bold">{text}</p>
        </div>
      </div>
    );
  }
  if (shading.kind === 'price') {
    const figure = priceFor(area, shading.types);
    const bands = priceBands(priceEdges ?? [0, 1, 2, 3, 4]);
    const index = figure && priceEdges ? bands.findLastIndex((band) => figure.median / 1000 >= band.min) : -1;
    return (
      <div className="flex items-start gap-3">
        <div aria-hidden="true" className="flex size-14 flex-none items-center justify-center rounded-2xl border border-black/10 px-1 text-base font-extrabold"
          style={{ background: index >= 0 ? bands[index]!.colour : metrics.legend.no_data, color: dark(index) ? '#ffffff' : '#1f2421' }}>
          {figure ? compact(figure.median) : '–'}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-extrabold sm:text-lg">
            {figure ? `Median price, ${typesName(shading.types)}: ${pounds.format(figure.median)}` : `Median price, ${typesName(shading.types)}: not enough sales`}
          </h2>
          {figure && <p className="text-sm text-muted-foreground">{capital(priceBasis(figure))}.</p>}
        </div>
      </div>
    );
  }
  const scoreBands = matchBands('blue');
  const index = area.greenspace === null ? -1 : scoreBands.findLastIndex((b) => area.greenspace! >= b.min);
  const band = index >= 0 ? scoreBands[index]! : null;
  return (
    <div className="flex items-start gap-3">
      <div aria-hidden="true" className="flex size-14 flex-none items-center justify-center rounded-2xl border border-black/10 text-xl font-extrabold"
        style={{ background: band?.colour ?? metrics.legend.no_data, color: dark(index) ? '#ffffff' : '#1f2421' }}>
        {area.greenspace ?? '–'}
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-base font-extrabold sm:text-lg">
          {area.greenspace === null ? `${metrics.metrics.greenspace.label} score: none` : `${metrics.metrics.greenspace.label} score: ${area.greenspace} out of 100`}
        </h2>
        <p className="text-sm text-muted-foreground">
          Compared with all of England.
          {area.greenspaceRegion !== null && ` Within its region: ${area.greenspaceRegion} out of 100.`}
        </p>
      </div>
    </div>
  );
}

/** The figures for one area, as a card: the figure the map is coloured by first, then prices, flooding and the rest. */
/** "Why this colour?" (§6.2): each score the visitor cares about with its importance, and any filter the area fails. */
function WhyColour({ result, criteria }: { result: MatchResult; criteria: Criteria }) {
  const units = useUnits();
  const shown = result.contributions.filter((c) => c.importance > 0);
  return (
    <section aria-label="Why this colour?" className="flex flex-col gap-2">
      <h3 className="text-base font-extrabold">Why this colour?</h3>
      {result.failures.length > 0 && (
        <ul className="flex flex-col gap-1">
          {result.failures.map((failure) => (
            <li key={failure.kind} className="flex items-start gap-2 text-sm font-bold text-warning">
              <span aria-hidden="true" className="mt-0.5 flex size-5 flex-none items-center justify-center rounded-full bg-warning text-xs text-background">!</span>
              {failure.text}
            </li>
          ))}
        </ul>
      )}
      {result.partial.length > 0 && (
        <div className="rounded-2xl bg-muted p-3 text-sm">
          <p className="font-bold">Some parts of this area don’t pass your must-haves. Zoom in to see which.</p>
          <ul className="mt-1 list-disc pl-5 text-muted-foreground">
            {result.partial.map((failure) => <li key={failure.kind}>{failure.text}</li>)}
          </ul>
        </div>
      )}
      {result.status === 'fails' && <p className="text-sm text-muted-foreground">Its scores would otherwise be:</p>}
      <ul className="flex flex-col gap-2">
        {shown.map((c) => (
          <li key={c.id}>
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-bold">{SCORE_LABEL[c.id]} <span className="font-normal text-muted-foreground">· {IMPORTANCE_LABELS[c.importance]}</span></span>
              <span className="font-extrabold">{c.score === null ? 'No figure' : c.score}</span>
            </div>
            <div className="h-2 rounded-full bg-muted" role="img" aria-label={c.score === null ? `${SCORE_LABEL[c.id]}: no figure` : `${SCORE_LABEL[c.id]}: ${c.score} out of 100`}>
              <div className="h-2 rounded-full bg-foreground" style={{ width: `${c.score ?? 0}%` }} />
            </div>
          </li>
        ))}
        {shown.length === 0 && <li className="text-sm text-muted-foreground">You haven’t said anything matters yet. Open the criteria and set how much each thing matters.</li>}
      </ul>
      {result.pins.length > 0 && (
        <ul aria-label="Distance to your places" className="text-sm">
          {result.pins.map((p) => <li key={p.label}>{formatDistanceKm(p.km, units)} from {p.label} {p.within ? '(within your limit)' : `(over your ${formatDistanceKm(p.maxKm, units)})`}</li>)}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        Scores are 0 to 100 compared with {criteria.compare === 'region' ? 'the other areas in its region' : 'all of England'}. The match is their average, counting what matters most more.
        {result.status === 'match' && ' It passes every filter.'}
      </p>
    </section>
  );
}

export function AreaPanel({ area, shading, priceEdges, onClose, criteria, result, palette, saved, onToggleSaved }: {
  area: AreaFigures;
  shading: Shading;
  priceEdges?: readonly number[];
  onClose: () => void;
  criteria: Criteria | null;
  result: MatchResult | null;
  palette: PaletteName;
  saved: boolean;
  onToggleSaved: () => void;
}) {
  useEffect(() => {
    if (shading.kind === 'match') void track('why_colour_opened', { oa_code: area.code });
    // Once for each area opened, not every time the criteria change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area.code, shading.kind === 'match']);
  const larger = area.level === 'lsoa' || area.level === 'msoa';
  const kind = area.level ? KIND[area.level] : 'Area';
  const priceHeadline = shading.kind === 'price';
  // All types first, then each type; when several but not all are chosen, that choice goes at the top.
  const everything: HouseType[] = [...HOUSE_TYPES];
  const rows = [
    ...(priceHeadline && shading.types.length > 1 && shading.types.length < HOUSE_TYPES.length ? [{ label: capital(typesName(shading.types)), types: shading.types }] : []),
    { label: 'All types of home', types: everything },
    ...HOUSE_TYPES.map((type) => ({ label: typeRow(type), types: [type] })),
  ];
  // A larger area shows the worst of the areas inside it.
  const highest = larger ? ` (the highest anywhere in this ${area.level === 'msoa' ? 'wider neighbourhood' : 'neighbourhood'})` : '';
  return (
    <section aria-label="Selected area" className="flex flex-col gap-4 p-4">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1"><Headline area={area} shading={shading} priceEdges={priceEdges} result={result} palette={palette} /></div>
        <button type="button" onClick={onClose} className="inline-flex min-h-11 min-w-11 flex-none items-center justify-center rounded-full bg-accent text-primary">
          <CloseIcon />
          <span className="sr-only">Close</span>
        </button>
      </div>

      <FeatureGate feature="area_panel">{shading.kind === 'match' && result && criteria && <WhyColour result={result} criteria={criteria} />}</FeatureGate>

      <FeatureGate feature="shortlist">
        <Button variant={saved ? 'default' : 'soft'} aria-pressed={saved} onClick={onToggleSaved}>{saved ? 'Saved to shortlist' : 'Save to shortlist'}</Button>
      </FeatureGate>

      {(priceHeadline || shading.kind === 'match') && (
        <section aria-label="Green space">
          <h3 className="mb-1 text-base font-extrabold">Green space</h3>
          <p className="text-sm">
            {area.greenspace === null ? 'No score.' : `Score ${area.greenspace} out of 100 compared with all of England`}
            {area.greenspace !== null && area.greenspaceRegion !== null && `, ${area.greenspaceRegion} within its region`}
            {area.greenspace !== null && '.'}
          </p>
        </section>
      )}

      <section aria-label="Median prices">
        <h3 className="mb-2 text-base font-extrabold">{priceHeadline ? 'All the choices' : 'Median sold prices'}</h3>
        <ul className="flex flex-col gap-2">
          {rows.map(({ label, types }) => {
            const figure = priceFor(area, types);
            const chosen = priceHeadline && typesKey(types) === typesKey(shading.types);
            return (
              <li key={label} className={`flex items-baseline justify-between gap-3 rounded-2xl px-3 py-2 text-sm ${chosen ? 'border-2 border-primary bg-accent' : 'bg-muted'}`}>
                <span className="font-bold">{label}</span>
                {figure ? (
                  <span className="text-right">
                    <strong>{pounds.format(figure.median)}</strong>
                    <span className="block text-xs text-muted-foreground">{priceBasis(figure)}</span>
                  </span>
                ) : (
                  <span className="text-right text-muted-foreground">Not enough sales</span>
                )}
              </li>
            );
          })}
        </ul>
        <p className="mt-1 text-xs text-muted-foreground">Last 24 months. Where an area has too few sales, the neighbourhood’s are used.</p>
      </section>

      <section aria-label="Flooding" className="flex flex-col gap-2">
        <h3 className="text-base font-extrabold">Flooding</h3>
        {area.floodZone ? <Warn on={area.floodZone >= 2}>{`${FLOOD[area.floodZone]}${highest}`}</Warn> : <p className="text-sm text-muted-foreground">No flood zone figure.</p>}
        {area.surfaceWaterRisk !== null && <Warn on={area.surfaceWaterRisk >= 2}>{`${SURFACE[area.surfaceWaterRisk]}${highest}`}</Warn>}
        <p className="text-xs text-muted-foreground">These describe the area, not any one property.</p>
      </section>

      {shading.kind === 'greenspace' && <p className="text-sm">{metrics.metrics.greenspace.description}</p>}
      <p className="text-xs text-muted-foreground">
        {kind} {area.code}{area.residents !== null && `, about ${area.residents.toLocaleString('en-GB')} residents`}.
        {larger && ' Scores are averages across its areas, weighted by residents.'}
      </p>
    </section>
  );
}
