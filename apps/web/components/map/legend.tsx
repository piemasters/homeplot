import { matchBands, metrics, priceBands, typesName, type Band, type PaletteName } from '@app/shared';
import { OVERLAYS, type OverlayId, type Shading } from '@/lib/map-style';

function Swatches({ bands, dark, fails }: { bands: Band[]; dark: number; fails?: boolean }) {
  return (
    <ul className="flex gap-0.5">
      {fails && (
        <li className="flex h-6 min-w-12 items-center justify-center rounded border border-black/20 px-1 text-[11px] font-bold"
          style={{ backgroundImage: `repeating-linear-gradient(135deg, ${metrics.legend.fail} 0 4px, #8c8c8c 4px 5px)` }}>
          <span className="rounded bg-white/85 px-1">Fails</span>
        </li>
      )}
      {bands.map((band, i) => (
        <li key={band.label} className="flex h-6 min-w-12 items-center justify-center rounded border border-black/10 px-1 text-[11px] font-bold whitespace-nowrap"
          style={{ background: band.colour, color: i >= dark ? '#ffffff' : '#1f2421' }}>
          {band.label}
        </li>
      ))}
    </ul>
  );
}

/** What each overlay looks like, in the same form it's drawn on the map. */
function OverlayKey({ id }: { id: OverlayId }) {
  const overlay = OVERLAYS[id];
  const style =
    overlay.kind === 'stripes'
      ? { backgroundImage: `repeating-linear-gradient(135deg, #ffffff 0 3px, ${overlay.colour} 3px 5px)` }
      : { background: overlay.colour, opacity: overlay.opacity + 0.2 };
  return (
    <li className="flex items-center gap-2 text-[11px] font-bold">
      <span aria-hidden="true" className="size-4 flex-none rounded border border-black/20" style={style} />
      {overlay.short}
    </li>
  );
}

/** What the colours mean, in words and in colour (§18.2), then what is drawn on top. */
export function Legend({ shading, overlays, priceEdges, palette, compare }: { shading: Shading; overlays: readonly OverlayId[]; priceEdges?: readonly number[]; palette: PaletteName; compare: 'england' | 'region' }) {
  if (shading.kind === 'none' && overlays.length === 0) return null;
  return (
    <div className="rounded-2xl bg-white px-3 py-2 shadow-lg">
      {shading.kind !== 'none' && (
        <>
          {shading.kind === 'match' ? (
            <>
              <p className="mb-1 text-[11px] font-bold">Match % · darker is closer · compared {compare === 'region' ? 'within the region' : 'with all England'}</p>
              <Swatches bands={matchBands(palette)} dark={palette === 'high_contrast' ? 2 : 3} fails />
            </>
          ) : shading.kind === 'greenspace' ? (
            <>
              <p className="mb-1 text-[11px] font-bold">{metrics.metrics.greenspace.label} score · darker is more</p>
              <Swatches bands={matchBands('blue')} dark={3} />
            </>
          ) : (
            <>
              <p className="mb-1 text-[11px] font-bold">Median price: {typesName(shading.types)} · darker is dearer</p>
              {priceEdges && <Swatches bands={priceBands(priceEdges)} dark={3} />}
            </>
          )}
          <p className="mt-1 text-[11px] text-muted-foreground">Grey: no figure</p>
        </>
      )}
      {overlays.length > 0 && (
        <ul aria-label="On top" className={`flex flex-col gap-1 ${shading.kind !== 'none' ? 'mt-2 border-t border-border pt-2' : ''}`}>
          {overlays.map((id) => <OverlayKey key={id} id={id} />)}
        </ul>
      )}
    </div>
  );
}
