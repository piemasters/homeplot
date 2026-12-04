import type { ReactNode } from 'react';
import type { HomeSummary } from '@app/shared/home-summary';
import { cn } from '@/lib/utils';

/** One card on the dashboard: a title (with a badge if it isn't built yet) and its content. */
export function Shell({ title, badge, children, dashed }: { title: string; badge?: string; children: ReactNode; dashed?: boolean }) {
  return (
    <li>
      <section aria-label={title} className={cn('rounded-lg border border-border p-4', dashed && 'border-dashed')}>
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-base font-extrabold">{title}</h2>
          {badge && <span className="flex-none rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-primary">{badge}</span>}
        </div>
        {children}
      </section>
    </li>
  );
}

/** What the dashboard knows so far: waiting, failed, or the figures. */
export type SummaryState = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; summary: HomeSummary };

/** Shows its content once the figures are in, or says they are on the way or couldn't be loaded. */
export function WhenReady({ state, onRetry, children }: { state: SummaryState; onRetry: () => void; children: (summary: HomeSummary) => ReactNode }) {
  if (state.status === 'ready') return <>{children(state.summary)}</>;
  return state.status === 'loading' ? (
    <p role="status" className="mt-4 text-sm text-muted-foreground">Loading…</p>
  ) : (
    <p className="mt-4 text-sm">
      We couldn’t load the figures just now.{' '}
      <button type="button" onClick={onRetry} className="min-h-11 font-bold text-primary underline">Try again</button>
    </p>
  );
}
