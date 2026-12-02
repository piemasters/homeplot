import { HOUSE_TYPES, matchBands, metrics, priceBands, priceBasis, priceFor, typesKey, typesName, type AreaFigures, type AreaLevel, type HouseType } from '@app/shared';
import { CloseIcon } from '@/components/icons';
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
      {on && <span aria-hidden="true" className="mt-0.5 flex size-5 flex-none items-center justify-center rounded-full bg-warning text-xs text-white">!</span>}
      <span>{children}</span>
    </p>
  );
}

/** The tile at the top: whatever the map is coloured by, in the colour it has on the map. */
function Headline({ area, shading, priceEdges }: { area: AreaFigures; shading: Shading; priceEdges?: readonly number[] }) {
  const dark = (index: number) => index >= 3; // white text only where it reads clearly (4.5:1)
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
export function AreaPanel({ area, shading, priceEdges, onClose }: { area: AreaFigures; shading: Shading; priceEdges?: readonly number[]; onClose: () => void }) {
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
        <div className="min-w-0 flex-1"><Headline area={area} shading={shading} priceEdges={priceEdges} /></div>
        <button type="button" onClick={onClose} className="inline-flex min-h-11 min-w-11 flex-none items-center justify-center rounded-full bg-accent text-primary">
          <CloseIcon />
          <span className="sr-only">Close</span>
        </button>
      </div>

      {priceHeadline && (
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

      {!priceHeadline && <p className="text-sm">{metrics.metrics.greenspace.description}</p>}
      <p className="text-xs text-muted-foreground">
        {kind} {area.code}{area.residents !== null && `, about ${area.residents.toLocaleString('en-GB')} residents`}.
        {larger && ' Scores are averages across its areas, weighted by residents.'}
      </p>
    </section>
  );
}
