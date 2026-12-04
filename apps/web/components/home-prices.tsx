'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { formatDistanceM, metrics } from '@app/shared';
import { changeText, monthText, poundsText, saleDateText, streetText, type HomeSale, type HomeSummary, type HouseTypeLetter, type HpiType } from '@app/shared/home-summary';
import { DotChart, LineChart } from '@/components/home-charts';
import { Shell } from '@/components/home-shell';
import { cn } from '@/lib/utils';
import { useUnits } from '@/lib/units';

// The Prices tab (§6.5, §6.7): a chart that leads into its table, for the council area's price trend and for the sales nearby.
// Moving on a chart picks the same month or sale in the table under it, and picking a row picks it on the chart.

export const TYPE_NAMES: Record<HpiType, string> = { A: 'All homes', ...metrics.prices.property_types };

/** A row of choices where one is on, like the house-type buttons on the map. */
function Choices<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { id: T; text: string }[]; value: T; onChange: (id: T) => void }) {
  return (
    <div role="group" aria-label={label} className="mt-2 flex flex-wrap gap-1.5">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={option.id === value}
          onClick={() => onChange(option.id)}
          className={cn('min-h-9 rounded-full border px-3 text-xs font-bold', option.id === value ? 'border-primary bg-accent text-primary' : 'border-border text-foreground')}
        >
          {option.text}
        </button>
      ))}
    </div>
  );
}

/** Keeps a list's picked row in view when the pick came from somewhere else (the chart). */
export function useRowInView(container: React.RefObject<HTMLElement | null>, key: string | number | null, open: boolean) {
  useEffect(() => {
    const box = container.current;
    const row = box?.querySelector<HTMLElement>('[data-picked="true"]');
    if (!box || !row || !open) return;
    // Where the row sits within the scrolling list, leaving room for the heading row that stays at the top.
    const top = row.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    const heading = 40;
    if (top - heading < box.scrollTop) box.scrollTo({ top: Math.max(0, top - heading) });
    else if (top + row.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTo({ top: top + row.offsetHeight - box.clientHeight });
  }, [container, key, open]);
}

export function Reveal({ open, onToggle, shown, hidden, children }: { open: boolean; onToggle: () => void; shown: string; hidden: string; children: ReactNode }) {
  return (
    <>
      <button type="button" aria-expanded={open} onClick={onToggle} className="mt-3 flex min-h-11 w-full items-center justify-between rounded-full bg-accent px-4 text-sm font-bold text-primary">
        {open ? shown : hidden}
        <span aria-hidden="true">{open ? '⌃' : '›'}</span>
      </button>
      {open && children}
    </>
  );
}

function TrendCard({ summary }: { summary: HomeSummary }) {
  const { trend } = summary;
  const types = (['A', 'D', 'S', 'T', 'F'] as const).filter((t) => trend.series[t]?.length);
  const [type, setType] = useState<HpiType>(types[0] ?? 'A');
  const points = trend.series[type] ?? [];
  const [picked, setPicked] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const index = picked !== null && picked < points.length ? picked : points.length - 1;
  useRowInView(list, index, open);

  if (!types.length) {
    return <Shell title="Local price trend"><p className="mt-1 text-sm">The price index isn’t available for this council area yet.</p></Shell>;
  }
  const at = points[index]!;
  const before = points.find((p) => p.month === `${Number(at.month.slice(0, 4)) - 1}${at.month.slice(4)}`);
  const change = before ? Math.round(((at.averagePrice - before.averagePrice) / before.averagePrice) * 100) : null;
  const rows = [...points].map((p, i) => ({ p, i })).reverse();
  return (
    <Shell title="Local price trend">
      <Choices label="Type of home" options={types.map((t) => ({ id: t, text: TYPE_NAMES[t] }))} value={type} onChange={(t) => { setType(t); setPicked(null); }} />
      <p aria-live="polite" className="mt-3 text-sm">
        <span className="font-bold">{poundsText(at.averagePrice)}</span> average in {monthText(at.month)}
        {changeText(change) && <span className="text-muted-foreground">, {changeText(change)}</span>}
        {at.provisional && <span className="text-muted-foreground"> (provisional)</span>}
      </p>
      <LineChart
        points={points.map((p) => ({ label: p.month, value: p.averagePrice }))}
        selected={index}
        onSelect={setPicked}
        label={`Average price for ${TYPE_NAMES[type].toLowerCase()} in your council area, by month`}
      />
      <p className="mt-1 text-sm text-muted-foreground">UK House Price Index for your council area. The latest months are provisional and may be revised. This isn’t a valuation of your home.</p>
      <Reveal open={open} onToggle={() => setOpen(!open)} shown="Hide monthly figures" hidden="See monthly figures">
        <div ref={list} tabIndex={0} role="region" aria-label="Monthly average prices" className="relative mt-2 max-h-72 overflow-y-auto rounded-md border border-border">
          <table className="w-full text-sm">
            <caption className="sr-only">Average price by month, newest first</caption>
            <thead className="sticky top-0 bg-background text-left text-xs text-muted-foreground">
              <tr><th scope="col" className="px-3 py-2 font-bold">Month</th><th scope="col" className="px-3 py-2 text-right font-bold">Average price</th></tr>
            </thead>
            <tbody>
              {rows.map(({ p, i }) => (
                <tr key={p.month} data-picked={i === index} className={cn('border-t border-border', i === index && 'bg-accent')}>
                  <th scope="row" className="font-normal">
                    <button type="button" aria-current={i === index} onClick={() => setPicked(i)} className="min-h-11 w-full px-3 text-left">{monthText(p.month)}{p.provisional && <span className="text-muted-foreground"> · provisional</span>}</button>
                  </th>
                  <td className="px-3 text-right font-bold">{poundsText(p.averagePrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Reveal>
    </Shell>
  );
}

const SALE_TYPES = [{ id: 'A', text: 'All homes' }, ...(['D', 'S', 'T', 'F'] as const).map((t) => ({ id: t, text: metrics.prices.property_types[t] }))] as const;

/** The sales card. `startOpen` opens the list straight away (from "See all nearby sales" on the summary). */
function SalesCard({ summary, startOpen }: { summary: HomeSummary; startOpen: boolean }) {
  const units = useUnits();
  const { sales } = summary;
  const [type, setType] = useState<HpiType>('A');
  const [picked, setPicked] = useState<number | null>(null);
  const [open, setOpen] = useState(startOpen);
  const list = useRef<HTMLDivElement>(null);
  const shown = useMemo(() => sales.sales.map((sale, id) => ({ sale, id })).filter(({ sale }) => type === 'A' || sale.type === (type as HouseTypeLetter)), [sales.sales, type]);
  const pickedSale = picked !== null ? shown.find((s) => s.id === picked) : undefined;
  useRowInView(list, pickedSale?.id ?? null, open);

  const times = shown.map(({ sale }) => Date.parse(sale.date));
  const to = Math.max(...times, 0);
  const from = to - sales.months * 30.44 * 86_400_000;
  const select = (id: number) => { setPicked(id); setOpen(true); };
  const basis = sales.median
    ? <><span className="font-bold">Typical price nearby: {poundsText(sales.median.price)}</span>, based on {sales.median.sales} sales within {formatDistanceM(sales.radiusM, units)} in the last {sales.months} months.</>
    : <>{sales.total === 0 ? 'No recorded sales' : `Only ${sales.total} recorded ${sales.total === 1 ? 'sale' : 'sales'}`} within {formatDistanceM(sales.radiusM, units)} in the last {sales.months} months, too few to give a typical price.</>;
  return (
    <Shell title="Recent sales nearby">
      <p className="mt-1 text-sm">{basis}</p>
      {sales.sales.length > 0 && (
        <>
          <Choices label="Type of home" options={SALE_TYPES} value={type} onChange={(t) => { setType(t); setPicked(null); }} />
          <p aria-live="polite" className="mt-3 min-h-5 text-sm">
            {pickedSale ? (
              <><span className="font-bold">{poundsText(pickedSale.sale.price)}</span> <span className="text-muted-foreground">{saleLine(pickedSale.sale)}</span></>
            ) : <span className="text-muted-foreground">{shown.length} {shown.length === 1 ? 'sale' : 'sales'}. Tap a dot to see it.</span>}
          </p>
          {shown.length > 0 ? (
            <DotChart
              points={shown.map(({ sale, id }) => ({ id, x: Date.parse(sale.date), value: sale.price }))}
              selected={pickedSale?.id ?? null}
              onSelect={select}
              median={type === 'A' ? sales.median?.price ?? null : null}
              from={from}
              to={to}
              label={`Each sale of ${type === 'A' ? 'a home' : TYPE_NAMES[type].toLowerCase()} within ${formatDistanceM(sales.radiusM, units)}, by date and price`}
            />
          ) : <p className="mt-2 text-sm">No sales of this type nearby.</p>}
          <Reveal open={open} onToggle={() => setOpen(!open)} shown="Hide nearby sales" hidden={`See all nearby sales (${shown.length})`}>
            <div ref={list} tabIndex={0} role="region" aria-label="Nearby sales" className="mt-2 max-h-96 overflow-y-auto rounded-md border border-border">
              <table className="w-full text-sm">
                <caption className="sr-only">Sales near your home, newest first</caption>
                <thead className="sticky top-0 bg-background text-left text-xs text-muted-foreground">
                  <tr><th scope="col" className="px-3 py-2 font-bold">Sale</th><th scope="col" className="px-3 py-2 text-right font-bold">Date</th></tr>
                </thead>
                <tbody>
                  {shown.map(({ sale, id }) => (
                    <tr key={id} data-picked={id === pickedSale?.id} className={cn('border-t border-border', id === pickedSale?.id && 'bg-accent')}>
                      <th scope="row" className="font-normal">
                        <button type="button" aria-current={id === pickedSale?.id} onClick={() => setPicked(id)} className="min-h-11 w-full px-3 py-1.5 text-left">
                          <span className="block font-bold">{poundsText(sale.price)}</span>
                          <span className="block text-xs text-muted-foreground">{saleLine(sale)}</span>
                        </button>
                      </th>
                      <td className="px-3 text-right whitespace-nowrap text-muted-foreground">{saleDateText(sale.date)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Reveal>
        </>
      )}
      <p className="mt-2 text-sm text-muted-foreground">From HM Land Registry. Standard sales of houses and flats; the latest may take a few weeks to appear.</p>
    </Shell>
  );
}

const saleLine = (sale: HomeSale) => `${metrics.prices.property_types[sale.type]}${sale.street ? `, ${streetText(sale.street)}` : ''}`;

export function PricesPanel({ summary, openSales }: { summary: HomeSummary; openSales: boolean }) {
  return (
    <ul className="mt-4 flex flex-col gap-3">
      <TrendCard summary={summary} />
      <SalesCard summary={summary} startOpen={openSales} />
    </ul>
  );
}
