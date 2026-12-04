import { describe, expect, it } from 'vitest';
import { metrics } from '../src';
import { SALES_KEPT, compactPounds, crimeAreaText, crimeDirection, crimeIsGood, crimeSentence, niceScale, outlierCeiling, roundPrice, parseVisit, snapshotOf, summariseCrime, summariseSales, summariseTrend, type CrimeRow, type HomeSummary, type HpiRow, type SaleRow, type VisitSnapshot, whatsNew } from '../src/home-summary';

const sale = (n: number, price = 300000): SaleRow => ({ price, date: `2026-0${(n % 9) + 1}-1${n % 9}`, type: 'S', street: `Road ${n}` });

describe('sales near a home', () => {
  it('shows no median below the minimum sample, but still lists the sales', () => {
    const card = summariseSales(Array.from({ length: metrics.prices.min_sales - 1 }, (_, i) => sale(i)));
    expect(card.median).toBeNull();
    expect(card.total).toBe(metrics.prices.min_sales - 1);
    expect(card.sales.length).toBe(metrics.prices.min_sales - 1);
  });

  it('shows a rounded median with its sample size once there are enough', () => {
    const rows = Array.from({ length: metrics.prices.min_sales }, (_, i) => sale(i, 300000 + i * 1000));
    const card = summariseSales(rows);
    expect(card.median).toEqual({ price: roundPrice(303500), sales: metrics.prices.min_sales });
    expect(card.median!.price % metrics.prices.round_to_gbp).toBe(0);
  });

  it('lists every sale newest first, up to a cap, while the median still uses them all', () => {
    const rows = Array.from({ length: SALES_KEPT + 50 }, (_, i) => sale(i));
    const card = summariseSales(rows);
    expect(card.sales.length).toBe(SALES_KEPT);
    expect(card.total).toBe(rows.length);
    expect(card.median!.sales).toBe(rows.length);
    const dates = card.sales.map((s) => s.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it('never carries a house number', () => {
    const [first] = summariseSales([{ price: 1, date: '2026-01-01', type: 'D', street: 'High Street', paon: '12', saon: 'Flat 2' } as SaleRow]).sales;
    expect(Object.keys(first!).sort()).toEqual(['date', 'price', 'street', 'type']);
  });

  it('gives the radius and window from the settings file', () => {
    const card = summariseSales([]);
    expect(card.radiusM).toBe(metrics.home.sales_radius_m);
    expect(card.months).toBe(metrics.prices.window_months);
  });
});

const hpi = (month: string, type: HpiRow['type'], averagePrice: number, provisional = false): HpiRow => ({ month, type, averagePrice, provisional });

describe('local price trend', () => {
  it('compares the latest month with the same month a year earlier', () => {
    const card = summariseTrend('E09000006', [hpi('2025-09-01', 'A', 400000), hpi('2026-09-01', 'A', 420000, true), hpi('2026-08-01', 'A', 1)]);
    expect(card.figures).toEqual([{ type: 'A', month: '2026-09', averagePrice: 420000, changePct: 5, provisional: true }]);
    expect(card.series.A!.map((p) => p.month)).toEqual(['2025-09', '2026-08', '2026-09']); // oldest first
  });

  it('leaves the change out when the year-earlier month is missing', () => {
    const [figure] = summariseTrend('E09000006', [hpi('2026-09-01', 'D', 700000)]).figures;
    expect(figure!.changePct).toBeNull();
  });

  it('orders all types first, then detached, semi, terraced, flats, and skips types with no data', () => {
    const rows = (['F', 'T', 'A', 'D'] as const).map((t) => hpi('2026-09-01', t, 1));
    expect(summariseTrend('x', rows).figures.map((f) => f.type)).toEqual(['A', 'D', 'T', 'F']);
  });
});

import { changeText, monthText, poundsText, saleDateText, streetText } from '../src/home-summary';

describe('how figures are written', () => {
  it('writes prices, dates and months plainly', () => {
    expect(poundsText(545000)).toBe('£545,000');
    expect(saleDateText('2026-09-08')).toBe('8 Sep 2026');
    expect(monthText('2026-01')).toBe('Jan 2026');
  });
  it('turns capital-letter street names into names', () => {
    expect(streetText('WIDMORE ROAD')).toBe('Widmore Road');
    expect(streetText("ST JOHN'S WAY")).toBe("St John's Way");
    expect(streetText("O'BRIEN ROAD")).toBe("O'Brien Road");
    expect(streetText('KING-EDWARD CLOSE')).toBe('King-Edward Close');
  });
  it('describes a change over the year', () => {
    expect(changeText(3)).toBe('up 3% in the year');
    expect(changeText(-1)).toBe('down 1% in the year');
    expect(changeText(0)).toBe('about the same over the year');
    expect(changeText(null)).toBeNull();
  });
});

describe('chart scales', () => {
  it('gives clean steps that cover the data', () => {
    const scale = niceScale(197000, 1150000);
    expect(scale.min).toBeLessThanOrEqual(197000);
    expect(scale.max).toBeGreaterThanOrEqual(1150000);
    expect(scale.ticks[0]).toBe(scale.min);
    expect(scale.ticks.at(-1)).toBe(scale.max);
    const steps = scale.ticks.slice(1).map((t, i) => t - scale.ticks[i]!);
    expect(new Set(steps).size).toBe(1); // evenly spaced
    expect(scale.ticks.length).toBeLessThanOrEqual(7);
  });
  it('copes with a flat series', () => {
    const scale = niceScale(500000, 500000);
    expect(scale.min).toBeLessThan(500000);
    expect(scale.max).toBeGreaterThan(500000);
  });
  it('writes short prices for an axis', () => {
    expect(compactPounds(520000)).toBe('£520k');
    expect(compactPounds(1100000)).toBe('£1.1m');
    expect(compactPounds(462500)).toBe('£462.5k');
  });
});

describe('outlier ceiling', () => {
  const usual = [300, 320, 340, 360, 380, 400, 420, 440, 460, 480].map((k) => k * 1000);
  it('cuts off a few very high prices but keeps the usual spread', () => {
    const cap = outlierCeiling([...usual, 2_650_000, 2_200_000]);
    expect(cap).toBeGreaterThan(Math.max(...usual));
    expect(cap).toBeLessThan(2_200_000);
  });
  it('cuts nothing off when there are few sales', () => {
    expect(outlierCeiling([100, 200, 9_000_000])).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('the recorded-crime trend', () => {
  const row = (over: Partial<CrimeRow> = {}): CrimeRow => ({
    level: 'oa', crimesRecent: 60, crimesBefore: 50, residents: 400, rateRecent: 150, rateBefore: 125, gaps: false, ...over,
  });

  it('says higher, lower or about the same, with a margin so noise is not called change', () => {
    expect(crimeDirection(100, 104)).toBe('same');
    expect(crimeDirection(100, 96)).toBe('same');
    expect(crimeDirection(100, 106)).toBe('higher');
    expect(crimeDirection(100, 90)).toBe('lower');
    expect(crimeDirection(0, 0)).toBe('same');
  });

  it('works out the change and keeps the basis', () => {
    const card = summariseCrime(row());
    expect(card.trend).toMatchObject({ level: 'oa', direction: 'higher', change: 0.2, crimesRecent: 60, crimesBefore: 50, gaps: false });
  });

  it('shows no trend where the data pipeline found too little, or the row is missing', () => {
    expect(summariseCrime(undefined).trend).toBeNull();
    expect(summariseCrime(row({ level: null, rateRecent: null, rateBefore: null, crimesRecent: null, crimesBefore: null })).trend).toBeNull();
  });

  it('refuses a trend that rests on too few crimes in a period', () => {
    expect(summariseCrime(row({ crimesBefore: 19 })).trend).toBeNull();
    expect(summariseCrime(row({ crimesRecent: 19 })).trend).toBeNull();
  });

  it('writes the result in plain words', () => {
    expect(crimeSentence(summariseCrime(row({ rateRecent: 126 })).trend!)).toBe('About the same as the 12 months before');
    expect(crimeSentence(summariseCrime(row()).trend!)).toBe('Higher than the 12 months before (up 20%)');
    expect(crimeSentence(summariseCrime(row({ rateRecent: 100 })).trend!)).toBe('Lower than the 12 months before (down 20%)');
    expect(crimeAreaText('lsoa')).toBe('your neighbourhood');
  });

  it('lists the types of crime with their share, and only calls a change where both periods are big enough', () => {
    const card = summariseCrime(row({ types: [
      { category: 'Burglary', recent: 10, before: 20 },
      { category: 'Shoplifting', recent: 60, before: 40 },
      { category: 'Bicycle theft', recent: 3, before: 9 },
      { category: 'Drugs', recent: 0, before: 0 },
    ] }));
    const types = card.trend!.types;
    expect(types.map((t) => t.category)).toEqual(['Shoplifting', 'Burglary', 'Bicycle theft']); // biggest first, empty ones left out
    expect(types[0]).toMatchObject({ recent: 60, before: 40, direction: 'higher' });
    expect(types[0]!.share).toBeCloseTo(60 / 73);
    expect(types[1]!.direction).toBe('lower');
    expect(types[2]!.direction).toBeNull(); // only 3 this year
    expect(summariseCrime(row()).trend!.types).toEqual([]);
  });

  it('treats fewer crimes as good and more as bad', () => {
    expect(crimeIsGood('lower')).toBe(true);
    expect(crimeIsGood('higher')).toBe(false);
    expect(crimeIsGood('same')).toBeNull();
  });

  it('lists each month, and leaves a gap where a force supplied nothing', () => {
    const months = summariseCrime(row({ monthly: { first: '2025-11', counts: [5, 6, null, 7, 8] } })).trend!.months;
    expect(months.map((m) => m.month)).toEqual(['2025-11', '2025-12', '2026-01', '2026-02', '2026-03']); // across a new year
    expect(months[2]!.count).toBeNull();
    expect(summariseCrime(row()).trend!.months).toEqual([]);
  });

  it('sets the rate against the council area and England, with the same margin for "about the same"', () => {
    const { compare } = summariseCrime(row({ rateRecent: 150, ladRate: 100, englandRate: 148 })).trend!;
    expect(compare.council).toEqual({ rate: 100, direction: 'higher' });
    expect(compare.england).toEqual({ rate: 148, direction: 'same' });
    expect(summariseCrime(row({ ladRate: null, englandRate: undefined })).trend!.compare).toEqual({ council: null, england: null });
  });

  it('shows how crimes ended up only when there are enough, with shares', () => {
    const outcomes = summariseCrime(row({ outcomes: [{ outcome: 'A', count: 15 }, { outcome: 'B', count: 0 }, { outcome: 'C', count: 5 }] })).trend!.outcomes!;
    expect(outcomes.total).toBe(20);
    expect(outcomes.groups).toEqual([{ label: 'A', count: 15, share: 0.75 }, { label: 'C', count: 5, share: 0.25 }]);
    expect(summariseCrime(row({ outcomes: [{ outcome: 'A', count: 19 }] })).trend!.outcomes).toBeNull();
    expect(summariseCrime(row({ outcomes: null })).trend!.outcomes).toBeNull();
  });
});

describe('a police force that supplies no data', () => {
  it('says so, rather than that there is too little crime', () => {
    expect(summariseCrime(undefined, false).noForceData).toBe(true);
    expect(summariseCrime(undefined, false).trend).toBeNull();
    expect(summariseCrime(undefined).noForceData).toBe(false);
  });
  it('never says so where a trend is shown', () => {
    const row: CrimeRow = { level: 'oa', crimesRecent: 60, crimesBefore: 50, residents: 400, rateRecent: 150, rateBefore: 125, gaps: false };
    expect(summariseCrime(row, false).noForceData).toBe(false);
  });
});

describe('new since the last visit', () => {
  const summary = (over: { sales?: SaleRow[]; lastPriceMonth?: string; crimeLast?: string; crimeRecent?: number } = {}): HomeSummary => {
    const months = ['2026-08', '2026-09', '2026-10'].map((month) => ({ month, count: 4 }));
    const last = over.crimeLast ?? '2026-10';
    const crime = summariseCrime({
      level: 'oa', crimesRecent: 60, crimesBefore: 50, residents: 400, rateRecent: over.crimeRecent ?? 150, rateBefore: 125, gaps: false,
      monthly: { first: '2026-08', counts: months.map((m) => m.count).concat(last > '2026-10' ? [3] : []) },
    });
    return {
      dataVersion: 1, oa: 'E00000001',
      sales: summariseSales(over.sales ?? [{ price: 300000, date: '2026-09-10', type: 'S', street: 'A Road' }]),
      trend: summariseTrend('E09000008', [{ month: over.lastPriceMonth ?? '2026-09-01', type: 'A', averagePrice: 500000, provisional: false }]),
      crime,
    };
  };
  const before = (): VisitSnapshot => snapshotOf(summary(), '2026-11-01');

  it('has nothing to say when nothing changed', () => {
    expect(whatsNew(summary(), before())).toEqual([]);
  });
  it('counts sales dated after the newest one seen', () => {
    const sales: SaleRow[] = [
      { price: 1, date: '2026-11-20', type: 'S', street: null }, { price: 2, date: '2026-11-02', type: 'D', street: null },
      { price: 3, date: '2026-09-10', type: 'S', street: null },
    ];
    expect(whatsNew(summary({ sales }), before())[0]).toEqual({ tab: 'prices', text: '2 new recorded sales nearby, the latest on 20 Nov 2026' });
  });
  it('notes a newer month of prices and of crime', () => {
    const items = whatsNew(summary({ lastPriceMonth: '2026-10-01', crimeLast: '2026-11' }), before());
    expect(items.map((i) => i.text)).toEqual(['Council area prices now go up to Oct 2026', 'Recorded crime now goes up to Nov 2026']);
  });
  it('notes a changed crime trend', () => {
    const items = whatsNew(summary({ crimeRecent: 100 }), before());
    expect(items).toHaveLength(1);
    expect(items[0]!.text).toContain('lower than the year before, it was higher than');
  });
  it('says nothing about a figure it had not seen before', () => {
    const first: VisitSnapshot = { visited: '2026-11-01', latestSale: null, priceMonth: null, crimeMonth: null, crimeDirection: null };
    expect(whatsNew(summary(), first)).toEqual([]);
  });
  it('reads back what it stored, and ignores anything else', () => {
    const snapshot = before();
    expect(parseVisit(JSON.stringify({ oa: 'E00000001', snapshot }))).toEqual({ oa: 'E00000001', snapshot });
    expect(parseVisit('{"oa":"E00000001","snapshot":{"visited":"yesterday"}}')).toBeNull();
    expect(parseVisit('not json')).toBeNull();
    expect(parseVisit(null)).toBeNull();
  });
});
