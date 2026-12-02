import { matchBands, metrics, priceBands, type Band, type HouseType } from '@app/shared';
import type { Shading } from '@/lib/map-style';

const TYPE_NAME: Record<HouseType, string> = { D: 'detached', S: 'semi-detached', T: 'terraced', F: 'flat' };
export const typeName = (type: HouseType) => TYPE_NAME[type];

function Swatches({ bands, dark }: { bands: Band[]; dark: number }) {
  return (
    <ul className="flex gap-0.5">
      {bands.map((band, i) => (
        <li key={band.label} className="flex h-6 min-w-12 items-center justify-center rounded border border-black/10 px-1 text-[11px] font-bold whitespace-nowrap"
          style={{ background: band.colour, color: i >= dark ? '#ffffff' : '#1f2421' }}>
          {band.label}
        </li>
      ))}
    </ul>
  );
}

/** One row: what the colours mean, in words and in colour (§18.2). */
export function Legend({ shading }: { shading: Shading }) {
  if (shading.kind === 'none') return null;
  return (
    <div className="rounded-2xl bg-white px-3 py-2 shadow-lg">
      {shading.kind === 'greenspace' ? (
        <>
          <p className="mb-1 text-[11px] font-bold">{metrics.metrics.greenspace.label} score · darker is more</p>
          <Swatches bands={matchBands()} dark={3} />
        </>
      ) : (
        <>
          <p className="mb-1 text-[11px] font-bold">Median {typeName(shading.type)} price · darker is dearer</p>
          <Swatches bands={priceBands(shading.type)} dark={3} />
        </>
      )}
      <p className="mt-1 text-[11px] text-muted-foreground">Grey: no figure</p>
    </div>
  );
}
