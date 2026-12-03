import { metrics } from './generated/metrics';
import { bands, noDataColour, type Band, type Scheme } from './legend';

// What the areas map file holds for each area, and how to read it. The property names are in metrics.yaml (`tiles`),
// so the pipeline and the app can't drift apart.
export const HOUSE_TYPES = ['D', 'S', 'T', 'F'] as const;
export type HouseType = (typeof HOUSE_TYPES)[number];
export type AreaLevel = 'oa' | 'lsoa' | 'msoa';

export const TILE_PROPERTY = {
  code: metrics.tiles.id_property,
  ...metrics.tiles.properties,
} as const;

/** A choice of house types as the letters that name it in the map file: "t" is terraced, "ds" detached and semi-detached. */
export const typesKey = (types: readonly HouseType[]): string =>
  HOUSE_TYPES.filter((type) => types.includes(type)).map((type) => type.toLowerCase()).join('');

/** Every choice of one to four house types: 15 of them, each with its own median in the map file. */
export const PRICE_KEYS: readonly string[] = (() => {
  const keys: string[] = [];
  for (let mask = 1; mask < 1 << HOUSE_TYPES.length; mask++) keys.push(typesKey(HOUSE_TYPES.filter((_, i) => mask & (1 << i))));
  return keys.sort((a, b) => a.length - b.length || a.localeCompare(b));
})();

/** The chosen types in a fixed order, with duplicates gone; nothing chosen means all four. */
export const normaliseTypes = (types: readonly HouseType[]): HouseType[] => {
  const chosen = HOUSE_TYPES.filter((type) => types.includes(type));
  return chosen.length ? chosen : [...HOUSE_TYPES];
};

const PLURAL: Record<HouseType, string> = { D: 'detached', S: 'semi-detached', T: 'terraced', F: 'flats' };

/** "all types of home", "flats", "detached and semi-detached", "detached, semi-detached and terraced". */
export function typesName(types: readonly HouseType[]): string {
  const chosen = normaliseTypes(types);
  if (chosen.length === HOUSE_TYPES.length) return 'all types of home';
  const names = chosen.map((type) => PLURAL[type]);
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** The three property names for a choice of house types: the median (£ thousands), the sales behind it, and the geography. */
export const priceProperty = (types: readonly HouseType[]) => {
  const name = `${metrics.tiles.price_property_prefix}${typesKey(types)}`;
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

/** The six scores a match is made of (§6.1): each is a 0 to 100 percentile among all of England and among the area's region. */
export const SCORE_IDS = ['schools', 'safety', 'transport', 'amenities', 'greenspace', 'deprivation'] as const;
export type ScoreId = (typeof SCORE_IDS)[number];
export interface ScorePair {
  england: number | null;
  region: number | null;
}

export interface AreaFigures {
  code: string;
  level: AreaLevel | null;
  /** The nearest place, for lists. */
  name: string | null;
  /** For an Output Area, the nearest named street, so areas in one place can be told apart. */
  street: string | null;
  residents: number | null;
  scores: Record<ScoreId, ScorePair>;
  /** Where the area's people are centred. */
  lat: number | null;
  lng: number | null;
  /** Metres to the nearest station, at most the search distance; for larger areas the furthest of those inside. */
  stationM: number | null;
  /** True if any part (above a tenth of the area) is in a conservation area. */
  inConservationArea: boolean | null;
  greenspace: number | null;
  greenspaceRegion: number | null;
  floodZone: 1 | 2 | 3 | null;
  surfaceWaterRisk: 0 | 1 | 2 | 3 | null;
  /** For a larger area, the best case of the four figures above (the lowest risk, the nearest station, wholly in a conservation area), so
   * the area is only ruled out when no part of it could pass. Null for Output Areas, which have just one figure each. */
  best: { floodZone: 1 | 2 | 3 | null; surfaceWaterRisk: 0 | 1 | 2 | 3 | null; stationM: number | null; inConservationArea: boolean | null } | null;
  /** The median price for every choice of house types, by its key ("t", "ds", "dstf"). */
  prices: Record<string, PriceFigure | null>;
}

/** The median price for a choice of house types, or null where there isn't enough to show. */
export const priceFor = (area: AreaFigures, types: readonly HouseType[]): PriceFigure | null => area.prices[typesKey(types)] ?? null;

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
  const prices: Record<string, PriceFigure | null> = {};
  for (const key of PRICE_KEYS) {
    const names = priceProperty(HOUSE_TYPES.filter((type) => key.includes(type.toLowerCase())));
    const thousands = number(properties[names.median]);
    const sales = number(properties[names.sales]);
    const level = LEVEL_OF_LETTER[String(properties[names.level])];
    prices[key] = thousands !== null && sales !== null && level ? { median: Math.round(thousands) * 1000, sales, level } : null;
  }
  const code = String(properties[TILE_PROPERTY.code] ?? '');
  const scores = Object.fromEntries(
    SCORE_IDS.map((id) => [id, { england: number(properties[TILE_PROPERTY[id]]), region: number(properties[TILE_PROPERTY[`${id}_region` as const]]) }]),
  ) as Record<ScoreId, ScorePair>;
  const conservation = number(properties[TILE_PROPERTY.in_conservation_area]);
  const hasBest = TILE_PROPERTY.flood_zone_best in properties || TILE_PROPERTY.nearest_station_best_m in properties;
  const bestConservation = number(properties[TILE_PROPERTY.in_conservation_area_best]);
  const best = hasBest
    ? {
        floodZone: oneOf(properties[TILE_PROPERTY.flood_zone_best], [1, 2, 3] as const),
        surfaceWaterRisk: oneOf(properties[TILE_PROPERTY.surface_water_risk_best], [0, 1, 2, 3] as const),
        stationM: number(properties[TILE_PROPERTY.nearest_station_best_m]),
        inConservationArea: bestConservation === null ? null : bestConservation > 0,
      }
    : null;
  return {
    code,
    level: levelOf(code),
    name: typeof properties[TILE_PROPERTY.name] === 'string' ? (properties[TILE_PROPERTY.name] as string) : null,
    street: typeof properties[TILE_PROPERTY.street] === 'string' && properties[TILE_PROPERTY.street] ? (properties[TILE_PROPERTY.street] as string) : null,
    residents: number(properties[TILE_PROPERTY.population]),
    scores,
    lat: number(properties[TILE_PROPERTY.lat]),
    lng: number(properties[TILE_PROPERTY.lng]),
    stationM: number(properties[TILE_PROPERTY.nearest_station_m]),
    inConservationArea: conservation === null ? null : conservation > 0,
    greenspace: number(properties[TILE_PROPERTY.greenspace]),
    greenspaceRegion: number(properties[TILE_PROPERTY.greenspace_region]),
    floodZone: oneOf(properties[TILE_PROPERTY.flood_zone], [1, 2, 3] as const),
    surfaceWaterRisk: oneOf(properties[TILE_PROPERTY.surface_water_risk], [0, 1, 2, 3] as const),
    best,
    prices,
  };
}

const BASIS: Record<AreaLevel, string> = { oa: 'in this area', lsoa: 'in the neighbourhood', msoa: 'in the wider neighbourhood' };

/** "based on 14 sales in the neighbourhood": every figure from a sample shows its basis (§6.1). `place: false` leaves out where, for a short list row. */
export function priceBasis(figure: PriceFigure, { place = true }: { place?: boolean } = {}): string {
  const sales = figure.sales >= 99 ? '99+' : String(figure.sales);
  return `based on ${sales} ${figure.sales === 1 ? 'sale' : 'sales'}${place ? ` ${BASIS[figure.level]}` : ''}`;
}

/** The five house-price bands from their lower edges (in thousands of pounds), on the blue ramp. */
export function priceBands(edges: readonly number[]): Band[] {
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

/** A MapLibre colour rule for the median price of a choice of house types (thousands of pounds in the feature). */
export function priceColourExpression(types: readonly HouseType[], edges: readonly number[], scheme: Scheme = 'light'): unknown[] {
  const property = priceProperty(types).median;
  const [first, ...rest] = priceBands(edges);
  return [
    'case',
    ['has', property],
    ['step', ['get', property], first!.colour, ...rest.flatMap((band) => [band.min, band.colour])],
    noDataColour(scheme),
  ];
}

/** The match bands, for places that show a score; here so the app has one import for map colours. */
export const matchBands = bands; // takes a palette name: 'default' and 'high_contrast' for the match, 'blue' for every other shading
