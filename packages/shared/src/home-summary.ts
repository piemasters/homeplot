import { metrics } from './generated/metrics';

// The My Home dashboard's figures for one Output Area (§6.5). The server works them out from rows it reads; these pure functions
// hold the rules (minimum samples, rounding, what counts as a year) so they can be tested without a database.

export type HouseTypeLetter = 'D' | 'S' | 'T' | 'F';
export type HpiType = 'A' | HouseTypeLetter;

/** A recent sale near the home. Public records, shown as in the area panel: no house number, only the street. */
export interface HomeSale {
  date: string; // yyyy-mm-dd
  price: number;
  type: HouseTypeLetter;
  street: string | null;
}

export interface SalesCard {
  radiusM: number;
  months: number;
  /** How many sales in the window within the radius (not only the ones listed). */
  total: number;
  /** The median of those sales, only when there are enough of them (§6.1); otherwise null. */
  median: { price: number; sales: number } | null;
  /** The most recent few. */
  recent: HomeSale[];
}

export interface SaleRow { price: number; date: string; type: HouseTypeLetter; street: string | null }

const SALES_LISTED = 8;

const middle = (sorted: number[]): number => {
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
};

/** Rounds a price the way the map does (to the nearest £1,000), so a median doesn't look more exact than it is. */
export const roundPrice = (price: number): number => Math.round(price / metrics.prices.round_to_gbp) * metrics.prices.round_to_gbp;

/** The sales card from the sales within the radius over the window, newest first or not. */
export function summariseSales(rows: readonly SaleRow[]): SalesCard {
  const sorted = [...rows].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const prices = rows.map((row) => row.price).sort((a, b) => a - b);
  const enough = prices.length >= metrics.prices.min_sales;
  return {
    radiusM: metrics.home.sales_radius_m,
    months: metrics.prices.window_months,
    total: rows.length,
    median: enough ? { price: roundPrice(middle(prices)), sales: prices.length } : null,
    recent: sorted.slice(0, SALES_LISTED).map(({ date, price, type, street }) => ({ date, price, type, street })),
  };
}

export interface HpiRow {
  month: string; // yyyy-mm-dd, the first of the month
  type: HpiType;
  averagePrice: number;
  provisional: boolean;
}

export interface TrendFigure {
  type: HpiType;
  /** The latest month of the series, yyyy-mm. */
  month: string;
  averagePrice: number;
  /** Change since the same month a year earlier, in whole per cent. Null if that month isn't in the series. */
  changePct: number | null;
  /** The latest months are revised as late sales arrive (§2). */
  provisional: boolean;
}

export interface TrendCard {
  /** The council area the index is for. The figure is never about the home's own street. */
  areaCode: string;
  figures: TrendFigure[];
}

const TYPE_ORDER: readonly HpiType[] = ['A', 'D', 'S', 'T', 'F'];

const monthOf = (date: string) => date.slice(0, 7);

const yearBefore = (month: string): string => `${Number(month.slice(0, 4)) - 1}${month.slice(4)}`;

/** The price trend card: the latest average price for each type of home and how it compares with a year before. */
export function summariseTrend(areaCode: string, rows: readonly HpiRow[]): TrendCard {
  const figures: TrendFigure[] = [];
  for (const type of TYPE_ORDER) {
    const series = rows.filter((row) => row.type === type);
    if (!series.length) continue;
    const latest = series.reduce((a, b) => (a.month >= b.month ? a : b));
    const before = series.find((row) => monthOf(row.month) === yearBefore(monthOf(latest.month)));
    figures.push({
      type,
      month: monthOf(latest.month),
      averagePrice: latest.averagePrice,
      changePct: before && before.averagePrice > 0 ? Math.round(((latest.averagePrice - before.averagePrice) / before.averagePrice) * 100) : null,
      provisional: latest.provisional,
    });
  }
  return { areaCode, figures };
}

/** What `/api/home/summary` returns. Everything is public data for the area; nothing is about the visitor. */
export interface HomeSummary {
  /** The data version the figures come from, so a cache can be keyed to it. */
  dataVersion: number;
  oa: string;
  sales: SalesCard;
  trend: TrendCard;
}

// How the figures are written on a card.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "£545,000". */
export const poundsText = (pounds: number): string => `£${Math.round(pounds).toLocaleString('en-GB')}`;

/** "18 Sep 2026" from "2026-09-18". */
export const saleDateText = (date: string): string => `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

/** "Sep 2026" from "2026-09". */
export const monthText = (month: string): string => `${MONTHS[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`;

/** Registered street names come in capitals: "WIDMORE ROAD" is shown as "Widmore Road". */
export const streetText = (street: string): string =>
  street
    .toLowerCase()
    .replace(/(^|[\s-])([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase())
    .replace(/\b([OD]')([a-z])/g, (_, before: string, letter: string) => before + letter.toUpperCase()); // O'Brien, but St John's

/** "up 3% in the year", "down 1% in the year" or "about the same over the year". */
export function changeText(changePct: number | null): string | null {
  if (changePct === null) return null;
  if (changePct === 0) return 'about the same over the year';
  return `${changePct > 0 ? 'up' : 'down'} ${Math.abs(changePct)}% in the year`;
}
