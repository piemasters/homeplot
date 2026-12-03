import { metrics } from './generated/metrics';
import { bandFor, bands, noDataColour, type PaletteName, type Scheme } from './legend';
import { formatDistanceKm, formatDistanceM, type Units } from './units';
import { HOUSE_TYPES, normaliseTypes, priceFor, SCORE_IDS, typesKey, typesName, type AreaFigures, type HouseType, type ScoreId } from './tiles';

// The match engine (§6.2). One function works out an area's match from its figures and the user's criteria. The map's
// colours, the ranked list and "why this colour?" all call it, so they can't disagree. It runs in the browser: no requests.

export type Importance = 0 | 1 | 2 | 3;
export type Compare = 'england' | 'region';
export interface Pin {
  label: string;
  lat: number;
  lng: number;
  /** The furthest the area's centre may be, in kilometres, in a straight line. */
  maxKm: number;
}

export interface Filters {
  /** Highest flood zone allowed: 1 leaves out zones 2 and 3. */
  maxFloodZone?: 1 | 2 | 3;
  /** Highest surface-water band allowed: 0 none, 1 low, 2 medium, 3 high. */
  maxSurfaceWaterRisk?: 0 | 1 | 2 | 3;
  /** The range of the middle price, in pounds, for these types of home. Either end may be left open. */
  price?: { types: HouseType[]; min?: number; max?: number };
  maxStationDistanceM?: number;
  excludeConservationAreas?: boolean;
  pins: Pin[];
}

export type ProfileId = keyof typeof metrics.profiles;
export interface Criteria {
  /** The starting point the weights came from, or "custom" once they've been changed. */
  profile: ProfileId | 'custom';
  compare: Compare;
  weights: Record<ScoreId, Importance>;
  filters: Filters;
}

export const IMPORTANCE_LABELS: readonly string[] = metrics.criteria.levels;
export const MAX_PINS = 3;
export const PROFILE_IDS = Object.keys(metrics.profiles) as ProfileId[];
export const SCORE_LABEL: Record<ScoreId, string> = Object.fromEntries(SCORE_IDS.map((id) => [id, metrics.metrics[id].label])) as Record<ScoreId, string>;

const clampImportance = (value: number): Importance => Math.max(0, Math.min(3, Math.round(value))) as Importance;

export function profileCriteria(profile: ProfileId, compare: Compare = 'england'): Criteria {
  const weights = Object.fromEntries(SCORE_IDS.map((id) => [id, clampImportance(metrics.profiles[profile].weights[id])])) as Record<ScoreId, Importance>;
  return { profile, compare, weights, filters: { pins: [] } };
}

export const DEFAULT_CRITERIA: Criteria = profileCriteria('balanced');

// ---------- the answer for one area ----------

export type FailureKind = 'flood' | 'surface_water' | 'price' | 'price_unknown' | 'station' | 'conservation' | 'pin';
export interface Failure {
  kind: FailureKind;
  /** Plain words for "why this colour?", such as "High river or sea flood risk (flood zone 3; you asked for the lowest risk only)". */
  text: string;
}

export interface Contribution {
  id: ScoreId;
  importance: Importance;
  /** 0 to 100, or null where the area has no figure for it. */
  score: number | null;
}

export interface PinDistance {
  label: string;
  km: number;
  maxKm: number;
  within: boolean;
}

export interface MatchResult {
  /** "match" has a percentage; "fails" didn't pass a filter; "none" passes but has no figures to match on (nothing is marked as mattering). */
  status: 'match' | 'fails' | 'none';
  /** 0 to 100, whole number; null unless status is "match". */
  match: number | null;
  failures: Failure[];
  /** For a larger area that passes: the filters some part of it fails, so the visitor knows to zoom in. */
  partial: Failure[];
  contributions: Contribution[];
  pins: PinDistance[];
  /** The score band, 0 (lowest) to 4; null unless status is "match". */
  band: number | null;
}

/** Straight-line distance in kilometres between two points (haversine). */
export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const FLOOD = ['', 'Low', 'Medium', 'High'];
const WATER = ['no', 'low', 'medium', 'high'];
const money = (pounds: number) => `£${Math.round(pounds).toLocaleString('en-GB')}`;

/** Which filters the area fails. Nothing is assumed where a figure is missing, except for flood and surface water,
 * where no figure means nothing was found. "Near places" is judged on Output Areas only (§6.2).
 *
 * A larger area is made of many Output Areas. `view` says how to read it: "best" uses the best case of each figure (the area fails
 * only if every part of it fails), "worst" the worst case (it fails if any part does). Output Areas are the same either way. */
function failures(area: AreaFigures, filters: Filters, view: 'best' | 'worst', units: Units): { failures: Failure[]; pins: PinDistance[] } {
  const out: Failure[] = [];
  const use = view === 'best' && area.best ? area.best : area;
  const everywhere = view === 'best' && area.best !== null && area.level !== 'oa';
  const where = area.level === 'oa' ? '' : everywhere ? ' everywhere inside' : ' somewhere inside';
  const flood = 'floodZone' in use ? use.floodZone : null;
  if (filters.maxFloodZone !== undefined && flood !== null && flood > filters.maxFloodZone) {
    out.push({ kind: 'flood', text: `${FLOOD[flood]} river or sea flood risk${where} (flood zone ${flood}; you asked for ${filters.maxFloodZone === 1 ? 'the lowest risk only' : 'no high risk'})` });
  }
  const water = 'surfaceWaterRisk' in use ? use.surfaceWaterRisk : null;
  if (filters.maxSurfaceWaterRisk !== undefined && water !== null && water > filters.maxSurfaceWaterRisk) {
    out.push({ kind: 'surface_water', text: `${WATER[water]![0]!.toUpperCase()}${WATER[water]!.slice(1)} surface water risk${where} (you asked for ${filters.maxSurfaceWaterRisk === 0 ? 'none' : `${WATER[filters.maxSurfaceWaterRisk]} risk or less`})` });
  }
  if (filters.price) {
    const { min, max } = filters.price;
    const types = normaliseTypes(filters.price.types);
    const figure = priceFor(area, types);
    if (!figure) out.push({ kind: 'price_unknown', text: `Not enough sales to check the price of ${typesName(types)}` });
    else if (max !== undefined && figure.median > max) out.push({ kind: 'price', text: `Median ${typesName(types)} ${money(figure.median)} (over your ${money(max)})` });
    else if (min !== undefined && figure.median < min) out.push({ kind: 'price', text: `Median ${typesName(types)} ${money(figure.median)} (under your ${money(min)})` });
  }
  const station = 'stationM' in use ? use.stationM : null;
  if (filters.maxStationDistanceM !== undefined && station !== null && station > filters.maxStationDistanceM) {
    out.push({ kind: 'station', text: `${everywhere ? 'Nearest station' : 'Station'} ${formatDistanceM(station, units)} away (over your ${formatDistanceM(filters.maxStationDistanceM, units)})` });
  }
  const conservation = 'inConservationArea' in use ? use.inConservationArea : null;
  if (filters.excludeConservationAreas && conservation) {
    out.push({ kind: 'conservation', text: everywhere ? 'All of it is in a conservation area' : 'In a conservation area' });
  }
  const pins: PinDistance[] = [];
  if (area.level === 'oa' && area.lat !== null && area.lng !== null) {
    for (const pin of filters.pins) {
      const km = distanceKm(area.lat, area.lng, pin.lat, pin.lng);
      const within = km <= pin.maxKm;
      pins.push({ label: pin.label, km, maxKm: pin.maxKm, within });
      if (!within) out.push({ kind: 'pin', text: `${formatDistanceKm(km, units)} from ${pin.label} (over your ${formatDistanceKm(pin.maxKm, units)})` });
    }
  }
  return { failures: out, pins };
}

/** An area's match: the weighted mean of its scores for the scores the user cares about, unless it fails a filter.
 * A score the area has no figure for is left out and the rest count in proportion. */
export function matchArea(area: AreaFigures, criteria: Criteria, units: Units = 'metric'): MatchResult {
  const contributions: Contribution[] = SCORE_IDS.map((id) => ({ id, importance: criteria.weights[id], score: area.scores[id][criteria.compare] }));
  const { failures: failed, pins } = failures(area, criteria.filters, 'best', units);
  if (failed.length) return { status: 'fails', match: null, failures: failed, partial: [], contributions, pins, band: null };
  // A larger area that passes in its best case but not its worst has some parts that don't: it stays coloured, with a note.
  const partial = area.level === 'oa' || !area.best ? [] : failures(area, criteria.filters, 'worst', units).failures;
  let sum = 0;
  let weight = 0;
  for (const c of contributions) {
    if (c.importance > 0 && c.score !== null) {
      sum += c.importance * c.score;
      weight += c.importance;
    }
  }
  if (weight === 0) return { status: 'none', match: null, failures: [], partial, contributions, pins, band: null };
  const match = Math.round(sum / weight);
  const band = bandFor(match);
  return { status: 'match', match, failures: [], partial, contributions, pins, band: band ? bands().findIndex((b) => b.min === band.min) : null };
}

/** Whether an area counts as a match: it passes every filter and its match is high enough to be worth listing. When nothing is
 * marked as mattering there is nothing to score, so every area that passes the filters counts. */
export const qualifies = (result: MatchResult): boolean => result.status === 'none' || (result.status === 'match' && result.match! >= metrics.criteria.min_match);

/** Which of the scores the user cares about this area is strongest and weakest in (up to `count` of each, never the same one twice). */
export function strengths(result: MatchResult, count = 2): { strong: ScoreId[]; weak: ScoreId[] } {
  const scored = result.contributions.filter((c) => c.importance > 0 && c.score !== null).sort((a, b) => b.score! - a.score! || SCORE_IDS.indexOf(a.id) - SCORE_IDS.indexOf(b.id));
  const strong = scored.filter((c) => c.score! >= 50).slice(0, count).map((c) => c.id);
  const weak = [...scored].reverse().filter((c) => c.score! < 50 && !strong.includes(c.id)).slice(0, count).map((c) => c.id);
  return { strong, weak };
}

// ---------- the map's colours ----------

/** What the map stores on each area (feature-state `m`): 0 fails, 1 to 5 the match bands, absent no figure (D27). */
export const FAIL_STATE = 0;
export const stateOf = (result: MatchResult): number | null => (result.status === 'fails' ? FAIL_STATE : result.band === null ? null : result.band + 1);

/** The MapLibre colour rule that reads the stored state. A failing area has no colour of its own: a light grey wash is drawn over it by its own layer, so the map shows through. */
export function matchColourExpression(stateProperty: string, palette: PaletteName = 'default', scheme: Scheme = 'light'): unknown[] {
  const colours = bands(palette).map((band) => band.colour);
  return ['match', ['coalesce', ['feature-state', stateProperty], -1], ...colours.flatMap((colour, i) => [i + 1, colour]), FAIL_STATE, 'rgba(0,0,0,0)', noDataColour(scheme)];
}

// ---------- the address bar ----------

const STATION_STEPS = [400, 800, 1600, 3200] as const;
export const STATION_OPTIONS: readonly number[] = STATION_STEPS;

const SHORT_TYPES: Record<string, HouseType> = { d: 'D', s: 'S', t: 'T', f: 'F' };

/** Criteria as address-bar parameters. Anything left at its default is left out, so a link stays short. */
export function criteriaToParams(criteria: Criteria): URLSearchParams {
  const params = new URLSearchParams();
  const base = criteria.profile === 'custom' ? DEFAULT_CRITERIA : profileCriteria(criteria.profile);
  if (criteria.profile !== 'balanced' && criteria.profile !== 'custom') params.set('p', criteria.profile);
  if (SCORE_IDS.some((id) => criteria.weights[id] !== base.weights[id])) params.set('w', SCORE_IDS.map((id) => criteria.weights[id]).join(''));
  if (criteria.compare === 'region') params.set('c', 'region');
  const f = criteria.filters;
  if (f.maxFloodZone !== undefined) params.set('fz', String(f.maxFloodZone));
  if (f.maxSurfaceWaterRisk !== undefined) params.set('sw', String(f.maxSurfaceWaterRisk));
  if (f.price) params.set('pr', `${typesKey(normaliseTypes(f.price.types))}:${f.price.min !== undefined ? Math.round(f.price.min) : ''}-${f.price.max !== undefined ? Math.round(f.price.max) : ''}`);
  if (f.maxStationDistanceM !== undefined) params.set('st', String(Math.round(f.maxStationDistanceM)));
  if (f.excludeConservationAreas) params.set('cv', '1');
  for (const pin of f.pins.slice(0, MAX_PINS)) params.append('pin', [pin.lat.toFixed(5), pin.lng.toFixed(5), pin.maxKm, pin.label].join('~'));
  return params;
}

const whole = (value: string | null): number | null => (value !== null && /^\d+$/.test(value) ? Number(value) : null);

/** Reads criteria back from address-bar parameters. Anything missing or invalid falls back to the default, never an error. */
export function criteriaFromParams(params: URLSearchParams): Criteria {
  const profileName = params.get('p');
  const profile: ProfileId = profileName && profileName in metrics.profiles ? (profileName as ProfileId) : 'balanced';
  const criteria = profileCriteria(profile, params.get('c') === 'region' ? 'region' : 'england');
  const w = params.get('w');
  if (w && /^[0-3]{6}$/.test(w)) {
    SCORE_IDS.forEach((id, i) => { criteria.weights[id] = Number(w[i]) as Importance; });
    if (SCORE_IDS.some((id) => criteria.weights[id] !== profileCriteria(profile).weights[id])) criteria.profile = 'custom';
  }
  const f = criteria.filters;
  const fz = whole(params.get('fz'));
  if (fz !== null && fz >= 1 && fz <= 3) f.maxFloodZone = fz as 1 | 2 | 3;
  const sw = whole(params.get('sw'));
  if (sw !== null && sw >= 0 && sw <= 3) f.maxSurfaceWaterRisk = sw as 0 | 1 | 2 | 3;
  // "ds:650000-700000", "ds:-700000" (up to) or "ds:650000-" (from). A single number, "ds:700000", is an upper limit.
  const pr = params.get('pr')?.match(/^([dstf]{1,4}):(\d{0,9})(-?)(\d{0,9})$/);
  if (pr) {
    const types = [...new Set(pr[1]!.split(''))].map((letter) => SHORT_TYPES[letter]!).filter(Boolean);
    const first = pr[2] ? Number(pr[2]) : undefined;
    const second = pr[4] ? Number(pr[4]) : undefined;
    const [min, max] = pr[3] ? [first, second] : [undefined, first];
    const valid = (n: number | undefined) => n === undefined || n > 0;
    if (types.length && (min !== undefined || max !== undefined) && valid(min) && valid(max) && (min === undefined || max === undefined || min <= max)) {
      f.price = { types: HOUSE_TYPES.filter((t) => types.includes(t)), ...(min !== undefined && { min }), ...(max !== undefined && { max }) };
    }
  }
  const st = whole(params.get('st'));
  if (st !== null && st > 0 && st <= 20_000) f.maxStationDistanceM = st;
  if (params.get('cv') === '1') f.excludeConservationAreas = true;
  for (const text of params.getAll('pin').slice(0, MAX_PINS)) {
    const [lat, lng, km, ...label] = text.split('~');
    const pin = { lat: Number(lat), lng: Number(lng), maxKm: Number(km), label: label.join('~').slice(0, 60) || 'Place' };
    const valid = Number.isFinite(pin.lat) && Math.abs(pin.lat) <= 90 && Number.isFinite(pin.lng) && Math.abs(pin.lng) <= 180
      && Number.isFinite(pin.maxKm) && pin.maxKm > 0 && pin.maxKm <= metrics.criteria.near_places_max_km;
    if (valid) f.pins.push(pin);
  }
  return criteria;
}

/** The areas that count as matches, best first: used by the ranked list. Ties go to the area code so the order never jumps about. */
export function rank<T extends { area: AreaFigures; result: MatchResult }>(items: readonly T[]): T[] {
  return items.filter((item) => qualifies(item.result)).sort((a, b) => (b.result.match ?? -1) - (a.result.match ?? -1) || a.area.code.localeCompare(b.area.code));
}
