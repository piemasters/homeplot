'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { areaFigures, metrics, type AreaFigures, type TilesManifest } from '@app/shared';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { buildStyle, fillColour, fillId, hatchImage, HATCH_COLOUR, OVERLAYS, overlayId, selectedId, type OverlayId, type Shading } from '@/lib/map-style';
import { reportError } from '@/lib/errors';

export interface FlyTarget {
  lng: number;
  lat: number;
  zoom: number;
  /** Changes with every request, so asking for the same place twice still moves the map. */
  id: number;
}

interface Props {
  manifest: TilesManifest;
  tilesBase: URL;
  shading: Shading;
  overlays: readonly OverlayId[];
  selectedCode: string | null;
  flyTo: FlyTarget | null;
  /** Called once the first areas have been drawn. */
  onReady: () => void;
  onFailed: () => void;
  onSelect: (area: AreaFigures | null) => void;
}

const idProperty = metrics.tiles.id_property;

interface State {
  shading: Shading;
  overlays: readonly OverlayId[];
  selectedCode: string | null;
}

/** Shading, overlays and the selected outline are changed in place, so the map doesn't reload. */
function applyState(map: MapLibreMap, manifest: TilesManifest, { shading, overlays, selectedCode }: State) {
  for (const layer of manifest.areas.layers) {
    map.setPaintProperty(fillId(layer.id), 'fill-color', fillColour(shading));
    for (const name of Object.keys(OVERLAYS) as OverlayId[]) {
      map.setLayoutProperty(overlayId(layer.id, name), 'visibility', overlays.includes(name) ? 'visible' : 'none');
    }
    map.setFilter(selectedId(layer.id), ['==', ['get', idProperty], selectedCode ?? '']);
  }
}

/** The map itself: draws the basemap and the areas, and reports taps. Everything it shows comes from its props. */
export function MapView({ manifest, tilesBase, shading, overlays, selectedCode, flyTo, onReady, onFailed, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const latest = useRef({ shading, overlays, selectedCode, onReady, onFailed, onSelect });
  useEffect(() => {
    latest.current = { shading, overlays, selectedCode, onReady, onFailed, onSelect };
  });

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [maplibregl, { Protocol }] = await Promise.all([import('maplibre-gl'), import('pmtiles')]);
      if (cancelled || !container.current) return;
      maplibregl.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
      maplibregl.addProtocol('pmtiles', new Protocol().tile);
      const [west, south, east, north] = manifest.areas.bounds;
      const padding = 0.25;
      const first = manifest.areas.layers[0]!;
      const map = new maplibregl.Map({
        container: container.current,
        bounds: manifest.areas.bounds,
        fitBoundsOptions: { padding: 24 },
        // Zooming out past the coarsest shapes would show nothing but the veil.
        minZoom: first.minZoom - 0.5,
        maxZoom: 18,
        maxBounds: [west - padding, south - padding, east + padding, north + padding],
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: false,
        style: buildStyle(manifest, tilesBase, window.location.origin, latest.current.shading, latest.current.overlays),
      });
      map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: manifest.attribution.join(' · ') }), 'top-right');
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
      map.touchZoomRotate.disableRotation();
      map.getCanvas().setAttribute('aria-label', 'Map of areas. Arrow keys move the map; press Enter to see the area in the centre.');
      mapRef.current = map;

      // The hatch patterns are drawn when a layer first asks for one.
      map.on('styleimagemissing', (event) => {
        if (event.id in HATCH_COLOUR && !map.hasImage(event.id)) map.addImage(event.id, hatchImage(event.id as keyof typeof HATCH_COLOUR));
      });

      const fills = manifest.areas.layers.map((layer) => fillId(layer.id));
      const select = (point: [number, number]) => {
        const [feature] = map.queryRenderedFeatures(point, { layers: fills });
        latest.current.onSelect(feature ? areaFigures(feature.properties) : null);
      };
      map.on('click', (event) => select([event.point.x, event.point.y]));
      map.getCanvas().addEventListener('keydown', (event) => {
        if (event.key === 'Enter') select([map.getCanvas().clientWidth / 2, map.getCanvas().clientHeight / 2]);
        if (event.key === 'Escape') latest.current.onSelect(null);
      });
      map.on('error', (event) => {
        reportError(event.error);
        // A failed tile after the first draw shouldn't replace a working map.
        if (!map.loaded()) latest.current.onFailed();
      });
      map.once('idle', () => {
        applyState(map, manifest, latest.current); // catches changes made while the map was loading
        // The credits start folded behind an info button, so they don't cover the search box. They're one tap away.
        container.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
        latest.current.onReady();
      });
    })().catch((error: unknown) => {
      reportError(error);
      if (!cancelled) latest.current.onFailed();
    });
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [manifest, tilesBase]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.isStyleLoaded()) applyState(map, manifest, { shading, overlays, selectedCode });
  }, [manifest, shading, overlays, selectedCode]);

  useEffect(() => {
    if (flyTo) mapRef.current?.flyTo({ center: [flyTo.lng, flyTo.lat], zoom: flyTo.zoom, essential: false });
  }, [flyTo]);

  return (
    <>
      <div ref={container} className="h-full w-full" />
      {/* Shows where Enter will look, for keyboard users. */}
      <div aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 hidden size-5 -translate-1/2 rounded-full border-2 border-foreground [div:has(canvas:focus-visible)~&]:block" />
    </>
  );
}
