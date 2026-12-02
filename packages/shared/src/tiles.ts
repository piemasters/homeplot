import { metrics } from './generated/metrics';
import { bands, type Band } from './legend';

// What the areas map file holds for each area, and how to read it. The property names are in metrics.yaml (`tiles`),
// so the pipeline and the app can't drift apart.
export const HOUSE_TYPES = ['D', 'S', 'T', 'F'] as const;
export type HouseType = (typeof HOUSE_TYPES)[number];
export type AreaLevel = 'oa' | 'lsoa' | 'msoa';

export const TILE_PROPERTY = {
  code: metrics.tiles.id_property,
  ...metrics.tiles.properties,
} as const;

/** The three property names for a house type: the median (£ thousands), the sales behind it, and the geography. */
export const priceProperty = (type: HouseType) => {
  const name = metrics.tiles.prices[type];
  return { median: name, sales: `${name}_n`, level: `${name}_l` } as const;
};

export interface PriceFigure {
  /** In pounds. */
  median: number;
  /** Sales behind it, at most 99. */
  sales: number;
  /** Which geography the sales came from. */
  level: AreaLevel;
}

export interface AreaFigures {
  code: string;
  level: AreaLevel | null;
  residents: number | null;
  greenspace: number | null;
  greenspaceRegion: number | null;
  floodZone: 1 | 2 | 3 | null;
  surfaceWaterRisk: 0 | 1 | 2 | 3 | null;
  prices: Record<HouseType, PriceFigure | null>;
}

const LEVEL_OF_LETTER: Record<string, AreaLevel> = { o: 'oa', l: 'lsoa', m: 'msoa' };
const number = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const oneOf = <T extends number>(value: unknown, allowed: readonly T[]): T | null => allowed.find((a) => a === value) ?? null;

/** The kind of area a code is: Output Area, neighbourhood (LSOA) or wider neighbourhood (MSOA). */
export function levelOf(code: string): AreaLevel | null {
  if (/^E00\d{6}$/.test(code)) return 'oa';
  if (/^E01\d{6}$/.test(code)) return 'lsoa';
  if (/^E02\d{6}$/.test(code)) return 'msoa';
  return null;
}

/** Reads an area's figures from a map feature's properties. Anything missing or odd becomes null. */
export function areaFigures(properties: Record<string, unknown>): AreaFigures {
  const prices = {} as Record<HouseType, PriceFigure | null>;
  for (const type of HOUSE_TYPES) {
    const names = priceProperty(type);
    const thousands = number(properties[names.median]);
    const sales = number(properties[names.sales]);
    const level = LEVEL_OF_LETTER[String(properties[names.level])];
    prices[type] = thousands !== null && sales !== null && level ? { median: Math.round(thousands) * 1000, sales, level } : null;
  }
  const code = String(properties[TILE_PROPERTY.code] ?? '');
  return {
    code,
    level: levelOf(code),
    residents: number(properties[TILE_PROPERTY.population]),
    greenspace: number(properties[TILE_PROPERTY.greenspace]),
    greenspaceRegion: number(properties[TILE_PROPERTY.greenspace_region]),
    floodZone: oneOf(properties[TILE_PROPERTY.flood_zone], [1, 2, 3] as const),
    surfaceWaterRisk: oneOf(properties[TILE_PROPERTY.surface_water_risk], [0, 1, 2, 3] as const),
    prices,
  };
}

const BASIS: Record<AreaLevel, string> = { oa: 'in this area', lsoa: 'in the neighbourhood', msoa: 'in the wider neighbourhood' };

/** "based on 14 sales in the neighbourhood": every figure from a sample shows its basis (§6.1). */
export function priceBasis(figure: PriceFigure): string {
  const sales = figure.sales >= 99 ? '99+' : String(figure.sales);
  return `based on ${sales} ${figure.sales === 1 ? 'sale' : 'sales'} ${BASIS[figure.level]}`;
}

/** The five house-price bands for a type, on the blue ramp (labels in £ thousands or millions). */
export function priceBands(type: HouseType): Band[] {
  const edges: readonly number[] = metrics.prices.shading_bands_k[type];
  const money = (k: number) => (k >= 1000 ? `£${+(k / 1000).toFixed(1)}m` : `£${k}k`);
  return edges.map((min, i) => {
    const next = edges[i + 1];
    return {
      min,
      max: next === undefined ? Number.POSITIVE_INFINITY : next - 1,
      label: i === 0 ? `under ${money(edges[1]!)}` : next === undefined ? `${money(min)}+` : `${money(min)}–${money(next)}`,
      colour: metrics.legend.palettes.blue[i]!,
    };
  });
}

/** A MapLibre colour rule for the median price of one house type (thousands of pounds in the feature). */
export function priceColourExpression(type: HouseType): unknown[] {
  const property = priceProperty(type).median;
  const [first, ...rest] = priceBands(type);
  return [
    'case',
    ['has', property],
    ['step', ['get', property], first!.colour, ...rest.flatMap((band) => [band.min, band.colour])],
    metrics.legend.no_data,
  ];
}

/** The match bands, for places that show a score; here so the app has one import for map colours. */
export const matchBands = bands; // takes a palette name: 'default' and 'high_contrast' for the match, 'blue' for every other shading
