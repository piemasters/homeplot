'use client';

import type { ReactNode } from 'react';
import { formatDistanceM, metrics } from '@app/shared';
import { changeText, monthText, poundsText, roundPrice, saleDateText, streetText, type HomeSummary, type HpiType } from '@app/shared/home-summary';
import { useUnits } from '@/lib/units';

// The home dashboard's cards (§6.5), in the order from `metrics.yaml`. Sales and the price trend show real figures; the rest say what
// they will show and that they are coming soon. A relationship setting (which changes the order) is a later step: the owner's order is used.
type CardId = (typeof metrics.home.cards.owner)[number];

/** What the dashboard knows so far: waiting, failed, or the figures. */
export type SummaryState = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; summary: HomeSummary };

const SOON: Record<Exclude<CardId, 'sales' | 'price_trend'>, { title: string; will: string; basis: string }> = {
  crime_trend: {
    title: 'Recorded crime',
    will: 'Whether recorded crime in your area is higher, lower or about the same as the year before.',
    basis: 'From police.uk recorded crime. Shown only when there’s enough to compare fairly.',
  },
  schools: {
    title: 'Schools nearby',
    will: 'Nearby schools with their latest inspection and the date.',
    basis: 'From Ofsted and the Department for Education.',
  },
  designations: {
    title: 'Flood risk and conservation',
    will: 'Whether your home is in a flood zone, at risk of surface water flooding, or in a conservation area.',
    basis: 'From the Environment Agency and Historic England.',
  },
};

const TYPE_NAMES: Record<HpiType, string> = { A: 'All homes', ...metrics.prices.property_types };

/** The home dashboard's cards, in order. */
export function HomeCards({ state, onRetry }: { state: SummaryState; onRetry: () => void }) {
  return (
    <ul aria-label="What’s around your home" className="mt-4 flex flex-col gap-3">
      {metrics.home.cards.owner.map((id) =>
        id === 'sales' ? <SalesCard key={id} state={state} onRetry={onRetry} />
        : id === 'price_trend' ? <TrendCard key={id} state={state} onRetry={onRetry} />
        : <SoonCard key={id} {...SOON[id]} />)}
      <SoonCard title="Council planning" will="A link to your council’s planning search, to see applications near you." basis="From your council’s own website." />
    </ul>
  );
}

function Shell({ title, badge, children }: { title: string; badge?: string; children: ReactNode }) {
  return (
    <li>
      <section aria-label={title} className="rounded-lg border border-border p-4">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-base font-extrabold">{title}</h2>
          {badge && <span className="flex-none rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-primary">{badge}</span>}
        </div>
        {children}
      </section>
    </li>
  );
}

function SoonCard({ title, will, basis }: { title: string; will: string; basis: string }) {
  return (
    <Shell title={title} badge="Coming soon">
      <p className="mt-1 text-sm">{will}</p>
      <p className="mt-1 text-sm text-muted-foreground">{basis}</p>
    </Shell>
  );
}

/** What a card shows while its figures are on the way, or if they couldn't be fetched. */
function Waiting({ title, state, onRetry, children }: { title: string; state: SummaryState; onRetry: () => void; children: (summary: HomeSummary) => ReactNode }) {
  if (state.status === 'ready') return <Shell title={title}>{children(state.summary)}</Shell>;
  return (
    <Shell title={title}>
      {state.status === 'loading' ? (
        <p role="status" className="mt-1 text-sm text-muted-foreground">Loading…</p>
      ) : (
        <p className="mt-1 text-sm">
          We couldn’t load this just now.{' '}
          <button type="button" onClick={onRetry} className="min-h-11 font-bold text-primary underline">Try again</button>
        </p>
      )}
    </Shell>
  );
}

function SalesCard({ state, onRetry }: { state: SummaryState; onRetry: () => void }) {
  const units = useUnits();
  return (
    <Waiting title="Recent sales nearby" state={state} onRetry={onRetry}>
      {({ sales }) => (
        <>
          {sales.median ? (
            <p className="mt-1 text-sm">
              <span className="font-bold">Typical price nearby: {poundsText(sales.median.price)}</span>, based on {sales.median.sales} sales within {formatDistanceM(sales.radiusM, units)} in the last {sales.months} months.
            </p>
          ) : (
            <p className="mt-1 text-sm">
              {sales.total === 0 ? 'No recorded sales' : `Only ${sales.total} recorded ${sales.total === 1 ? 'sale' : 'sales'}`} within {formatDistanceM(sales.radiusM, units)} in the last {sales.months} months, too few to give a typical price.
            </p>
          )}
          {sales.recent.length > 0 && (
            <ul aria-label="Most recent sales" className="mt-2 divide-y divide-border text-sm">
              {sales.recent.map((sale, i) => (
                <li key={i} className="flex items-baseline justify-between gap-3 py-1.5">
                  <span className="min-w-0">
                    <span className="font-bold">{poundsText(sale.price)}</span>{' '}
                    <span className="text-muted-foreground">{metrics.prices.property_types[sale.type]}{sale.street ? `, ${streetText(sale.street)}` : ''}</span>
                  </span>
                  <span className="flex-none text-muted-foreground">{saleDateText(sale.date)}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-sm text-muted-foreground">From HM Land Registry. Standard sales of houses and flats; the latest may take a few weeks to appear.</p>
        </>
      )}
    </Waiting>
  );
}

function TrendCard({ state, onRetry }: { state: SummaryState; onRetry: () => void }) {
  return (
    <Waiting title="Local price trend" state={state} onRetry={onRetry}>
      {({ trend }) => (
        <>
          {trend.figures.length === 0 ? (
            <p className="mt-1 text-sm">The price index isn’t available for this council area yet.</p>
          ) : (
            <ul aria-label="Average prices in your council area" className="mt-2 divide-y divide-border text-sm">
              {trend.figures.map((figure) => (
                <li key={figure.type} className="flex items-baseline justify-between gap-3 py-1.5">
                  <span className="font-bold">{TYPE_NAMES[figure.type]}</span>
                  <span className="text-right">
                    {poundsText(roundPrice(figure.averagePrice))}
                    {changeText(figure.changePct) && <span className="text-muted-foreground">, {changeText(figure.changePct)}</span>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {trend.figures[0] && (
            <p className="mt-2 text-sm text-muted-foreground">
              Average prices for your council area in {monthText(trend.figures[0].month)}, from the UK House Price Index.
              {trend.figures.some((figure) => figure.provisional) && ' The latest months are provisional and may be revised.'}
            </p>
          )}
        </>
      )}
    </Waiting>
  );
}
