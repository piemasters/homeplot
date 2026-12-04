'use client';

import type { ReactNode } from 'react';
import { formatDistanceM, metrics } from '@app/shared';
import { changeText, compactPounds, crimeAreaText, crimeIsGood, crimeSentence, crimeWord, poundsText, roundPrice, saleDateText, streetText, type CrimeCard, type CrimeDirection, type HomeSummary } from '@app/shared/home-summary';
import { Shell } from '@/components/home-shell';
import type { HomeTab } from '@/components/home-tabs';
import { Button } from '@/components/ui/button';
import { useUnits } from '@/lib/units';
import { cn } from '@/lib/utils';

// The panels behind the My Home tabs (§6.5, §6.7), apart from Prices (`home-prices.tsx`). Cards whose figures aren't built yet say what
// they will show and that they are coming soon, and show no made-up data.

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

function SoonCard({ title, will, basis, badge = 'Coming soon' }: { title: string; will: string; basis?: string; badge?: string }) {
  return (
    <Shell title={title} badge={badge} dashed={badge === 'Planned'}>
      <p className="mt-1 text-sm">{will}</p>
      {basis && <p className="mt-1 text-sm text-muted-foreground">{basis}</p>}
    </Shell>
  );
}

/**
 * An arrow and a word for a change in crime: down and green is good, up and red is bad, level is neither. The word and the arrow
 * carry the meaning too, so it never rests on colour alone.
 */
function CrimeChange({ direction, word = crimeWord(direction) }: { direction: CrimeDirection; word?: string }) {
  const good = crimeIsGood(direction);
  return (
    <span className={cn('inline-flex items-center gap-1', good === null ? 'text-foreground' : good ? 'text-success' : 'text-danger')}>
      <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 flex-none" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        {direction === 'higher' && <path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" />}
        {direction === 'lower' && <path d="M8 3v10M3.5 8.5 8 13l4.5-4.5" />}
        {direction === 'same' && <path d="M3 8h10M9 4l4 4-4 4" />}
      </svg>
      {word}
    </span>
  );
}

/** A tile on the summary: the section's name, its main figure, and what the figure is. Tapping it opens the section. */
function KeyFigure({ section, tab, value, note, soon, onOpen }: { section: string; tab: HomeTab; value: ReactNode; note: string; soon?: boolean; onOpen: (tab: HomeTab) => void }) {
  return (
    <li>
      <button type="button" onClick={() => onOpen(tab)} className="flex h-full min-h-28 w-full flex-col items-start rounded-lg border border-border p-3 text-left">
        <span className="text-xs font-bold text-primary">{section} <span aria-hidden="true">›</span></span>
        <span className={soon ? 'mt-1 text-base font-extrabold text-muted-foreground' : 'mt-1 text-2xl font-extrabold'}>{value}</span>
        <span className="text-xs text-muted-foreground">{note}</span>
      </button>
    </li>
  );
}

const LATEST = 3;

export function SummaryPanel({ state, onRetry, onOpen, onOpenSales }: { state: SummaryState; onRetry: () => void; onOpen: (tab: HomeTab) => void; onOpenSales: () => void }) {
  const units = useUnits();
  return (
    <WhenReady state={state} onRetry={onRetry}>
      {({ sales, trend, crime }) => {
        const all = trend.figures.find((f) => f.type === 'A');
        const latest = sales.sales.slice(0, LATEST);
        return (
          <>
            <h2 className="mt-4 text-base font-extrabold">At a glance</h2>
            <ul aria-label="Key figures" className="mt-2 grid grid-cols-2 gap-3">
              <KeyFigure
                section="Prices" tab="prices" onOpen={onOpen}
                value={all ? compactPounds(roundPrice(all.averagePrice)) : 'No figure yet'} soon={!all}
                note={all ? `Council area average${changeText(all.changePct) ? `, ${changeText(all.changePct)}` : ''}` : 'The price index isn’t available here yet'}
              />
              <KeyFigure
                section="Nearby sales" tab="prices" onOpen={() => onOpenSales()}
                value={sales.median ? compactPounds(sales.median.price) : sales.total === 0 ? 'None' : `${sales.total} ${sales.total === 1 ? 'sale' : 'sales'}`} soon={!sales.median}
                note={sales.median ? `Typical, from ${sales.median.sales} sales within ${formatDistanceM(sales.radiusM, units)}` : `Too few within ${formatDistanceM(sales.radiusM, units)} for a typical price`}
              />
              <KeyFigure
                section="Safety" tab="safety" onOpen={onOpen}
                value={crime.trend ? <CrimeChange direction={crime.trend.direction} /> : 'Not enough'} soon={!crime.trend}
                note={crime.trend ? 'Recorded crime, compared with the year before' : 'Too little recorded crime here to show a trend'}
              />
              <KeyFigure section="Schools" tab="schools" onOpen={onOpen} value="Coming soon" note="Latest inspections nearby" soon />
              <KeyFigure section="Property" tab="property" onOpen={onOpen} value="Coming soon" note="Flood zone and conservation area" soon />
              <KeyFigure section="Trackers" tab="trackers" onOpen={onOpen} value="Planned" note="Renewals and dates that matter" soon />
            </ul>

            {latest.length > 0 && (
              <section aria-label="Latest nearby sales" className="mt-4 rounded-lg border border-border p-4">
                <h2 className="text-base font-extrabold">Latest nearby sales</h2>
                <ul className="mt-1 divide-y divide-border text-sm">
                  {latest.map((sale, i) => (
                    <li key={i} className="flex items-baseline justify-between gap-3 py-2">
                      <span className="min-w-0">
                        <span className="font-bold">{poundsText(sale.price)}</span>{' '}
                        <span className="text-muted-foreground">{metrics.prices.property_types[sale.type]}{sale.street ? `, ${streetText(sale.street)}` : ''}</span>
                      </span>
                      <span className="flex-none text-muted-foreground">{saleDateText(sale.date)}</span>
                    </li>
                  ))}
                </ul>
                <button type="button" onClick={onOpenSales} className="mt-2 flex min-h-11 w-full items-center justify-between rounded-full bg-accent px-4 text-sm font-bold text-primary">
                  See all nearby sales <span aria-hidden="true">›</span>
                </button>
              </section>
            )}

            <section aria-label="Thinking of moving?" className="mt-4 rounded-lg bg-accent p-4">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-base font-extrabold">Thinking of moving?</h2>
                <span className="flex-none rounded-full bg-background px-2.5 py-0.5 text-xs font-bold text-primary">Coming soon</span>
              </div>
              <p className="mt-1 text-sm">Find areas like the one around your home. You’ll be able to adjust the criteria before the map changes.</p>
              <Button variant="strong" disabled className="mt-3 min-h-11 w-full rounded-full px-4 font-bold disabled:opacity-60">Find areas like mine</Button>
            </section>
          </>
        );
      }}
    </WhenReady>
  );
}

const per1000 = (rate: number): string => `${rate.toLocaleString('en-GB', { maximumFractionDigits: 1 })} per 1,000 residents`;

/** The two periods side by side as bars from zero, so the difference is the size it really is. */
function CrimeBars({ trend }: { trend: NonNullable<CrimeCard['trend']> }) {
  const top = Math.max(trend.rateRecent, trend.rateBefore) || 1;
  const rows = [
    { label: 'Latest 12 months', rate: trend.rateRecent, crimes: trend.crimesRecent, strong: true },
    { label: 'The 12 months before', rate: trend.rateBefore, crimes: trend.crimesBefore, strong: false },
  ];
  return (
    <ul aria-label="Recorded crime in the two periods" className="mt-3 flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="font-bold">{row.label}</span>
            <span><span className="font-bold">{per1000(row.rate)}</span> <span className="text-muted-foreground">· {row.crimes.toLocaleString('en-GB')} crimes</span></span>
          </div>
          <div aria-hidden="true" className="mt-1 h-2 rounded-r-sm bg-border" style={{ width: '100%' }}>
            <div className={cn('h-2 rounded-r-sm', row.strong ? 'bg-primary' : 'bg-muted-foreground')} style={{ width: `${Math.max(2, (row.rate / top) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** One line per type of crime: its name, how many, its share of the latest period as a bar, and the change from the period before. */
function CrimeTypes({ trend }: { trend: NonNullable<CrimeCard['trend']> }) {
  const top = Math.max(...trend.types.map((t) => t.share), 0.01);
  return (
    <ul aria-label="Types of recorded crime" className="mt-3 flex flex-col gap-3">
      {trend.types.map((type) => (
        <li key={type.category}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 font-bold">{type.category}</span>
            <span className="flex-none text-right">
              <span className="font-bold">{type.recent.toLocaleString('en-GB')}</span>{' '}
              <span className="text-muted-foreground">({Math.round(type.share * 100)}%)</span>
            </span>
          </div>
          <div aria-hidden="true" className="mt-1 h-2 rounded-r-sm bg-border">
            <div className="h-2 rounded-r-sm bg-primary" style={{ width: `${Math.max(2, (type.share / top) * 100)}%` }} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {type.direction ? (
              <>
                <CrimeChange direction={type.direction} word={type.direction === 'same' ? 'About the same' : type.direction === 'higher' ? 'Up' : 'Down'} />{' '}
                from {type.before.toLocaleString('en-GB')} the 12 months before
              </>
            ) : (
              <>{type.before.toLocaleString('en-GB')} the 12 months before. Too few to call a change.</>
            )}
          </p>
        </li>
      ))}
    </ul>
  );
}

export function SafetyPanel({ state, onRetry }: { state: SummaryState; onRetry: () => void }) {
  return (
    <WhenReady state={state} onRetry={onRetry}>
      {({ crime }) => (
        <ul className="mt-4 flex flex-col gap-3">
          <Shell title="Recorded crime">
            {crime.trend ? (
              <>
                <p className="mt-1 text-2xl font-extrabold"><CrimeChange direction={crime.trend.direction} /></p>
                <p className="text-sm">{crimeSentence(crime.trend)}</p>
                <CrimeBars trend={crime.trend} />
                <p className="mt-3 text-sm text-muted-foreground">
                  Recorded crime for {crimeAreaText(crime.trend.level)}, about {crime.trend.residents.toLocaleString('en-GB')} residents.
                  {crime.trend.level !== 'oa' && ' Your own area has too few recorded crimes to compare fairly, so the larger area is used.'}
                  {crime.trend.gaps && ' A police force here didn’t report every month, so its figures are scaled up to a full year.'}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  From police.uk. Crimes are placed on or near a street to protect privacy, and anti-social behaviour isn’t counted. A small change isn’t shown as higher or lower.
                </p>
              </>
            ) : (
              <>
                <p className="mt-1 text-sm">Not enough recorded crime to show a trend here.</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  A trend needs at least {metrics.home.crime_trend.min_count} recorded crimes in each of the two 12-month periods, in your area or a larger one around it.
                  Some police forces don’t supply data to police.uk.
                </p>
              </>
            )}
          </Shell>
          {crime.trend && crime.trend.types.length > 0 && (
            <Shell title="Types of recorded crime">
              <p className="mt-1 text-sm text-muted-foreground">
                Crimes in the latest 12 months for {crimeAreaText(crime.trend.level)}, with each type’s share of the total. A change is only shown where both years have at least {metrics.home.crime_trend.min_type_count} crimes of that type.
              </p>
              <CrimeTypes trend={crime.trend} />
              <p className="mt-3 text-sm text-muted-foreground">
                From police.uk, as totals for the area, never places on a street. Fewer is better, but a rise can also mean more crime is being reported.
              </p>
            </Shell>
          )}
        </ul>
      )}
    </WhenReady>
  );
}

export function SchoolsPanel() {
  return (
    <ul className="mt-4 flex flex-col gap-3">
      <SoonCard title="Schools nearby" will="Nearby schools with their latest inspection and the date." basis="From Ofsted and the Department for Education." />
    </ul>
  );
}

export function PropertyPanel() {
  return (
    <ul className="mt-4 flex flex-col gap-3">
      <SoonCard title="Flood risk and conservation" will="Whether your home is in a flood zone, at risk of surface water flooding, or in a conservation area." basis="From the Environment Agency and Historic England." />
      <SoonCard title="Council planning" will="A link to your council’s planning search, to see applications near you." basis="From your council’s own website." />
      <SoonCard title="Live flood warnings" will="Current Environment Agency alerts for your area." badge="Planned" />
      <SoonCard title="Your energy certificate" will="Rating, suggested improvements and expiry." badge="Planned" />
      <SoonCard title="Brownfield sites and restrictions" will="Sites and rules that may affect your home." badge="Planned" />
    </ul>
  );
}

export function TrackersPanel() {
  return (
    <ul className="mt-4 flex flex-col gap-3">
      <SoonCard title="Home trackers" will="Renewals and dates that matter, like insurance, boiler service and your energy certificate, with reminders." badge="Planned" />
    </ul>
  );
}
