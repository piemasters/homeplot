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
  /** Every sale in the window within the radius, newest first (up to `SALES_KEPT`), for the chart and the full list. */
  sales: HomeSale[];
}

export interface SaleRow { price: number; date: string; type: HouseTypeLetter; street: string | null }

/** The most sales sent for one home, so a very busy area can't make the answer large. The median still uses every sale. */
export const SALES_KEPT = 300;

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
    sales: sorted.slice(0, SALES_KEPT).map(({ date, price, type, street }) => ({ date, price, type, street })),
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

/** One month of a council area's index. */
export interface TrendPoint {
  /** yyyy-mm */
  month: string;
  averagePrice: number;
  provisional: boolean;
}

export interface TrendCard {
  /** The council area the index is for. The figure is never about the home's own street. */
  areaCode: string;
  figures: TrendFigure[];
  /** The months we hold for each type, oldest first, for the chart and the monthly figures. */
  series: Partial<Record<HpiType, TrendPoint[]>>;
}

const TYPE_ORDER: readonly HpiType[] = ['A', 'D', 'S', 'T', 'F'];

const monthOf = (date: string) => date.slice(0, 7);

const yearBefore = (month: string): string => `${Number(month.slice(0, 4)) - 1}${month.slice(4)}`;

/** The price trend card: the latest average price for each type of home and how it compares with a year before. */
export function summariseTrend(areaCode: string, rows: readonly HpiRow[]): TrendCard {
  const figures: TrendFigure[] = [];
  const all: Partial<Record<HpiType, TrendPoint[]>> = {};
  for (const type of TYPE_ORDER) {
    const series = rows.filter((row) => row.type === type);
    if (!series.length) continue;
    all[type] = [...series]
      .sort((a, b) => (a.month < b.month ? -1 : 1))
      .map((row) => ({ month: monthOf(row.month), averagePrice: row.averagePrice, provisional: row.provisional }));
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
  return { areaCode, figures, series: all };
}

export type CrimeLevel = 'oa' | 'lsoa' | 'msoa';
export type CrimeDirection = 'lower' | 'same' | 'higher';

/** A row of the crime trend table for the home's area, as the data pipeline wrote it. */
export interface CrimeRow {
  /** The crimes of each type in the two periods, as the pipeline wrote them (biggest first). */
  types?: { category: string; recent: number; before: number }[] | null;
  /** The crimes in each month of the window, oldest first, null for a month a force that counts here supplied nothing. */
  monthly?: { first: string; counts: (number | null)[] } | null;
  /** The rate per 1,000 residents over the latest period in the council area and in England, for comparison. */
  ladRate?: number | null;
  englandRate?: number | null;
  /** How the crimes of the earlier period ended up, in the groups from `metrics.yaml`. */
  outcomes?: { outcome: string; count: number }[] | null;
  level: CrimeLevel | null;
  crimesRecent: number | null;
  crimesBefore: number | null;
  residents: number | null;
  rateRecent: number | null;
  rateBefore: number | null;
  gaps: boolean | null;
}

/**
 * The recorded-crime trend (§6.5): the latest period against the one before, as a rate per 1,000 residents and a direction.
 * `trend` is null where there isn't enough to compare fairly; the card then says so.
 */
export interface CrimeCard {
  months: number;
  /** True where no area in the home's council area has any recorded crime, because the police force doesn't supply data (Greater Manchester Police, for one). */
  noForceData: boolean;
  trend: {
    /** The geography the figures are for: the home's own area, its neighbourhood or its wider neighbourhood. */
    level: CrimeLevel;
    direction: CrimeDirection;
    /** Change in the rate between the periods, as a fraction (0.08 is 8% higher). */
    change: number;
    rateRecent: number;
    rateBefore: number;
    crimesRecent: number;
    crimesBefore: number;
    residents: number;
    /** A police force that counts here missed some months, so its crimes were scaled up. */
    gaps: boolean;
    /** Each type of crime, biggest first. `direction` is null where a period has too few crimes of that type to compare. */
    types: CrimeType[];
    /** Each month of the window, oldest first. `count` is null where a force that counts here supplied nothing that month. */
    months: CrimeMonth[];
    /** The area's rate set against the council area's and England's, the same measure over the same latest period. */
    compare: { council: CrimeComparison | null; england: CrimeComparison | null };
    /** How the crimes of the earlier period ended up; null where there are too few to show. */
    outcomes: CrimeOutcomes | null;
  } | null;
}

export interface CrimeMonth { month: string; count: number | null }
export interface CrimeComparison { rate: number; direction: CrimeDirection }
export interface CrimeOutcomes {
  total: number;
  groups: { label: string; count: number; share: number }[];
}

const nextMonth = (month: string, by: number): string => {
  const index = Number(month.slice(0, 4)) * 12 + (Number(month.slice(5, 7)) - 1) + by;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
};

function summariseMonths(monthly: CrimeRow['monthly']): CrimeMonth[] {
  if (!monthly || !monthly.counts.length) return [];
  return monthly.counts.map((count, i) => ({ month: nextMonth(monthly.first, i), count }));
}

function summariseOutcomes(outcomes: CrimeRow['outcomes']): CrimeOutcomes | null {
  if (!outcomes) return null;
  const total = outcomes.reduce((sum, o) => sum + o.count, 0);
  // The same minimum as the trend: a handful of crimes says nothing about how crimes usually end.
  if (total < metrics.home.crime_trend.min_count) return null;
  return { total, groups: outcomes.filter((o) => o.count > 0).map((o) => ({ label: o.outcome, count: o.count, share: o.count / total })) };
}

const comparison = (rate: number, other: number | null | undefined): CrimeComparison | null =>
  other == null || other <= 0 ? null : { rate: other, direction: crimeDirection(other, rate) };

export interface CrimeType {
  category: string;
  recent: number;
  before: number;
  /** This type's share of the latest period's crimes, from 0 to 1. */
  share: number;
  direction: CrimeDirection | null;
}

/** Fewer crimes is better, so lower is good and higher is bad. Used for the arrow and its colour; "same" has neither. */
export const crimeIsGood = (direction: CrimeDirection): boolean | null => (direction === 'same' ? null : direction === 'lower');

/** Whether a rate went up, down or stayed about the same, within the threshold in `metrics.yaml` so noise isn't called change. */
export function crimeDirection(before: number, recent: number, within = metrics.home.crime_trend.about_the_same_within): CrimeDirection {
  if (before <= 0) return recent > 0 ? 'higher' : 'same';
  const change = (recent - before) / before;
  if (Math.abs(change) <= within) return 'same';
  return change > 0 ? 'higher' : 'lower';
}

function summariseTypes(types: readonly { category: string; recent: number; before: number }[]): CrimeType[] {
  const total = types.reduce((sum, t) => sum + t.recent, 0);
  const enough = metrics.home.crime_trend.min_type_count;
  return types
    .filter((t) => t.recent > 0 || t.before > 0)
    .map((t) => ({
      category: t.category,
      recent: t.recent,
      before: t.before,
      share: total > 0 ? t.recent / total : 0,
      // A change in a small count is mostly chance, so it isn't called a direction.
      direction: t.recent >= enough && t.before >= enough ? crimeDirection(t.before, t.recent) : null,
    }))
    .sort((a, b) => b.recent - a.recent || a.category.localeCompare(b.category));
}

export function summariseCrime(row: CrimeRow | null | undefined, councilHasData = true): CrimeCard {
  const months = metrics.home.crime_trend.months;
  const noForceData = !councilHasData;
  if (!row || !row.level || row.rateRecent == null || row.rateBefore == null || row.crimesRecent == null || row.crimesBefore == null || !row.residents) {
    return { months, noForceData, trend: null };
  }
  // The pipeline only gives a level when both periods have enough crimes; check again so a bad row can't show a trend.
  const enough = metrics.home.crime_trend.min_count;
  if (row.crimesRecent < enough || row.crimesBefore < enough) return { months, noForceData, trend: null };
  return {
    months,
    noForceData: false,
    trend: {
      level: row.level,
      direction: crimeDirection(row.rateBefore, row.rateRecent),
      change: row.rateBefore > 0 ? (row.rateRecent - row.rateBefore) / row.rateBefore : 0,
      rateRecent: row.rateRecent,
      rateBefore: row.rateBefore,
      crimesRecent: row.crimesRecent,
      crimesBefore: row.crimesBefore,
      residents: row.residents,
      gaps: Boolean(row.gaps),
      types: summariseTypes(row.types ?? []),
      months: summariseMonths(row.monthly),
      compare: { council: comparison(row.rateRecent, row.ladRate), england: comparison(row.rateRecent, row.englandRate) },
      outcomes: summariseOutcomes(row.outcomes),
    },
  };
}

/** What `/api/home/summary` returns. Everything is public data for the area; nothing is about the visitor. */
export interface HomeSummary {
  /** The data version the figures come from, so a cache can be keyed to it. */
  dataVersion: number;
  oa: string;
  sales: SalesCard;
  trend: TrendCard;
  crime: CrimeCard;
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

// Chart scales. Pure, so the axes can be tested.

/** A price axis: clean steps (£100k, £200k, £500k ...) that cover the data, starting at the first step at or below its lowest value. */
export function niceScale(min: number, max: number, steps = 4): { min: number; max: number; ticks: number[] } {
  if (!(max > min)) {
    const pad = Math.max(1, Math.abs(max) * 0.1);
    min -= pad;
    max += pad;
  }
  const rough = (max - min) / steps;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 2.5, 5, 10].find((m) => m * magnitude >= rough) ?? 10) * magnitude;
  const low = Math.floor(min / step) * step;
  const high = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let t = low; t <= high + step / 1000; t += step) ticks.push(Math.round(t * 1e6) / 1e6);
  return { min: low, max: high, ticks };
}

/** "£520k", "£1.1m": for axis labels, where the room is short. */
export function compactPounds(pounds: number): string {
  if (pounds >= 1_000_000) return `£${+(pounds / 1_000_000).toFixed(2)}m`;
  if (pounds >= 1000) return `£${+(pounds / 1000).toFixed(pounds % 1000 === 0 ? 0 : 1)}k`;
  return `£${Math.round(pounds)}`;
}

/** The height past which a sale is drawn at the top edge of a chart, so a few very high prices don't squash the rest: three times the
 * middle half's width above its top. With fewer than eight values nothing is cut off. */
export function outlierCeiling(values: readonly number[]): number {
  if (values.length < 8) return Number.POSITIVE_INFINITY;
  const sorted = [...values].sort((a, b) => a - b);
  const q = (fraction: number) => sorted[Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))]!;
  return q(0.75) + 3 * (q(0.75) - q(0.25));
}

const CRIME_AREAS: Record<CrimeLevel, string> = { oa: 'your area', lsoa: 'your neighbourhood', msoa: 'your wider neighbourhood' };
export const crimeAreaText = (level: CrimeLevel): string => CRIME_AREAS[level];

const CRIME_WORDS: Record<CrimeDirection, string> = { lower: 'Lower', same: 'Same', higher: 'Higher' };
/** "Same", "Higher" or "Lower": the short word for a tile. */
export const crimeWord = (direction: CrimeDirection): string => CRIME_WORDS[direction];

/** "About the same as the year before", "Lower than the year before (down 12%)". */
export function crimeSentence(trend: NonNullable<CrimeCard['trend']>): string {
  if (trend.direction === 'same') return 'About the same as the 12 months before';
  const percent = Math.round(Math.abs(trend.change) * 100);
  return `${crimeWord(trend.direction)} than the 12 months before (${trend.direction === 'higher' ? 'up' : 'down'} ${percent}%)`;
}

// "New since your last visit" (§6.5): what the browser remembers of the last look at the dashboard, and what has changed since.
// Nothing here leaves the device. The newest figures are compared, so a sale that reaches the register late still counts as new.

export interface VisitSnapshot {
  /** The day of the last visit, "2026-12-04". */
  visited: string;
  latestSale: string | null;
  priceMonth: string | null;
  crimeMonth: string | null;
  crimeDirection: CrimeDirection | null;
}

export interface WhatsNewItem {
  tab: 'prices' | 'safety';
  text: string;
}

const latestCrimeMonth = (crime: CrimeCard): string | null => {
  const months = crime.trend?.months ?? [];
  for (let i = months.length - 1; i >= 0; i--) if (months[i]!.count !== null) return months[i]!.month;
  return null;
};

/** What the dashboard showed, to compare against next time. */
export function snapshotOf(summary: HomeSummary, today: string): VisitSnapshot {
  const all = summary.trend.series.A ?? [];
  return {
    visited: today,
    latestSale: summary.sales.sales[0]?.date ?? null,
    priceMonth: all[all.length - 1]?.month ?? null,
    crimeMonth: latestCrimeMonth(summary.crime),
    crimeDirection: summary.crime.trend?.direction ?? null,
  };
}

const DIRECTION_WORDS: Record<CrimeDirection, string> = { lower: 'lower than', same: 'about the same as', higher: 'higher than' };

/** The changes since `before`, in the order they appear on the tabs. Empty when nothing is new. */
export function whatsNew(summary: HomeSummary, before: VisitSnapshot): WhatsNewItem[] {
  const now = snapshotOf(summary, before.visited);
  const items: WhatsNewItem[] = [];
  if (before.latestSale && now.latestSale && now.latestSale > before.latestSale) {
    const fresh = summary.sales.sales.filter((sale) => sale.date > before.latestSale!).length;
    items.push({ tab: 'prices', text: `${fresh} new recorded ${fresh === 1 ? 'sale' : 'sales'} nearby, the latest on ${saleDateText(now.latestSale)}` });
  }
  if (before.priceMonth && now.priceMonth && now.priceMonth > before.priceMonth) {
    items.push({ tab: 'prices', text: `Council area prices now go up to ${monthText(now.priceMonth)}` });
  }
  if (before.crimeMonth && now.crimeMonth && now.crimeMonth > before.crimeMonth) {
    items.push({ tab: 'safety', text: `Recorded crime now goes up to ${monthText(now.crimeMonth)}` });
  }
  if (before.crimeDirection && now.crimeDirection && now.crimeDirection !== before.crimeDirection) {
    items.push({ tab: 'safety', text: `The crime trend is now ${DIRECTION_WORDS[now.crimeDirection]} the year before, it was ${DIRECTION_WORDS[before.crimeDirection]}` });
  }
  return items;
}

/** Reads what was stored; anything that isn't a whole snapshot is treated as no previous visit. */
export function parseVisit(text: string | null): { oa: string; snapshot: VisitSnapshot } | null {
  if (!text) return null;
  try {
    const value = JSON.parse(text) as { oa?: unknown; snapshot?: Partial<VisitSnapshot> };
    const s = value.snapshot;
    const text_ = (v: unknown) => v === null || (typeof v === 'string' && v.length <= 10);
    if (typeof value.oa !== 'string' || !s || typeof s.visited !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s.visited)) return null;
    if (!text_(s.latestSale) || !text_(s.priceMonth) || !text_(s.crimeMonth)) return null;
    if (s.crimeDirection !== null && s.crimeDirection !== 'lower' && s.crimeDirection !== 'same' && s.crimeDirection !== 'higher') return null;
    return { oa: value.oa, snapshot: s as VisitSnapshot };
  } catch {
    return null;
  }
}
