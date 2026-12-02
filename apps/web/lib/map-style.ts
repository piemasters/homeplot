import { layers as basemapLayers, namedFlavor } from '@protomaps/basemaps';
import { metrics, priceColourExpression, scoreColourExpression, type HouseType, type TilesManifest } from '@app/shared';
import type { ExpressionSpecification, FilterSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';

/** What the areas are coloured by. The match shading arrives in phase 4; until then the green-space score stands in. */
export type Shading = { kind: 'greenspace' } | { kind: 'price'; type: HouseType } | { kind: 'none' };

/** Things drawn over the shading, switched on and off. Each marks the areas where the figure is above the threshold. */
export const OVERLAYS = {
  flood: { label: 'Flood zones 2 and 3', property: metrics.tiles.properties.flood_zone, atLeast: 2, pattern: 'hatch-flood' },
  surface_water: { label: 'Surface water risk: medium or high', property: metrics.tiles.properties.surface_water_risk, atLeast: 2, pattern: 'hatch-water' },
} as const;
export type OverlayId = keyof typeof OVERLAYS;
export const MAX_OVERLAYS = 3; // one shading and up to three layers on top (§6.6)

export const HATCH_COLOUR = { 'hatch-flood': '#b3261e', 'hatch-water': '#8a5200' } as const;

const SOURCE_LAYER_BEFORE = 'water'; // data sits under water, roads and labels, so they stay readable (§4)

export const fillId = (layer: string) => `${layer}-fill`;
export const lineId = (layer: string) => `${layer}-line`;
export const selectedId = (layer: string) => `${layer}-selected`;
export const overlayId = (layer: string, overlay: OverlayId) => `${layer}-${overlay}`;

export function fillColour(shading: Shading): ExpressionSpecification | string {
  if (shading.kind === 'none') return 'rgba(0,0,0,0)';
  const expression = shading.kind === 'price' ? priceColourExpression(shading.type) : scoreColourExpression(metrics.tiles.properties.greenspace);
  return expression as ExpressionSpecification;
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
    out.push({ id: fillId(layer.id), type: 'fill', ...common, paint: { 'fill-color': fillColour(shading), 'fill-opacity': 0.9 } });
    for (const [name, overlay] of Object.entries(OVERLAYS) as [OverlayId, (typeof OVERLAYS)[OverlayId]][]) {
      out.push({
        id: overlayId(layer.id, name), type: 'fill', ...common,
        layout: { visibility: overlays.includes(name) ? 'visible' : 'none' },
        filter: ['>=', ['coalesce', ['get', overlay.property], 0], overlay.atLeast],
        paint: { 'fill-pattern': overlay.pattern, 'fill-opacity': 0.85 },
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

export function buildStyle(manifest: TilesManifest, base: URL, origin: string, shading: Shading, overlays: readonly OverlayId[]): StyleSpecification {
  const tiles = (file: string) => `pmtiles://${new URL(file, base).href}`;
  const basemap = basemapLayers('basemap', namedFlavor('light'), { lang: 'en' }) as LayerSpecification[];
  const at = basemap.findIndex((layer) => layer.id === SOURCE_LAYER_BEFORE);
  const index = at === -1 ? basemap.length : at;
  const mask: LayerSpecification[] = [
    { id: 'coverage-mask', type: 'fill', source: 'coverage', paint: { 'fill-color': '#fcfbf9', 'fill-opacity': 0.72 } },
    { id: 'coverage-edge', type: 'line', source: 'coverage', paint: { 'line-color': '#74355f', 'line-width': 1.5, 'line-dasharray': [3, 2] } },
  ];
  return {
    version: 8,
    glyphs: `${origin}/map-assets/fonts/{fontstack}/{range}.pbf`,
    sprite: `${origin}/map-assets/sprites/light`,
    sources: {
      basemap: { type: 'vector', url: tiles(manifest.basemap.file), maxzoom: manifest.basemap.maxZoom },
      areas: { type: 'vector', url: tiles(manifest.areas.file), promoteId: metrics.tiles.id_property },
      coverage: { type: 'geojson', data: maskGeoJson(manifest.areas.bounds) },
    },
    layers: [...basemap.slice(0, index), ...dataLayers(manifest, shading, overlays), ...basemap.slice(index), ...mask],
  };
}

/** A small diagonal-line pattern, drawn on demand, for the overlays. */
export function hatchImage(name: keyof typeof HATCH_COLOUR, size = 16): ImageData {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  context.strokeStyle = HATCH_COLOUR[name];
  context.lineWidth = 2;
  context.beginPath();
  if (name === 'hatch-flood') {
    context.moveTo(0, size);
    context.lineTo(size, 0);
    context.moveTo(-size / 2, size / 2);
    context.lineTo(size / 2, -size / 2);
    context.moveTo(size / 2, size * 1.5);
    context.lineTo(size * 1.5, size / 2);
  } else {
    context.moveTo(0, size / 2);
    context.lineTo(size, size / 2); // horizontal lines, so it can't be mistaken for the flood-zone pattern
  }
  context.stroke();
  return context.getImageData(0, 0, size, size);
}
