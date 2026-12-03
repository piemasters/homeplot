import { formatArea, type Units } from './units';

// Property outlines (§2): HM Land Registry's INSPIRE polygons. They are indicative general boundaries, never legal ones.

const SQUARE_METRES_PER_ACRE = 4046.8564224;

/** What a tapped plot's tile carries (`plots-<yyyymm>.pmtiles`). */
export interface PlotFigures {
  id: number;
  areaM2: number;
}

/** A plot's size in acres. */
export const acres = (areaM2: number): number => areaM2 / SQUARE_METRES_PER_ACRE;

/** The size as shown on a plot card: "420 m² (0.10 acres)", or in square feet. */
export const plotSizeText = (areaM2: number, units: Units = 'metric'): string => formatArea(areaM2, units);

const BANDS: readonly [number, string][] = [[200, '<200'], [500, '200–500'], [1000, '500–1,000'], [2000, '1,000–2,000'], [5000, '2,000–5,000'], [Infinity, '5,000+']];

/** The size band sent with the "plot selected" event: never the exact figure, so a plot can't be picked out from it (§14). */
export function areaBand(areaM2: number): string {
  return BANDS.find(([limit]) => areaM2 < limit)![1];
}

/** Reads a tapped plot's tile properties. Returns null if they aren't a plot's. */
export function plotFigures(properties: Record<string, unknown>): PlotFigures | null {
  const id = Number(properties.inspire_id);
  const area = Number(properties.area_m2);
  return Number.isFinite(id) && Number.isFinite(area) && area > 0 ? { id, areaM2: area } : null;
}
