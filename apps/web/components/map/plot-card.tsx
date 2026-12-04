import Link from 'next/link';
import { plotSizeText, type AreaFigures } from '@app/shared';
import { useEntitlement } from '@/lib/entitlements';
import { saveHome, useHome } from '@/lib/home';
import type { TappedPlot } from '@/components/map/map-view';
import { useUnits } from '@/lib/units';
import { CloseIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';

/** What a tapped property outline tells us: how big it is. The outlines are HM Land Registry's indicative boundaries (§2), so that is said every time. */
export function PlotCard({ plot, area, onClose }: { plot: TappedPlot; area: AreaFigures | null; onClose: () => void }) {
  const units = useUnits();
  const home = useHome();
  const save = useEntitlement('home_local_save');
  // The home is kept by its Output Area, so it can only be saved once the area under the plot is known.
  // Once the browser holds as many homes as the plan allows, the option goes away (one can be forgotten on the My Home page).
  const oa = save.allowed && (home ? 1 : 0) < save.limit && area?.level === 'oa' ? area.code : null;
  const isHome = !!home && home.plotId === plot.id;
  return (
    <section aria-label="Selected plot" className="flex flex-col gap-1 border-b border-border px-4 py-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-extrabold">Plot</h2>
          <p className="text-sm font-bold">{plotSizeText(plot.areaM2, units)}</p>
        </div>
        <button type="button" onClick={onClose} className="flex size-11 flex-none items-center justify-center rounded-full text-primary">
          <CloseIcon />
          <span className="sr-only">Close plot</span>
        </button>
      </div>
      <p className="text-sm text-muted-foreground">An indicative boundary from HM Land Registry. It is not a legal boundary and doesn’t show who owns the land.</p>
      {isHome ? (
        <p role="status" className="text-sm font-bold">
          This is your home. <Link href="/my-home" className="text-primary underline">See what’s around it</Link>
        </p>
      ) : oa && (
        <Button variant="soft" onClick={() => saveHome({ oa, lat: plot.lat, lng: plot.lng, name: area?.name ?? null, areaM2: plot.areaM2, plotId: plot.id }, 'plot')}>
          This is my home
        </Button>
      )}
      <p className="text-sm text-muted-foreground">Property reports for a plot are coming soon.</p>
    </section>
  );
}
