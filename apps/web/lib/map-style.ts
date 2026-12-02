import { layers as basemapLayers, namedFlavor } from '@protomaps/basemaps';
import { metrics, priceColourExpression, scoreColourExpression, typesKey, type HouseType, type TilesManifest } from '@app/shared';
import type { ExpressionSpecification, FilterSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';

/** What the areas are coloured by. The match shading arrives in phase 4; until then the green-space score stands in. */
export type Shading = { kind: 'greenspace' } | { kind: 'price'; types: HouseType[] } | { kind: 'none' };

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
export const overlayId = (layer: string, overlay: OverlayId) => `${layer}-${overlay}`;

/** The lower edges (£ thousands) of the five price bands for a choice of house types, from the map files' list. */
export const priceEdges = (manifest: TilesManifest, types: readonly HouseType[]): number[] | undefined => manifest.shading.prices[typesKey(types)];

export function fillColour(shading: Shading, manifest: TilesManifest): ExpressionSpecification | string {
  if (shading.kind === 'none') return 'rgba(0,0,0,0)';
  if (shading.kind === 'price') {
    const edges = priceEdges(manifest, shading.types);
    return edges ? (priceColourExpression(shading.types, edges) as ExpressionSpecification) : metrics.legend.no_data;
  }
  return scoreColourExpression(metrics.tiles.properties.greenspace, 'blue') as ExpressionSpecification;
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

const noneSelected: FilterSpecification = ['==', ['get', metrics.tiles.id_property], ''];

function dataLayers(manifest: TilesManifest, shading: Shading, overlays: readonly OverlayId[]): LayerSpecification[] {
  const last = manifest.areas.layers.length - 1;
  const zoom = (i: number) => ({ minzoom: manifest.areas.layers[i]!.minZoom, ...(i === last ? {} : { maxzoom: manifest.areas.layers[i]!.maxZoom + 1 }) });
  const out: LayerSpecification[] = [];
  manifest.areas.layers.forEach((layer, i) => {
    const common = { source: 'areas', 'source-layer': layer.id, ...zoom(i) };
    out.push({ id: fillId(layer.id), type: 'fill', ...common, paint: { 'fill-color': fillColour(shading, manifest), 'fill-opacity': 0.9 } });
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
      paint: { 'line-color': '#74355f', 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 2, 14, 4] },
    });
  });
  return out;
}

export const USER_SOURCE = 'user';
export const noUser = { type: 'FeatureCollection' as const, features: [] };
export const userPoint = (lng: number, lat: number) => ({
  type: 'FeatureCollection' as const,
  features: [{ type: 'Feature' as const, properties: {}, geometry: { type: 'Point' as const, coordinates: [lng, lat] } }],
});

export function buildStyle(manifest: TilesManifest, base: URL, origin: string, shading: Shading, overlays: readonly OverlayId[]): StyleSpecification {
  const tiles = (file: string) => `pmtiles://${new URL(file, base).href}`;
  const basemap = basemapLayers('basemap', namedFlavor('light'), { lang: 'en' }) as LayerSpecification[];
  const at = basemap.findIndex((layer) => layer.id === SOURCE_LAYER_BEFORE);
  const index = at === -1 ? basemap.length : at;
  const mask: LayerSpecification[] = [
    { id: 'coverage-mask', type: 'fill', source: 'coverage', paint: { 'fill-color': '#fcfbf9', 'fill-opacity': 0.72 } },
    { id: 'coverage-edge', type: 'line', source: 'coverage', paint: { 'line-color': '#74355f', 'line-width': 1.5, 'line-dasharray': [3, 2] } },
  ];
  // Where the visitor is, if they asked for it: a blue dot with a white ring, above everything.
  const you: LayerSpecification[] = [
    { id: 'user-ring', type: 'circle', source: USER_SOURCE, paint: { 'circle-radius': 11, 'circle-color': '#ffffff', 'circle-opacity': 0.95 } },
    { id: 'user-dot', type: 'circle', source: USER_SOURCE, paint: { 'circle-radius': 7, 'circle-color': '#0b57d0' } },
  ];
  return {
    version: 8,
    glyphs: `${origin}/map-assets/fonts/{fontstack}/{range}.pbf`,
    sprite: `${origin}/map-assets/sprites/light`,
    sources: {
      basemap: { type: 'vector', url: tiles(manifest.basemap.file), maxzoom: manifest.basemap.maxZoom },
      areas: { type: 'vector', url: tiles(manifest.areas.file), promoteId: metrics.tiles.id_property },
      coverage: { type: 'geojson', data: maskGeoJson(manifest.areas.bounds) },
      [USER_SOURCE]: { type: 'geojson', data: noUser },
    },
    layers: [...basemap.slice(0, index), ...dataLayers(manifest, shading, overlays), ...basemap.slice(index), ...mask, ...you],
  };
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
