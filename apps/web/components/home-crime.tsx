'use client';

import { useRef, useState } from 'react';
import { metrics } from '@app/shared';
import { crimeAreaText, crimeIsGood, crimeSentence, crimeWord, monthText, type CrimeCard, type CrimeDirection } from '@app/shared/home-summary';
import { LineChart } from '@/components/home-charts';
import { Reveal, useRowInView } from '@/components/home-prices';
import { Shell, WhenReady, type SummaryState } from '@/components/home-shell';
import { cn } from '@/lib/utils';

// The Safety tab (§6.5): the recorded-crime trend, how it compares, the months, the types and how crimes ended up. Always
// "recorded crime", always totals for an area (never places on a street), and a note where the figures rest on a larger area.

type Trend = NonNullable<CrimeCard['trend']>;

const count = (n: number): string => n.toLocaleString('en-GB');
const per1000 = (rate: number): string => `${rate.toLocaleString('en-GB', { maximumFractionDigits: 1 })} per 1,000 residents`;

/**
 * An arrow and a word for a change in crime: down and green is good, up and red is bad, level is neither. The word and the arrow
 * carry the meaning too, so it never rests on colour alone.
 */
export function CrimeChange({ direction, word = crimeWord(direction) }: { direction: CrimeDirection; word?: string }) {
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

/** Rows of a name, a figure and a bar from zero, so a difference is drawn the size it really is. */
function BarRows({ label, rows, top }: { label: string; rows: { key: string; name: string; figure: string; detail?: string; value: number; strong?: boolean }[]; top: number }) {
  return (
    <ul aria-label={label} className="mt-3 flex flex-col gap-3">
      {rows.map((row) => (
        <li key={row.key}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 font-bold">{row.name}</span>
            <span className="flex-none text-right"><span className="font-bold">{row.figure}</span>{row.detail && <span className="text-muted-foreground"> {row.detail}</span>}</span>
          </div>
          <div aria-hidden="true" className="mt-1 h-2 rounded-r-sm bg-border">
            <div className={cn('h-2 rounded-r-sm', row.strong === false ? 'bg-muted-foreground' : 'bg-primary')} style={{ width: `${Math.max(2, (row.value / (top || 1)) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function ComparedWith({ trend }: { trend: Trend }) {
  const { council, england } = trend.compare;
  if (!council && !england) return null;
  const rows = [
    { key: 'you', name: `Your ${crimeAreaText(trend.level).replace('your ', '')}`, figure: per1000(trend.rateRecent), value: trend.rateRecent },
    ...(council ? [{ key: 'council', name: 'Your council area', figure: per1000(council.rate), value: council.rate, strong: false }] : []),
    ...(england ? [{ key: 'england', name: 'England', figure: per1000(england.rate), value: england.rate, strong: false }] : []),
  ];
  const top = Math.max(...rows.map((r) => r.value));
  return (
    <div className="mt-4 border-t border-border pt-3">
      <h3 className="text-sm font-extrabold">Compared with the rest of the country</h3>
      <p className="mt-1 text-sm text-muted-foreground">The latest 12 months, as a rate so areas of different sizes can be compared.</p>
      <BarRows label="Recorded crime compared with the council area and England" rows={rows} top={top} />
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {council && <span><CrimeChange direction={council.direction} word={council.direction === 'same' ? 'About the same as' : `${crimeWord(council.direction)} than`} /> your council area</span>}
        {england && <span><CrimeChange direction={england.direction} word={england.direction === 'same' ? 'About the same as' : `${crimeWord(england.direction)} than`} /> England</span>}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        Rates count the people who live there, so busy town centres and areas with few residents can look high.
        {!council && ' Your council area’s police force doesn’t supply data, so it isn’t shown.'}
      </p>
    </div>
  );
}

function TrendCard({ trend }: { trend: Trend }) {
  return (
    <Shell title="Recorded crime">
      <p className="mt-1 text-2xl font-extrabold"><CrimeChange direction={trend.direction} /></p>
      <p className="text-sm">{crimeSentence(trend)}</p>
      <BarRows
        label="Recorded crime in the two periods"
        top={Math.max(trend.rateRecent, trend.rateBefore)}
        rows={[
          { key: 'now', name: 'Latest 12 months', figure: per1000(trend.rateRecent), detail: `· ${count(trend.crimesRecent)} crimes`, value: trend.rateRecent },
          { key: 'before', name: 'The 12 months before', figure: per1000(trend.rateBefore), detail: `· ${count(trend.crimesBefore)} crimes`, value: trend.rateBefore, strong: false },
        ]}
      />
      <ComparedWith trend={trend} />
      <p className="mt-3 text-sm text-muted-foreground">
        Recorded crime for {crimeAreaText(trend.level)}, about {count(trend.residents)} residents.
        {trend.level !== 'oa' && ' Your own area has too few recorded crimes to compare fairly, so the larger area is used.'}
        {trend.gaps && ' A police force here didn’t report every month, so its figures are scaled up to a full year.'}
      </p>
      <p className="mt-1 text-sm text-muted-foreground">
        From police.uk. Crimes are placed on or near a street to protect privacy, and anti-social behaviour isn’t counted. A small change isn’t shown as higher or lower.
      </p>
    </Shell>
  );
}

/** The crimes in each month as a line from zero, with the months in a table under it that follows the pick. */
function MonthsCard({ trend }: { trend: Trend }) {
  const { months } = trend;
  const [picked, setPicked] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const index = picked !== null && picked < months.length ? picked : months.length - 1;
  useRowInView(list, index, open);
  if (months.length < 2) return null;
  const at = months[index]!;
  const missing = months.filter((m) => m.count === null).length;
  const rows = months.map((m, i) => ({ m, i })).reverse();
  return (
    <Shell title="Crimes month by month">
      <p aria-live="polite" className="mt-3 text-sm">
        {at.count === null
          ? <span>No figures for {monthText(at.month)}: the police force didn’t supply them.</span>
          : <><span className="font-bold">{count(at.count)} {at.count === 1 ? 'crime' : 'crimes'}</span> recorded in {monthText(at.month)}</>}
      </p>
      <LineChart
        points={months.map((m) => ({ label: m.month, value: m.count }))}
        selected={index}
        onSelect={setPicked}
        label={`Recorded crimes for ${crimeAreaText(trend.level)}, by month`}
        format={count}
        zero
      />
      <p className="mt-1 text-sm text-muted-foreground">
        Recorded crimes in each of the last {months.length} months for {crimeAreaText(trend.level)}. Crime often rises and falls with the seasons, so compare the same months in different years.
        {missing > 0 && ` ${missing === 1 ? 'One month is' : `${missing} months are`} missing because a police force didn’t supply them, so the line has a gap.`}
      </p>
      <Reveal open={open} onToggle={() => setOpen(!open)} shown="Hide monthly figures" hidden="See monthly figures">
        <div ref={list} tabIndex={0} role="region" aria-label="Recorded crimes by month" className="relative mt-2 max-h-72 overflow-y-auto rounded-md border border-border">
          <table className="w-full text-sm">
            <caption className="sr-only">Recorded crimes by month, newest first</caption>
            <thead className="sticky top-0 bg-background text-left text-xs text-muted-foreground">
              <tr><th scope="col" className="px-3 py-2 font-bold">Month</th><th scope="col" className="px-3 py-2 text-right font-bold">Crimes</th></tr>
            </thead>
            <tbody>
              {rows.map(({ m, i }) => (
                <tr key={m.month} data-picked={i === index} className={cn('border-t border-border', i === index && 'bg-accent')}>
                  <th scope="row" className="font-normal">
                    <button type="button" aria-current={i === index} onClick={() => setPicked(i)} className="min-h-11 w-full px-3 text-left">{monthText(m.month)}</button>
                  </th>
                  <td className={cn('px-3 text-right', m.count === null ? 'text-muted-foreground' : 'font-bold')}>{m.count === null ? 'Not supplied' : count(m.count)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Reveal>
    </Shell>
  );
}

/** One line per type of crime: its name, how many, its share of the latest period as a bar, and the change from the period before. */
function TypesCard({ trend }: { trend: Trend }) {
  const top = Math.max(...trend.types.map((t) => t.share), 0.01);
  return (
    <Shell title="Types of recorded crime">
      <p className="mt-1 text-sm text-muted-foreground">
        Crimes in the latest 12 months for {crimeAreaText(trend.level)}, with each type’s share of the total. A change is only shown where both years have at least {metrics.home.crime_trend.min_type_count} crimes of that type.
      </p>
      <ul aria-label="Types of recorded crime" className="mt-3 flex flex-col gap-3">
        {trend.types.map((type) => (
          <li key={type.category}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0 font-bold">{type.category}</span>
              <span className="flex-none text-right">
                <span className="font-bold">{count(type.recent)}</span> <span className="text-muted-foreground">({Math.round(type.share * 100)}%)</span>
              </span>
            </div>
            <div aria-hidden="true" className="mt-1 h-2 rounded-r-sm bg-border">
              <div className="h-2 rounded-r-sm bg-primary" style={{ width: `${Math.max(2, (type.share / top) * 100)}%` }} />
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {type.direction ? (
                <>
                  <CrimeChange direction={type.direction} word={type.direction === 'same' ? 'About the same' : type.direction === 'higher' ? 'Up' : 'Down'} />{' '}
                  from {count(type.before)} the 12 months before
                </>
              ) : (
                <>{count(type.before)} the 12 months before. Too few to call a change.</>
              )}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-muted-foreground">
        From police.uk, as totals for the area, never places on a street. Fewer is better, but a rise can also mean more crime is being reported.
      </p>
    </Shell>
  );
}

/** How the crimes of the earlier 12 months ended up, as the police last reported them. */
function OutcomesCard({ trend }: { trend: Trend }) {
  const { outcomes } = trend;
  if (!outcomes) return null;
  const top = Math.max(...outcomes.groups.map((g) => g.share), 0.01);
  return (
    <Shell title="How crimes were dealt with">
      <p className="mt-1 text-sm text-muted-foreground">
        What the police last reported for the {count(outcomes.total)} crimes recorded in {crimeAreaText(trend.level)} in the 12 months before the latest year.
        Crimes from the latest year are left out because many are still being investigated.
      </p>
      <BarRows
        label="How crimes were dealt with"
        top={top}
        rows={outcomes.groups.map((g) => ({ key: g.label, name: g.label, figure: `${Math.round(g.share * 100)}%`, detail: `· ${count(g.count)}`, value: g.share }))}
      />
      <p className="mt-3 text-sm text-muted-foreground">
        From police.uk, as the police last reported them. These aren’t court results, and “no suspect identified” is common for crimes such as theft.
      </p>
    </Shell>
  );
}

export function SafetyPanel({ state, onRetry }: { state: SummaryState; onRetry: () => void }) {
  return (
    <WhenReady state={state} onRetry={onRetry}>
      {({ crime }) => (
        <ul className="mt-4 flex flex-col gap-3">
          {crime.trend ? (
            <>
              <TrendCard trend={crime.trend} />
              <MonthsCard trend={crime.trend} />
              {crime.trend.types.length > 0 && <TypesCard trend={crime.trend} />}
              <OutcomesCard trend={crime.trend} />
            </>
          ) : crime.noForceData ? (
            <Shell title="Recorded crime">
              <p className="mt-1 text-sm">The police force for your area doesn’t supply street-level crime data, so we can’t show recorded crime here.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                This is down to the force, not your area. Crime is published nationally on police.uk, and a few forces don’t send their records.
                Areas covered by such a force have no safety score on the map either.
              </p>
            </Shell>
          ) : (
            <Shell title="Recorded crime">
              <p className="mt-1 text-sm">Not enough recorded crime to show a trend here.</p>
              <p className="mt-1 text-sm text-muted-foreground">
                A trend needs at least {metrics.home.crime_trend.min_count} recorded crimes in each of the two 12-month periods, in your area or a larger one around it.
                Some police forces don’t supply data to police.uk.
              </p>
            </Shell>
          )}
        </ul>
      )}
    </WhenReady>
  );
}
