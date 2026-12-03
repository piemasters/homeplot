import { bands, type PaletteName } from '@app/shared';

/** The match figure in the colour it has on the map, so the list and the map read the same (white text only where it reads clearly). */
export function MatchBadge({ match, band, palette, size = 'md' }: { match: number | null; band: number | null; palette: PaletteName; size?: 'md' | 'lg' }) {
  const colour = band === null ? '#d4d4d4' : bands(palette)[band]!.colour;
  const light = band !== null && band >= (palette === 'high_contrast' ? 2 : 3);
  return (
    <div aria-hidden="true" className={`flex flex-none items-center justify-center rounded-2xl border border-black/10 font-extrabold ${size === 'lg' ? 'size-14 text-xl' : 'size-12 text-base'}`}
      style={{ background: colour, color: light ? '#ffffff' : '#1f2421' }}>
      {match === null ? '–' : `${match}%`}
    </div>
  );
}
