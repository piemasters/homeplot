// Metric or imperial (§18). Everything is stored and worked out in metres, kilometres and square metres; units only change how a figure
// is shown and which choices a drop-down offers. A shown figure is rounded to something a person would say: "1 mile", not 0.994.

export type Units = 'metric' | 'imperial';

const METRES_PER_MILE = 1609.344;
const METRES_PER_FOOT = 0.3048;
const SQUARE_FEET_PER_SQUARE_METRE = 10.7639104;

const plain = (value: number, digits: number) => String(+value.toFixed(digits));

/** Miles as said aloud: a quarter-mile step if it is within 2% of one (1,609 m or 1,600 m is "1 mile"), otherwise one decimal place. */
function miles(metres: number): string {
  const m = metres / METRES_PER_MILE;
  const quarter = Math.round(m * 4) / 4;
  const value = quarter > 0 && Math.abs(quarter - m) / m <= 0.02 ? quarter : Math.round(m * 10) / 10;
  return `${plain(value, 2)} ${value === 1 ? 'mile' : 'miles'}`;
}

/** A distance in metres: "400 m" or "1.6 km", or "0.25 miles" or "1 mile". Under 1 km it is rounded to 10 m (under 0.1 mile, to 10 feet). */
export function formatDistanceM(metres: number, units: Units = 'metric'): string {
  if (units === 'imperial') {
    if (metres < 0.1 * METRES_PER_MILE) return `${Math.max(10, Math.round(metres / METRES_PER_FOOT / 10) * 10)} ft`;
    return miles(metres);
  }
  return metres < 1000 ? `${Math.max(10, Math.round(metres / 10) * 10)} m` : `${plain(metres / 1000, 1)} km`;
}

export const formatDistanceKm = (km: number, units: Units = 'metric'): string => formatDistanceM(km * 1000, units);

/** A plot's size: "420 m² (0.10 acres)" or "4,520 sq ft (0.10 acres)". */
export function formatArea(areaM2: number, units: Units = 'metric'): string {
  const acres = areaM2 / 4046.8564224;
  const acreText = `${acres.toFixed(acres >= 10 ? 0 : acres >= 1 ? 1 : 2)} acres`;
  if (units === 'imperial') {
    const feet = areaM2 * SQUARE_FEET_PER_SQUARE_METRE;
    return `${(feet >= 1000 ? Math.round(feet / 10) * 10 : Math.round(feet)).toLocaleString('en-GB')} sq ft (${acreText})`;
  }
  return `${Math.round(areaM2).toLocaleString('en-GB')} m² (${acreText})`;
}

const fromMiles = (list: readonly number[]) => list.map((mile) => Math.round(mile * METRES_PER_MILE));

/** Distances to a station the drop-down offers, in metres. The imperial ones are quarter-mile steps, kept as metres. */
export const STATION_CHOICES: Record<Units, readonly number[]> = { metric: [400, 800, 1600], imperial: fromMiles([0.25, 0.5, 1]) };

/** Distances for "places you care about" and the near-a-place list, in kilometres. */
export const NEAR_CHOICES: Record<Units, readonly number[]> = { metric: [1, 2, 3, 5, 8, 10, 15, 25], imperial: fromMiles([0.5, 1, 2, 3, 5, 10, 15]).map((m) => Math.round(m / 10) / 100) };
export const RADIUS_CHOICES: Record<Units, readonly number[]> = { metric: [1, 2, 3, 5, 10], imperial: fromMiles([1, 2, 3, 5, 10]).map((m) => Math.round(m / 10) / 100) };

/** The choice a stored value counts as (within 4%), so 1,600 m reads as "1 mile" in a list of miles. Otherwise the value itself. */
export function nearestChoice(choices: readonly number[], value: number): number {
  return choices.find((choice) => Math.abs(choice - value) / value <= 0.04) ?? value;
}
