'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { areaFigures, matchArea, metrics, plotFigures, stateOf, type AreaFigures, type Criteria, type PaletteName, type PlotFigures, type Scheme, type TilesManifest, type Units } from '@app/shared';
import type { GeoJSONSource, IControl, Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useRef } from 'react';
import { buildStyle, HOME_ICON, HOME_MARKER, HOME_SOURCE, homeGeoJson, homeIconImage, setHomePlot, failId, failOpacity, fillColour, MATCH_STATE, noUser, PINS_SOURCE, pinsGeoJson, PLOTS_FILL, PLOTS_SELECTED, plotFilter, USER_SOURCE, userPoint, fillId, hatchImage, HATCH_NAME, OVERLAYS, overlayId, selectedId, type OverlayId, type Shading } from '@/lib/map-style';
import { reportError } from '@/lib/errors';
import { useUnits } from '@/lib/units';

/** Where the visitor tapped to put a pin, and the name of the area under it, if the map has one there. */
export interface PlacedPin {
  lng: number;
  lat: number;
  near: string | null;
}

/** A plot the visitor tapped: its figures from the tile, and where they tapped. */
export interface TappedPlot extends PlotFigures {
  lng: number;
  lat: number;
}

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
  /** What the visitor asked for. The match is worked out here, in the browser, for every area the map has loaded. */
  criteria: Criteria | null;
  palette: PaletteName;
  /** Light or dark. Changing it draws the map again, as the background map is a different style. */
  scheme: Scheme;
  selectedCode: string | null;
  /** Whether property outlines are drawn (a feature the visitor's plan has), and the tapped plot, if any. */
  plotsOn: boolean;
  selectedPlot: number | null;
  onPlot: (plot: TappedPlot | null) => void;
  /** While true a tap puts a pin down instead of opening an area. */
  placing: boolean;
  /** The home saved in this browser: its marker and outline stay on the map. */
  home: { lng: number; lat: number; plotId: number | null } | null;
  /** Called when the visitor taps the home marker. */
  onHome: () => void;
  onPlace: (pin: PlacedPin) => void;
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
  /** The areas in view, whenever they change, for the ranked list. */
  onAreas: (inView: AreaFigures[], loaded: AreaFigures[]) => void;
}

const idProperty = metrics.tiles.id_property;

interface State {
  shading: Shading;
  overlays: readonly OverlayId[];
  selectedCode: string | null;
  palette: PaletteName;
  scheme: Scheme;
}

/** Shading, overlays and the selected outline are changed in place, so the map doesn't reload. */
function applyState(map: MapLibreMap, manifest: TilesManifest, { shading, overlays, selectedCode, palette, scheme }: State) {
  for (const layer of manifest.areas.layers) {
    map.setPaintProperty(fillId(layer.id), 'fill-color', fillColour(shading, manifest, palette, scheme));
    map.setPaintProperty(failId(layer.id), 'fill-opacity', shading.kind === 'match' ? failOpacity : 0);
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

/** Outlines the tapped plot (and clears it when there is none). */
function setPlot(map: MapLibreMap, id: number | null) {
  for (const layer of [PLOTS_SELECTED, `${PLOTS_SELECTED}-fill`]) if (map.getLayer(layer)) map.setFilter(layer, plotFilter(id));
}

function showHome(map: MapLibreMap, home: { lng: number; lat: number; plotId: number | null } | null) {
  (map.getSource(HOME_SOURCE) as GeoJSONSource | undefined)?.setData(homeGeoJson(home));
  setHomePlot(map, home?.plotId ?? null);
}

function showPins(map: MapLibreMap, criteria: Criteria | null, units: Units) {
  (map.getSource(PINS_SOURCE) as GeoJSONSource | undefined)?.setData(pinsGeoJson(criteria?.filters.pins ?? [], units));
}

function showUser(map: MapLibreMap, location: { lng: number; lat: number } | null) {
  (map.getSource(USER_SOURCE) as GeoJSONSource | undefined)?.setData(location ? userPoint(location.lng, location.lat) : noUser);
}

/** The map itself: draws the basemap and the areas, and reports taps. Everything it shows comes from its props. */
export function MapView({ manifest, tilesBase, shading, overlays, criteria, palette, scheme, selectedCode, plotsOn, selectedPlot, onPlot, placing, onPlace, home, onHome, flyTo, userLocation, bottomOffset, onLocate, onReady, onFailed, onSelect, onAreas }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const units = useUnits();
  const latest = useRef({ units, shading, overlays, criteria, palette, scheme, selectedCode, selectedPlot, placing, home, onHome, onPlot, onPlace, onReady, onFailed, onSelect, onLocate, onAreas, userLocation });
  useEffect(() => {
    latest.current = { units, shading, overlays, criteria, palette, scheme, selectedCode, selectedPlot, placing, home, onHome, onPlot, onPlace, onReady, onFailed, onSelect, onLocate, onAreas, userLocation };
  });
  // Each area's figures as read from its tile, and the state last stored on it, so nothing is worked out or set twice.
  const figures = useRef(new Map<string, AreaFigures>());
  const stored = useRef(new Map<string, number>());
  const painter = useRef<{ paint: () => void } | null>(null);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const painted = stored.current;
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
        style: buildStyle(manifest, tilesBase, window.location.origin, latest.current.shading, latest.current.overlays, latest.current.palette, latest.current.criteria?.filters.pins ?? [], latest.current.scheme, plotsOn, latest.current.units, latest.current.home),
      });
      map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: [...manifest.attribution, ...(plotsOn ? manifest.plots?.attribution ?? [] : [])].join(' · ') }), 'bottom-right');
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
      map.addControl(locateControl(() => latest.current.onLocate()), 'top-right');
      map.touchZoomRotate.disableRotation();
      map.getCanvas().setAttribute('aria-label', 'Map of areas. Arrow keys move the map; press Enter to see the area in the centre.');
      mapRef.current = map;

      // The flood stripe pattern is drawn when a layer first asks for it.
      // The marker's picture is added as soon as the style is ready, before anything uses it.
      map.once('style.load', () => { if (!map.hasImage(HOME_ICON)) map.addImage(HOME_ICON, homeIconImage(latest.current.scheme), { pixelRatio: 2 }); });
      map.on('styleimagemissing', (event) => {
        if (event.id === HATCH_NAME && !map.hasImage(event.id)) map.addImage(event.id, hatchImage());
      });

      // The match (D27): worked out in the browser with the shared scoring function for every area in the tiles loaded so far,
      // and stored on each area as a state that one fixed paint rule reads. Areas in tiles that arrive later are coloured as they come.
      const layerIds = manifest.areas.layers.map((layer) => layer.id);
      const fillIds = layerIds.map(fillId);
      const paint = () => {
        const { criteria: c } = latest.current;
        // A timer from a map that has since been rebuilt or removed (a new theme, leaving the page) must do nothing.
        if (cancelled || mapRef.current !== map || !c) return;
        for (const layer of layerIds) {
          for (const feature of map.querySourceFeatures('areas', { sourceLayer: layer })) {
            const code = String(feature.properties[idProperty] ?? '');
            if (!code) continue;
            let area = figures.current.get(code);
            if (!area) figures.current.set(code, (area = areaFigures(feature.properties)));
            const state = stateOf(matchArea(area, c)) ?? -1;
            if (stored.current.get(code) === state) continue;
            stored.current.set(code, state);
            map.setFeatureState({ source: 'areas', sourceLayer: layer, id: code }, { [MATCH_STATE]: state });
          }
        }
        // The areas in view, for the ranked list.
        const seen = new Set<string>();
        const inView: AreaFigures[] = [];
        for (const feature of map.queryRenderedFeatures({ layers: fillIds })) {
          const code = String(feature.properties[idProperty] ?? '');
          const area = figures.current.get(code);
          if (area && !seen.has(code)) {
            seen.add(code);
            inView.push(area);
          }
        }
        latest.current.onAreas(inView, [...figures.current.values()].filter((area) => area.level === 'oa'));
      };
      const soon = () => {
        clearTimeout(timer);
        timer = setTimeout(paint, 80);
      };
      painter.current = { paint: soon };
      map.on('sourcedata', (event) => { if (event.sourceId === 'areas' && event.dataType === 'source') soon(); });
      map.on('moveend', soon);

      const fills = fillIds;
      const select = (point: [number, number]) => {
        const [feature] = map.queryRenderedFeatures(point, { layers: fills });
        latest.current.onSelect(feature ? areaFigures(feature.properties) : null);
      };
      // A tap puts a pin down while the visitor is placing one; otherwise it picks the plot under it (close in) and the area.
      const tap = (point: [number, number], at: { lng: number; lat: number }) => {
        if (latest.current.placing) {
          const [feature] = map.queryRenderedFeatures(point, { layers: fills });
          const name = feature?.properties?.[metrics.tiles.properties.name];
          latest.current.onPlace({ ...at, near: typeof name === 'string' && name ? name : null });
          return;
        }
        // Tapping the home marker opens the home's plot card, from any zoom.
        if (map.getLayer(HOME_MARKER) && map.queryRenderedFeatures(point, { layers: [HOME_MARKER] }).length) {
          latest.current.onHome();
          // Close in, the area under the home is picked once the map has arrived, so the panel shows the home's own area.
          const home = latest.current.home;
          if (home) {
            map.once('moveend', () => map.once('idle', () => {
              const at = map.project([home.lng, home.lat]);
              select([at.x, at.y]);
            }));
            map.flyTo({ center: [home.lng, home.lat], zoom: Math.max(map.getZoom(), 17), essential: false });
          } else select(point);
          return;
        }
        const [plot] = map.getLayer(PLOTS_FILL) ? map.queryRenderedFeatures(point, { layers: [PLOTS_FILL] }) : [];
        const figures = plot ? plotFigures(plot.properties) : null;
        latest.current.onPlot(figures ? { ...figures, ...at } : null);
        select(point);
      };
      map.on('click', (event) => tap([event.point.x, event.point.y], { lng: event.lngLat.lng, lat: event.lngLat.lat }));
      map.getCanvas().addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          const centre = map.getCenter();
          tap([map.getCanvas().clientWidth / 2, map.getCanvas().clientHeight / 2], { lng: centre.lng, lat: centre.lat });
        }
        if (event.key === 'Escape') {
          latest.current.onPlot(null);
          latest.current.onSelect(null);
        }
      });
      map.on('styleimagemissing', (event) => {
        if (event.id === HOME_ICON && !map.hasImage(HOME_ICON)) map.addImage(HOME_ICON, homeIconImage(latest.current.scheme), { pixelRatio: 2 });
      });
      map.on('error', (event) => {
        reportError(event.error);
        // A failed tile after the first draw shouldn't replace a working map.
        if (!map.loaded()) latest.current.onFailed();
      });
      map.once('idle', () => {
        if (map.getLayer(PLOTS_SELECTED)) setPlot(map, latest.current.selectedPlot);
        applyState(map, manifest, latest.current); // catches changes made while the map was loading
        showUser(map, latest.current.userLocation);
        showPins(map, latest.current.criteria, latest.current.units);
        showHome(map, latest.current.home);
        painter.current?.paint();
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
      clearTimeout(timer);
      painter.current = null;
      mapRef.current?.remove();
      mapRef.current = null;
      painted.clear();
    };
  }, [manifest, tilesBase, scheme, plotsOn]);

  useEffect(() => {
    const map = mapRef.current;
    // Not gated on the tiles having loaded (setPlot checks the layer exists), or clearing a plot while tiles arrive would leave its outline.
    if (map) setPlot(map, selectedPlot);
  }, [selectedPlot]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.isStyleLoaded()) applyState(map, manifest, { shading, overlays, selectedCode, palette, scheme });
  }, [manifest, shading, overlays, selectedCode, palette, scheme]);

  // New criteria: every stored state is out of date, so each area is worked out again.
  useEffect(() => {
    stored.current.clear();
    painter.current?.paint();
    const map = mapRef.current;
    if (map?.isStyleLoaded()) showPins(map, criteria, units);
  }, [criteria, units]);

  const homeLng = home?.lng, homeLat = home?.lat, homePlot = home?.plotId;
  useEffect(() => {
    const map = mapRef.current;
    // Not gated on the tiles having loaded: the source exists from the start, and a save happens while tiles are still arriving.
    if (map?.getSource(HOME_SOURCE)) showHome(map, homeLng === undefined || homeLat === undefined ? null : { lng: homeLng, lat: homeLat, plotId: homePlot ?? null });
  }, [homeLng, homeLat, homePlot]);

  useEffect(() => {
    const map = mapRef.current;
    if (map?.isStyleLoaded()) showUser(map, userLocation);
  }, [userLocation]);

  useEffect(() => {
    if (flyTo) mapRef.current?.flyTo({ center: [flyTo.lng, flyTo.lat], zoom: flyTo.zoom, essential: false });
  }, [flyTo]);

  return (
    <>
      <div ref={container} data-placing={placing} className="h-full w-full" style={{ ["--map-bottom" as string]: bottomOffset }} />
      {/* Shows where Enter will look, for keyboard users. */}
      <div aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 hidden size-5 -translate-1/2 rounded-full border-2 border-foreground [div:has(canvas:focus-visible)~&]:block" />
    </>
  );
}
