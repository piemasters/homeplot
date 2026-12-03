/** `tiles.json`: which map files are current. Written by the ETL only after its checks pass (§4). */
export interface TilesLayer {
  /** The layer's name inside the areas file: "msoa", "lsoa" or "oa". */
  id: string;
  minZoom: number;
  maxZoom: number;
}

export interface TilesManifest {
  dataVersion: number;
  areas: {
    file: string;
    /** Coarsest first: the shapes to draw as the map zooms in. */
    layers: TilesLayer[];
    /** west, south, east, north */
    bounds: [number, number, number, number];
  };
  basemap: { file: string; maxZoom: number };
  /** How to colour each shading: for house prices, the lower edges (in £ thousands) of five bands for each choice of types. */
  shading: { prices: Record<string, number[]> };
  attribution: string[];
  /** Property outlines for the covered councils, a map file of their own. Absent until they have been built. */
  plots?: { file: string; minZoom: number; maxZoom: number; attribution: string[] };
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isFile = (value: unknown): value is string => typeof value === 'string' && /^[\w.-]+\.pmtiles$/.test(value);
const isEdges = (value: unknown): value is number[] =>
  Array.isArray(value) && value.length === 5 && value.every(isNumber) && value[0] === 0 && value.every((v, i) => i === 0 || v > value[i - 1]!);
const isPriceBands = (value: unknown): value is Record<string, number[]> =>
  !!value && typeof value === 'object' && Object.entries(value).length > 0 && Object.entries(value).every(([key, edges]) => /^[dstf]{1,4}$/.test(key) && isEdges(edges));
const isLayer = (value: unknown): value is TilesLayer => {
  const l = value as Partial<TilesLayer> | null;
  return !!l && typeof l.id === 'string' && /^\w+$/.test(l.id) && isNumber(l.minZoom) && isNumber(l.maxZoom) && l.minZoom <= l.maxZoom;
};

export function parseManifest(value: unknown): TilesManifest {
  const m = value as Partial<TilesManifest> | null;
  const a = m?.areas;
  const b = m?.basemap;
  if (
    !m || !isNumber(m.dataVersion) || !a || !isFile(a.file) || !Array.isArray(a.layers) || a.layers.length === 0 || !a.layers.every(isLayer) ||
    !Array.isArray(a.bounds) || a.bounds.length !== 4 || !a.bounds.every(isNumber) ||
    !b || !isFile(b.file) || !isNumber(b.maxZoom) || !m.shading || !isPriceBands(m.shading.prices) ||
    !Array.isArray(m.attribution) || !m.attribution.every((line) => typeof line === 'string')
  ) {
    throw new Error('tiles.json is not in the expected shape');
  }
  const p = m.plots;
  if (p !== undefined && !(isFile(p.file) && isNumber(p.minZoom) && isNumber(p.maxZoom) && p.minZoom <= p.maxZoom && Array.isArray(p.attribution) && p.attribution.every((line) => typeof line === 'string'))) {
    throw new Error('tiles.json is not in the expected shape');
  }
  return m as TilesManifest;
}
