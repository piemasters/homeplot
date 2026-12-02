// Searching for a place (§1): what was typed, and what the postcode service answers. The calls themselves are made by
// the app; this is the part that can be tested.

export type SearchKind = 'postcode' | 'outcode' | 'place';

export interface Place {
  label: string;
  lng: number;
  lat: number;
}

const POSTCODE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i;
const OUTCODE = /^[A-Z]{1,2}\d[A-Z\d]?$/i;

export function searchKind(text: string): SearchKind {
  const typed = text.trim();
  if (POSTCODE.test(typed)) return 'postcode';
  if (OUTCODE.test(typed)) return 'outcode';
  return 'place';
}

/** "cr01aa", "CR0  1AA" and "cr0 1aa" are all "CR0 1AA". */
export function tidyPostcode(text: string): string {
  const compact = text.replace(/\s+/g, '').toUpperCase();
  return `${compact.slice(0, -3)} ${compact.slice(-3)}`;
}

const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

interface Result {
  [key: string]: unknown;
}

function place(label: unknown, lng: unknown, lat: unknown): Place[] {
  const x = number(lng);
  const y = number(lat);
  return typeof label === 'string' && label && x !== null && y !== null && Math.abs(x) <= 180 && Math.abs(y) <= 90 ? [{ label, lng: x, lat: y }] : [];
}

/** The places in an answer from postcodes.io, whichever kind of question was asked. Anything unexpected gives none. */
export function parseSearchResponse(kind: SearchKind, body: unknown): Place[] {
  const result = (body as { result?: unknown } | null)?.result;
  if (kind === 'postcode' || kind === 'outcode') {
    const r = result as Result | null;
    if (!r) return [];
    const district = Array.isArray(r.admin_district) ? r.admin_district[0] : r.admin_district;
    const label = String(kind === 'postcode' ? r.postcode : r.outcode ?? '');
    return place(typeof district === 'string' && district ? `${label}, ${district}` : label, r.longitude, r.latitude);
  }
  if (!Array.isArray(result)) return [];
  return result.slice(0, 5).flatMap((item: Result) => {
    const where = [item.county_unitary, item.district_borough, item.region].find((x): x is string => typeof x === 'string' && x !== '');
    return place(typeof item.name_1 === 'string' && where ? `${item.name_1}, ${where}` : item.name_1, item.longitude, item.latitude);
  });
}

/** Whether a place is inside the box the map files cover (west, south, east, north). */
export function isCovered(point: { lng: number; lat: number }, bounds: readonly [number, number, number, number]): boolean {
  const [west, south, east, north] = bounds;
  return point.lng >= west && point.lng <= east && point.lat >= south && point.lat <= north;
}
