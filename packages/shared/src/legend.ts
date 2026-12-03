import { metrics } from './generated/metrics';

export type PaletteName = keyof typeof metrics.legend.palettes;
export type Scheme = 'light' | 'dark';

/** The grey for an area with no figure, and for one that fails a filter, on a light or a dark map. */
export const noDataColour = (scheme: Scheme = 'light'): string => (scheme === 'dark' ? metrics.legend.no_data_dark : metrics.legend.no_data);
export const failColour = (scheme: Scheme = 'light'): string => (scheme === 'dark' ? metrics.legend.fail_dark : metrics.legend.fail);

export interface Band {
  min: number;
  max: number;
  label: string;
  colour: string;
}

/** The five score bands with their labels and colours (§18.2). */
export function bands(palette: PaletteName = 'default'): Band[] {
  const edges: readonly number[] = metrics.legend.bands;
  const colours: readonly string[] = metrics.legend.palettes[palette];
  return edges.map((min, i) => {
    const next = edges[i + 1];
    const max = next === undefined ? 100 : next - 1;
    return { min, max, label: next === undefined ? `${min}+` : `${min}–${max}`, colour: colours[i]! };
  });
}

/** A MapLibre colour rule for a 0–100 score held in a feature property, using the same bands as `bandFor`. */
export function scoreColourExpression(property: string, palette: PaletteName = 'default', scheme: Scheme = 'light'): unknown[] {
  const [first, ...rest] = bands(palette);
  return [
    'case',
    ['has', property],
    ['step', ['get', property], first!.colour, ...rest.flatMap((band) => [band.min, band.colour])],
    noDataColour(scheme),
  ];
}

/** The band a 0–100 score falls in, or null when there is no score. */
export function bandFor(score: number | null | undefined, palette: PaletteName = 'default'): Band | null {
  if (score === null || score === undefined || !Number.isFinite(score) || score < 0 || score > 100) return null;
  return bands(palette).findLast((band) => score >= band.min) ?? null;
}
