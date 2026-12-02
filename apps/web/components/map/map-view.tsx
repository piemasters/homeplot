'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { areaFigures, metrics, type AreaFigures, type TilesManifest } from '@app/shared';
import type { GeoJSONSource, IControl, Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { buildStyle, fillColour, noUser, USER_SOURCE, userPoint, fillId, hatchImage, HATCH_NAME, OVERLAYS, overlayId, selectedId, type OverlayId, type Shading } from '@/lib/map-style';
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
  /** Where the visitor is, once they've asked for it. */
  userLocation: { lng: number; lat: number } | null;
  /** The distance to keep clear at the bottom, for the sheet that covers it. */
  bottomOffset: string;
  onLocate: () => void;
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
    map.setPaintProperty(fillId(layer.id), 'fill-color', fillColour(shading, manifest));
    for (const name of Object.keys(OVERLAYS) as OverlayId[]) {
      map.setLayoutProperty(overlayId(layer.id, name), 'visibility', overlays.includes(name) ? 'visible' : 'none');
    }
    map.setFilter(selectedId(layer.id), ['==', ['get', idProperty], selectedCode ?? '']);
  }
}

const PIN_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#1f2421" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/><path d="M12 1v3M12 20v3M1 12h3M20 12h3"/></svg>';

/** A button under the zoom buttons that asks to show where the visitor is. */
function locateControl(onClick: () => void): IControl {
  const container = document.createElement('div');
  container.className = 'maplibregl-ctrl maplibregl-ctrl-group';
  const button = document.createElement('button');
  button.type = 'button';
  button.title = 'Show my location';
  button.setAttribute('aria-label', 'Show my location');
  button.innerHTML = PIN_ICON;
  button.style.cssText = 'display:flex;align-items:center;justify-content:center';
  button.addEventListener('click', onClick);
  container.append(button);
  return { onAdd: () => container, onRemove: () => container.remove() };
}

function showUser(map: MapLibreMap, location: { lng: number; lat: number } | null) {
  (map.getSource(USER_SOURCE) as GeoJSONSource | undefined)?.setData(location ? userPoint(location.lng, location.lat) : noUser);
}

/** The map itself: draws the basemap and the areas, and reports taps. Everything it shows comes from its props. */
export function MapView({ manifest, tilesBase, shading, overlays, selectedCode, flyTo, userLocation, bottomOffset, onLocate, onReady, onFailed, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const latest = useRef({ shading, overlays, selectedCode, onReady, onFailed, onSelect, onLocate, userLocation });
  useEffect(() => {
    latest.current = { shading, overlays, selectedCode, onReady, onFailed, onSelect, onLocate, userLocation };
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
      map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: manifest.attribution.join(' · ') }), 'bottom-right');
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.addControl(locateControl(() => latest.current.onLocate()), 'top-right');
      map.touchZoomRotate.disableRotation();
      map.getCanvas().setAttribute('aria-label', 'Map of areas. Arrow keys move the map; press Enter to see the area in the centre.');
      mapRef.current = map;

      // The stripe pattern is drawn when a layer first asks for it.
      map.on('styleimagemissing', (event) => {
        if (event.id === HATCH_NAME && !map.hasImage(event.id)) map.addImage(event.id, hatchImage());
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
        showUser(map, latest.current.userLocation);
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
    const map = mapRef.current;
    if (map?.isStyleLoaded()) showUser(map, userLocation);
  }, [userLocation]);

  useEffect(() => {
    if (flyTo) mapRef.current?.flyTo({ center: [flyTo.lng, flyTo.lat], zoom: flyTo.zoom, essential: false });
  }, [flyTo]);

  return (
    <>
      <div ref={container} className="h-full w-full" style={{ ["--map-bottom" as string]: bottomOffset }} />
      {/* Shows where Enter will look, for keyboard users. */}
      <div aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 hidden size-5 -translate-1/2 rounded-full border-2 border-foreground [div:has(canvas:focus-visible)~&]:block" />
    </>
  );
}
