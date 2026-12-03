import { plotSizeText, type PlotFigures } from '@app/shared';
import { useUnits } from '@/lib/units';
import { CloseIcon } from '@/components/icons';

/** What a tapped property outline tells us: how big it is. The outlines are HM Land Registry's indicative boundaries (§2), so that is said every time. */
export function PlotCard({ plot, onClose }: { plot: PlotFigures; onClose: () => void }) {
  const units = useUnits();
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
      <p className="text-sm text-muted-foreground">Property reports for a plot are coming soon.</p>
    </section>
  );
}
