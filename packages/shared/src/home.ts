// A home saved in the visitor's browser (§1.2, §6.5). Nothing about it is sent anywhere: the dashboard is asked for by area code only.

/** The home as kept in the browser. */
export interface SavedHome {
  /** The Output Area it is in: the only thing ever sent to the server. */
  oa: string;
  lat: number;
  lng: number;
  /** The nearest place, for a title. */
  name: string | null;
  /** The plot's size and outline id, if it was saved from a plot. The id is only used to keep the outline highlighted on the map. */
  areaM2: number | null;
  plotId: number | null;
}

const OA_CODE = /^E00\d{6}$/;

export const isOutputAreaCode = (code: string): boolean => OA_CODE.test(code);

/** Reads what the browser holds. Returns null for anything that isn't a valid home, so a hand-edited value can't break the page. */
export function parseHome(text: string | null): SavedHome | null {
  if (!text) return null;
  try {
    const value: unknown = JSON.parse(text);
    if (!value || typeof value !== 'object') return null;
    const { oa, lat, lng, name, areaM2, plotId } = value as Record<string, unknown>;
    if (typeof oa !== 'string' || !OA_CODE.test(oa)) return null;
    if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    return {
      oa, lat, lng,
      name: typeof name === 'string' && name ? name.slice(0, 120) : null,
      areaM2: typeof areaM2 === 'number' && Number.isFinite(areaM2) && areaM2 > 0 ? areaM2 : null,
      plotId: typeof plotId === 'number' && Number.isFinite(plotId) ? plotId : null,
    };
  } catch {
    return null;
  }
}
