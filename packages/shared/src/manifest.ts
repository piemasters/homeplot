/** `tiles.json`: which map files are current. Written by the ETL only after its checks pass (§4). */
export interface TilesManifest {
  dataVersion: number;
  areas: {
    file: string;
    layer: string;
    minZoom: number;
    maxZoom: number;
    /** west, south, east, north */
    bounds: [number, number, number, number];
  };
  attribution: string[];
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

export function parseManifest(value: unknown): TilesManifest {
  const m = value as Partial<TilesManifest> | null;
  const a = m?.areas;
  if (
    !m || !isNumber(m.dataVersion) || !a || typeof a.file !== 'string' || !/^[\w.-]+\.pmtiles$/.test(a.file) ||
    typeof a.layer !== 'string' || !isNumber(a.minZoom) || !isNumber(a.maxZoom) ||
    !Array.isArray(a.bounds) || a.bounds.length !== 4 || !a.bounds.every(isNumber) ||
    !Array.isArray(m.attribution) || !m.attribution.every((line) => typeof line === 'string')
  ) {
    throw new Error('tiles.json is not in the expected shape');
  }
  return m as TilesManifest;
}
