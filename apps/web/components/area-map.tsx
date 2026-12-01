'use client';

import 'maplibre-gl/dist/maplibre-gl.css';
import { metrics, parseManifest, scoreColourExpression } from '@app/shared';
import type { ExpressionSpecification, Map as MapLibreMap, MapGeoJSONFeature, PointLike } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { AreaCard, type SelectedArea } from '@/components/area-card';
import { Legend } from '@/components/legend';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/analytics';
import { reportError } from '@/lib/errors';

type Status = 'loading' | 'ready' | 'error';

const numberOrNull = (value: unknown) => (typeof value === 'number' ? value : null);

const toArea = (feature: MapGeoJSONFeature): SelectedArea => ({
  code: String(feature.properties.oa_code),
  score: numberOrNull(feature.properties.greenspace),
  regionScore: numberOrNull(feature.properties.greenspace_region),
});

export function AreaMap({ tilesBaseUrl }: { tilesBaseUrl: string }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [attempt, setAttempt] = useState(0);
  const [selected, setSelected] = useState<SelectedArea | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!tilesBaseUrl) throw new Error('NEXT_PUBLIC_TILES_BASE_URL is not set');
      const base = new URL(`${tilesBaseUrl}/`, window.location.origin);
      const response = await fetch(new URL('tiles.json', base), { cache: 'no-cache' });
      if (!response.ok) throw new Error(`tiles.json returned ${response.status}`);
      const manifest = parseManifest(await response.json());
      const [maplibregl, { Protocol }] = await Promise.all([import('maplibre-gl'), import('pmtiles')]);
      if (cancelled || !container.current) return;

      maplibregl.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
      maplibregl.addProtocol('pmtiles', new Protocol().tile);
      const { areas } = manifest;
      const map = new maplibregl.Map({
        container: container.current,
        bounds: areas.bounds,
        fitBoundsOptions: { padding: 24 },
        // The file holds nothing wider than its lowest zoom, so zooming out further would show a blank map.
        minZoom: areas.minZoom,
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: false,
        style: {
          version: 8,
          sources: { areas: { type: 'vector', url: `pmtiles://${new URL(areas.file, base).href}` } },
          layers: [
            { id: 'background', type: 'background', paint: { 'background-color': '#eeede9' } },
            {
              id: 'areas', type: 'fill', source: 'areas', 'source-layer': areas.layer,
              paint: { 'fill-color': scoreColourExpression('greenspace') as ExpressionSpecification },
            },
            {
              id: 'outlines', type: 'line', source: 'areas', 'source-layer': areas.layer,
              paint: { 'line-color': '#ffffff', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.2, 14, 1] },
            },
            {
              id: 'selected', type: 'line', source: 'areas', 'source-layer': areas.layer,
              filter: ['==', ['get', 'oa_code'], ''], paint: { 'line-color': '#74355f', 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 2, 14, 4] },
            },
          ],
        },
      });
      // Data credits sit at the top, clear of the legend and the area card.
      map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: manifest.attribution.join(' · ') }), 'top-right');
      map.touchZoomRotate.disableRotation();
      map.getCanvas().setAttribute('aria-label', 'Map of areas coloured by score. Arrow keys move the map; press Enter to see the area in the centre.');
      mapRef.current = map;

      const select = (point: PointLike) => {
        const [feature] = map.queryRenderedFeatures(point, { layers: ['areas'] });
        const area = feature ? toArea(feature) : null;
        setSelected(area);
        if (area) void track('area_opened', { source: 'map', oa_code: area.code });
      };
      map.on('click', (event) => select(event.point));
      map.getCanvas().addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          const { clientWidth, clientHeight } = map.getCanvas();
          select([clientWidth / 2, clientHeight / 2]);
        }
        if (event.key === 'Escape') setSelected(null);
      });
      map.on('error', (event) => {
        reportError(event.error);
        // A failed tile after the first draw shouldn't replace a working map.
        setStatus((current) => (current === 'loading' ? 'error' : current));
      });
      map.once('idle', () => setStatus((current) => (current === 'loading' ? 'ready' : current)));
    })().catch((error: unknown) => {
      reportError(error);
      if (!cancelled) setStatus('error');
    });
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, [tilesBaseUrl, attempt]);

  useEffect(() => {
    if (status === 'ready') mapRef.current?.setFilter('selected', ['==', ['get', 'oa_code'], selected?.code ?? '']);
  }, [selected, status]);

  return (
    <div className="relative min-h-0 flex-1" data-status={status}>
      <div ref={container} className="group/map h-full w-full" />
      {/* Shows where Enter will look, for keyboard users. */}
      <div aria-hidden="true" className="pointer-events-none absolute top-1/2 left-1/2 hidden size-5 -translate-1/2 rounded-full border-2 border-foreground [div:has(canvas:focus-visible)~&]:block" />
      {status === 'loading' && (
        <p role="status" className="absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-white px-4 py-2 text-sm font-bold shadow-lg">
          Loading {metrics.metrics.greenspace.label.toLowerCase()} scores…
        </p>
      )}
      {status === 'error' && (
        <div role="alert" className="absolute inset-x-4 top-4 flex flex-col items-center gap-2 rounded-3xl bg-white p-4 text-center shadow-lg">
          <p className="font-bold">The map couldn’t be loaded.</p>
          <p className="text-sm text-muted-foreground">Check your connection and try again.</p>
          <Button
            onClick={() => {
              setStatus('loading');
              setSelected(null);
              setAttempt((n) => n + 1);
            }}
          >
            Try again
          </Button>
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-start gap-2 sm:left-4 sm:max-w-md sm:pb-4">
        <div className={`pointer-events-auto ml-3 sm:ml-0 ${selected ? '' : 'mb-3 sm:mb-0'}`}>
          <Legend />
        </div>
        {selected && (
          <div className="pointer-events-auto w-full" aria-live="polite">
            <AreaCard area={selected} onClose={() => setSelected(null)} />
          </div>
        )}
      </div>
    </div>
  );
}
