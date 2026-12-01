import { bandFor, metrics } from '@app/shared';
import { Button } from '@/components/ui/button';

export interface SelectedArea {
  code: string;
  score: number | null;
  regionScore: number | null;
}

export function AreaCard({ area, onClose }: { area: SelectedArea; onClose: () => void }) {
  const metric = metrics.metrics.greenspace;
  const band = bandFor(area.score);
  return (
    <section aria-label="Selected area" className="rounded-t-3xl bg-background p-4 shadow-[0_-6px_20px_rgba(31,36,33,0.18)] sm:rounded-3xl">
      <div className="flex items-start gap-3">
        <div
          aria-hidden="true"
          className="flex size-14 flex-none items-center justify-center rounded-2xl border border-black/10 text-xl font-extrabold"
          style={{ background: band?.colour ?? metrics.legend.no_data, color: area.score !== null && area.score >= 65 ? '#ffffff' : '#1f2421' }}
        >
          {area.score ?? '–'}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-extrabold sm:text-lg">
            {area.score === null ? `${metric.label}: no score` : `${metric.label}: ${area.score} out of 100`}
          </h2>
          <p className="text-sm text-muted-foreground">
            Compared with all of England.
            {area.regionScore !== null && ` Within its region: ${area.regionScore} out of 100.`}
          </p>
        </div>
        <Button variant="soft" onClick={onClose}>
          Close
        </Button>
      </div>
      <p className="mt-3 text-sm">{metric.description}</p>
      <p className="mt-1 text-xs text-muted-foreground">Area {area.code}. Distances are as the crow flies.</p>
    </section>
  );
}
