import { describe, expect, it } from 'vitest';
import { metrics } from '../src';
import { roundPrice, summariseSales, summariseTrend, type HpiRow, type SaleRow } from '../src/home-summary';

const sale = (n: number, price = 300000): SaleRow => ({ price, date: `2026-0${(n % 9) + 1}-1${n % 9}`, type: 'S', street: `Road ${n}` });

describe('sales near a home', () => {
  it('shows no median below the minimum sample, but still lists the sales', () => {
    const card = summariseSales(Array.from({ length: metrics.prices.min_sales - 1 }, (_, i) => sale(i)));
    expect(card.median).toBeNull();
    expect(card.total).toBe(metrics.prices.min_sales - 1);
    expect(card.recent.length).toBe(metrics.prices.min_sales - 1);
  });

  it('shows a rounded median with its sample size once there are enough', () => {
    const rows = Array.from({ length: metrics.prices.min_sales }, (_, i) => sale(i, 300000 + i * 1000));
    const card = summariseSales(rows);
    expect(card.median).toEqual({ price: roundPrice(303500), sales: metrics.prices.min_sales });
    expect(card.median!.price % metrics.prices.round_to_gbp).toBe(0);
  });

  it('lists the newest first and no more than a few', () => {
    const card = summariseSales(Array.from({ length: 30 }, (_, i) => sale(i)));
    expect(card.recent.length).toBeLessThan(30);
    const dates = card.recent.map((s) => s.date);
    expect([...dates].sort().reverse()).toEqual(dates);
  });

  it('never carries a house number', () => {
    const [first] = summariseSales([{ price: 1, date: '2026-01-01', type: 'D', street: 'High Street', paon: '12', saon: 'Flat 2' } as SaleRow]).recent;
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
