import { layers as basemapLayers, namedFlavor } from '@protomaps/basemaps';
import { failColour, formatDistanceKm, matchColourExpression, metrics, noDataColour, priceColourExpression, scoreColourExpression, typesKey, type HouseType, type PaletteName, type Pin, type Scheme, type TilesManifest, type Units } from '@app/shared';
import type { ExpressionSpecification, FilterSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';

/** What the areas are coloured by: the visitor's match (the default), one score, house prices, or nothing. */
export type Shading = { kind: 'match' } | { kind: 'greenspace' } | { kind: 'price'; types: HouseType[] } | { kind: 'none' };

/** The name of the feature state that holds each area's match band, set in the browser by the shared scoring function (D27). */
export const MATCH_STATE = 'm';

/** Things drawn over the shading, switched on and off. Each marks the areas where the figure is above the threshold. */
export const OVERLAYS = {
  // Diagonal stripes, with a white edge so they show on any colour beneath.
  flood: { label: 'Flood zones 2 and 3', short: 'Flood zones 2 and 3', property: metrics.tiles.properties.flood_zone, atLeast: 2, kind: 'stripes', colour: '#0b3d91', pattern: 'hatch-flood' },
  // A see-through teal wash, so the two read differently even where they overlap.
  surface_water: { label: 'Surface water risk: medium or high', short: 'Surface water risk', property: metrics.tiles.properties.surface_water_risk, atLeast: 2, kind: 'tint', colour: '#0f9d94', opacity: 0.45 },
} as const;
export type OverlayId = keyof typeof OVERLAYS;
export const MAX_OVERLAYS = 3; // one shading and up to three layers on top (§6.6)

export const HATCH_NAME = 'hatch-flood';

const SOURCE_LAYER_BEFORE = 'water'; // data sits under water, roads and labels, so they stay readable (§4)

export const fillId = (layer: string) => `${layer}-fill`;
export const lineId = (layer: string) => `${layer}-line`;
export const selectedId = (layer: string) => `${layer}-selected`;
export const failId = (layer: string) => `${layer}-fail`;
export const overlayId = (layer: string, overlay: OverlayId) => `${layer}-${overlay}`;

/** The lower edges (£ thousands) of the five price bands for a choice of house types, from the map files' list. */
export const priceEdges = (manifest: TilesManifest, types: readonly HouseType[]): number[] | undefined => manifest.shading.prices[typesKey(types)];

export function fillColour(shading: Shading, manifest: TilesManifest, palette: PaletteName = 'default', scheme: Scheme = 'light'): ExpressionSpecification | string {
  if (shading.kind === 'none') return 'rgba(0,0,0,0)';
  if (shading.kind === 'match') return matchColourExpression(MATCH_STATE, palette, scheme) as ExpressionSpecification;
  if (shading.kind === 'price') {
    const edges = priceEdges(manifest, shading.types);
    return edges ? (priceColourExpression(shading.types, edges, scheme) as ExpressionSpecification) : noDataColour(scheme);
  }
  return scoreColourExpression(metrics.tiles.properties.greenspace, 'blue', scheme) as ExpressionSpecification;
}

/** The world with a hole where the data is, to veil what isn't covered yet. */
export function maskGeoJson(bounds: TilesManifest['areas']['bounds']) {
  const [w, s, e, n] = bounds;
  return {
    type: 'Feature' as const,
    properties: {},
    geometry: {
      type: 'Polygon' as const,
      coordinates: [
        [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]],
        [[w, s], [w, n], [e, n], [e, s], [w, s]],
      ],
    },
  };
}

/** The grey wash only where the stored state says the area fails (state 0). */
export const failOpacity: ExpressionSpecification = ['case', ['==', ['coalesce', ['feature-state', MATCH_STATE], -1], 0], metrics.legend.fail_opacity, 0];

const noneSelected: FilterSpecification = ['==', ['get', metrics.tiles.id_property], ''];

function dataLayers(manifest: TilesManifest, shading: Shading, overlays: readonly OverlayId[], palette: PaletteName, scheme: Scheme): LayerSpecification[] {
  const dark = scheme === 'dark';
  const last = manifest.areas.layers.length - 1;
  const zoom = (i: number) => ({ minzoom: manifest.areas.layers[i]!.minZoom, ...(i === last ? {} : { maxzoom: manifest.areas.layers[i]!.maxZoom + 1 }) });
  const out: LayerSpecification[] = [];
  manifest.areas.layers.forEach((layer, i) => {
    const common = { source: 'areas', 'source-layer': layer.id, ...zoom(i) };
    out.push({ id: fillId(layer.id), type: 'fill', ...common, paint: { 'fill-color': fillColour(shading, manifest, palette, scheme), 'fill-opacity': 0.9 } });
    // A light, see-through grey wash over an area that fails a filter. Only the match shading has any, so the layer is clear for the others.
    out.push({
      id: failId(layer.id), type: 'fill', ...common,
      paint: { 'fill-color': failColour(scheme), 'fill-opacity': shading.kind === 'match' ? failOpacity : 0 },
    });
    for (const [name, overlay] of Object.entries(OVERLAYS) as [OverlayId, (typeof OVERLAYS)[OverlayId]][]) {
      out.push({
        id: overlayId(layer.id, name), type: 'fill', ...common,
        layout: { visibility: overlays.includes(name) ? 'visible' : 'none' },
        filter: ['>=', ['coalesce', ['get', overlay.property], 0], overlay.atLeast],
        paint: overlay.kind === 'stripes' ? { 'fill-pattern': overlay.pattern, 'fill-opacity': 0.95 } : { 'fill-color': overlay.colour, 'fill-opacity': overlay.opacity },
      });
    }
    out.push({
      id: lineId(layer.id), type: 'line', ...common,
      paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.2, 14, 1] },
    });
    out.push({
      id: selectedId(layer.id), type: 'line', ...common, filter: noneSelected,
      paint: { 'line-color': dark ? '#cf86b8' : '#74355f', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 2, 14, 4] },
    });
  });
  return out;
}

export const PINS_SOURCE = 'pins';

export const HOME_SOURCE = 'home';
export const HOME_MARKER = 'home-marker';
export const HOME_ICON = 'home-icon';
const HOME_PLOT_LAYERS = ['home-plot-fill', 'home-plot-line'];
/** The saved home as a point, or nothing. */
export const homeGeoJson = (home: { lng: number; lat: number } | null) => ({
  type: 'FeatureCollection' as const,
  features: home ? [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: [home.lng, home.lat] } }] : [],
});
/** Keeps the saved home's own outline highlighted, whether or not it is the one selected. */
export function setHomePlot(map: { getLayer: (id: string) => unknown; setFilter: (id: string, filter: FilterSpecification) => unknown }, id: number | null) {
  for (const layer of HOME_PLOT_LAYERS) if (map.getLayer(layer)) map.setFilter(layer, plotFilter(id));
}

export const PLOTS_SOURCE = 'plots';
export const PLOTS_FILL = 'plots-fill';
export const PLOTS_SELECTED = 'plots-selected';
const noPlot: FilterSpecification = ['==', ['get', 'inspire_id'], -1];
/** The selected plot's outline, set in place so the map doesn't reload. */
export const plotFilter = (id: number | null): FilterSpecification => (id === null ? noPlot : ['==', ['get', 'inspire_id'], id]);

/** Property outlines (§2): thin, from the zoom the file was built at. The fill is clear: it is only there to be tapped. */
function plotLayers(manifest: TilesManifest, scheme: Scheme): LayerSpecification[] {
  const p = manifest.plots;
  if (!p) return [];
  const dark = scheme === 'dark';
  const common = { source: PLOTS_SOURCE, 'source-layer': 'plots', minzoom: p.minZoom };
  return [
    { id: PLOTS_FILL, type: 'fill', ...common, paint: { 'fill-color': '#000000', 'fill-opacity': 0 } },
    { id: 'plots-line', type: 'line', ...common, paint: { 'line-color': dark ? '#d4dad6' : '#3a403d', 'line-width': 1, 'line-opacity': 0.85 } },
    // The saved home keeps its own colour (orange, like the marker, and unlike the green match colours and the plum selection), so it stands out from a plot that is merely selected.
    { id: 'home-plot-fill', type: 'fill', ...common, filter: noPlot, paint: { 'fill-color': dark ? '#fb923c' : '#c2410c', 'fill-opacity': 0.3 } },
    { id: 'home-plot-line', type: 'line', ...common, filter: noPlot, paint: { 'line-color': dark ? '#fb923c' : '#c2410c', 'line-width': 3.5 } },
    { id: PLOTS_SELECTED + '-fill', type: 'fill', ...common, filter: noPlot, paint: { 'fill-color': dark ? '#cf86b8' : '#74355f', 'fill-opacity': 0.22 } },
    { id: PLOTS_SELECTED, type: 'line', ...common, filter: noPlot, paint: { 'line-color': dark ? '#cf86b8' : '#74355f', 'line-width': 3 } },
  ];
}

/** A circle on the ground, `km` from the centre, as a polygon (the map has no distance circle of its own). */
export function ringPolygon(lat: number, lng: number, km: number, steps = 64): number[][] {
  const ring: number[][] = [];
  const earth = 6371;
  for (let i = 0; i <= steps; i++) {
    const bearing = (i / steps) * 2 * Math.PI;
    const d = km / earth;
    const la = (lat * Math.PI) / 180;
    const lo = (lng * Math.PI) / 180;
    const lat2 = Math.asin(Math.sin(la) * Math.cos(d) + Math.cos(la) * Math.sin(d) * Math.cos(bearing));
    const lng2 = lo + Math.atan2(Math.sin(bearing) * Math.sin(d) * Math.cos(la), Math.cos(d) - Math.sin(la) * Math.sin(lat2));
    ring.push([(lng2 * 180) / Math.PI, (lat2 * 180) / Math.PI]);
  }
  return ring;
}

/** The pins: each a point with a label, and a ring at its distance. */
export function pinsGeoJson(pins: readonly Pin[], units: Units = 'metric') {
  return {
    type: 'FeatureCollection' as const,
    features: pins.flatMap((pin) => [
      { type: 'Feature' as const, properties: { kind: 'point', label: `${pin.label} · ${formatDistanceKm(pin.maxKm, units)}` }, geometry: { type: 'Point' as const, coordinates: [pin.lng, pin.lat] } },
      { type: 'Feature' as const, properties: { kind: 'ring' }, geometry: { type: 'LineString' as const, coordinates: ringPolygon(pin.lat, pin.lng, pin.maxKm) } },
    ]),
  };
}

export const USER_SOURCE = 'user';
export const noUser = { type: 'FeatureCollection' as const, features: [] };
export const userPoint = (lng: number, lat: number) => ({
  type: 'FeatureCollection' as const,
  features: [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: [lng, lat] } }],
});

export function buildStyle(manifest: TilesManifest, base: URL, origin: string, shading: Shading, overlays: readonly OverlayId[], palette: PaletteName, pins: readonly Pin[], scheme: Scheme, plots = false, units: Units = 'metric', home: { lng: number; lat: number } | null = null): StyleSpecification {
  const tiles = (file: string) => `pmtiles://${new URL(file, base).href}`;
  const dark = scheme === 'dark';
  // On the dark map the data colours stay bright, so the flavour's soft grey labels sink into them: labels are drawn pale with a dark edge.
  const basemap = (basemapLayers('basemap', namedFlavor(scheme), { lang: 'en' }) as LayerSpecification[]).map((layer) =>
    dark && layer.type === 'symbol' && layer.paint && 'text-color' in layer.paint
      ? { ...layer, paint: { ...layer.paint, 'text-color': '#f4f6f4', 'text-halo-color': '#0e1110', 'text-halo-width': 2, 'text-halo-blur': 0 } } as LayerSpecification
      : layer);
  const plum = dark ? '#cf86b8' : '#74355f';
  const at = basemap.findIndex((layer) => layer.id === SOURCE_LAYER_BEFORE);
  const index = at === -1 ? basemap.length : at;
  const firstLabel = basemap.findIndex((layer, i) => i >= index && layer.type === 'symbol');
  const labels = firstLabel === -1 ? basemap.length : firstLabel;
  const mask: LayerSpecification[] = [
    { id: 'coverage-mask', type: 'fill', source: 'coverage', paint: { 'fill-color': dark ? '#151917' : '#fcfbf9', 'fill-opacity': 0.72 } },
    { id: 'coverage-edge', type: 'line', source: 'coverage', paint: { 'line-color': plum, 'line-width': 1.5, 'line-dasharray': [3, 2] } },
  ];
  // "Near places I care about": a ring at each distance and a labelled marker (told apart by shape, not colour).
  const pinLayers: LayerSpecification[] = [
    // A heavy, long-dashed line: pale on the dark map, deep plum on the light one.
    { id: 'pin-ring', type: 'line', source: PINS_SOURCE, filter: ['==', ['get', 'kind'], 'ring'], paint: { 'line-color': dark ? '#f0a8d6' : '#5c2349', 'line-width': 4.5, 'line-dasharray': [3, 1.5] } },
    { id: 'pin-dot', type: 'circle', source: PINS_SOURCE, filter: ['==', ['get', 'kind'], 'point'], paint: { 'circle-radius': 7, 'circle-color': plum, 'circle-stroke-color': dark ? '#151917' : '#ffffff', 'circle-stroke-width': 3 } },
    {
      id: 'pin-label', type: 'symbol', source: PINS_SOURCE, filter: ['==', ['get', 'kind'], 'point'],
      layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Medium'], 'text-size': 12, 'text-offset': [0, 1.2], 'text-anchor': 'top', 'text-allow-overlap': true },
      paint: { 'text-color': dark ? '#ecefec' : '#1f2421', 'text-halo-color': dark ? '#151917' : '#ffffff', 'text-halo-width': 2 },
    },
  ];
  // The saved home: a house marker that stays visible at every zoom, drawn above the pins so it can be tapped.
  const homeLayers: LayerSpecification[] = [
    { id: HOME_MARKER, type: 'symbol', source: HOME_SOURCE, layout: { 'icon-image': HOME_ICON, 'icon-size': 1, 'icon-allow-overlap': true, 'icon-ignore-placement': true } },
  ];
  // Where the visitor is, if they asked for it: a blue dot with a white ring, above everything.
  const you: LayerSpecification[] = [
    { id: 'user-ring', type: 'circle', source: USER_SOURCE, paint: { 'circle-radius': 11, 'circle-color': '#ffffff', 'circle-opacity': 0.95 } },
    { id: 'user-dot', type: 'circle', source: USER_SOURCE, paint: { 'circle-radius': 7, 'circle-color': '#0b57d0' } },
  ];
  return {
    version: 8,
    glyphs: `${origin}/map-assets/fonts/{fontstack}/{range}.pbf`,
    sprite: `${origin}/map-assets/sprites/${scheme}`,
    sources: {
      basemap: { type: 'vector', url: tiles(manifest.basemap.file), maxzoom: manifest.basemap.maxZoom },
      areas: { type: 'vector', url: tiles(manifest.areas.file), promoteId: metrics.tiles.id_property },
      coverage: { type: 'geojson', data: maskGeoJson(manifest.areas.bounds) },
      [USER_SOURCE]: { type: 'geojson', data: noUser },
      [PINS_SOURCE]: { type: 'geojson', data: pinsGeoJson(pins, units) },
      [HOME_SOURCE]: { type: 'geojson', data: homeGeoJson(home) },
      ...(plots && manifest.plots ? { [PLOTS_SOURCE]: { type: 'vector' as const, url: tiles(manifest.plots.file), minzoom: manifest.plots.minZoom, maxzoom: manifest.plots.maxZoom } } : {}),
    },
    // Outlines sit above the roads but under the labels, so street names stay readable.
    layers: [...basemap.slice(0, index), ...dataLayers(manifest, shading, overlays, palette, scheme), ...basemap.slice(index, labels), ...(plots ? plotLayers(manifest, scheme) : []), ...basemap.slice(labels), ...mask, ...pinLayers, ...homeLayers, ...you],
  };
}

/** The home marker: a green disc with a white ring and a white house, drawn when the map first asks for it. 28 px on screen, drawn at twice that. */
export function homeIconImage(scheme: Scheme): ImageData {
  const size = 56;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d')!;
  const mid = size / 2;
  c.fillStyle = '#ffffff';
  c.beginPath(); c.arc(mid, mid, 26, 0, Math.PI * 2); c.fill();
  c.fillStyle = scheme === 'dark' ? '#ea6a1a' : '#c2410c';
  c.beginPath(); c.arc(mid, mid, 22, 0, Math.PI * 2); c.fill();
  c.fillStyle = '#ffffff';
  c.beginPath(); // roof and walls
  c.moveTo(mid, 14); c.lineTo(42, 28); c.lineTo(38, 28); c.lineTo(38, 41); c.lineTo(31, 41); c.lineTo(31, 32); c.lineTo(25, 32); c.lineTo(25, 41); c.lineTo(18, 41); c.lineTo(18, 28); c.lineTo(14, 28);
  c.closePath(); c.fill();
  return c.getImageData(0, 0, size, size);
}

/** The flood-zone stripe pattern, drawn when a layer first asks for it: a white line with a blue one on top. */
export function hatchImage(size = 16): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  const stripe = (width: number, colour: string) => {
    context.strokeStyle = colour;
    context.lineWidth = width;
    context.beginPath();
    for (const shift of [-size, 0, size]) {
      context.moveTo(shift, size + 2);
      context.lineTo(shift + size + 2, -2);
    }
    context.stroke();
  };
  stripe(5, '#ffffff');
  stripe(2.5, OVERLAYS.flood.colour);
  return context.getImageData(0, 0, size, size);
}
