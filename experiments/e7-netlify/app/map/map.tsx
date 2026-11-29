'use client';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef, useState } from 'react';

export default function Map({ url }: { url: string }) {
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState('loading');

  useEffect(() => {
    let remove: (() => void) | undefined;
    let cancelled = false;
    (async () => {
      const maplibregl = await import('maplibre-gl');
      const { Protocol } = await import('pmtiles');
      if (cancelled) return;
      maplibregl.setWorkerUrl('/maplibre/maplibre-gl-worker.mjs');
      maplibregl.addProtocol('pmtiles', new Protocol().tile);
      const map = new maplibregl.Map({
        container: container.current!,
        center: [-0.0925, 51.3755],
        zoom: 11.5,
        attributionControl: { customAttribution: 'Boundaries: Office for National Statistics, OGL v3.0' },
        style: {
          version: 8,
          sources: { oa: { type: 'vector', url: `pmtiles://${url}` } },
          layers: [
            { id: 'bg', type: 'background', paint: { 'background-color': '#ffffff' } },
            { id: 'fill', type: 'fill', source: 'oa', 'source-layer': 'oa', paint: { 'fill-color': '#21918c', 'fill-outline-color': '#ffffff' } },
          ],
        },
      });
      remove = () => map.remove();
      map.on('error', (e) => setStatus(`error: ${e.error?.message}`));
      map.once('idle', () => {
        const drawn = map.queryRenderedFeatures({ layers: ['fill'] }).length;
        setStatus((s) => (s.startsWith('error') ? s : `drawn: ${drawn}`));
      });
    })().catch((e) => setStatus(`error: ${e.message}`));
    return () => {
      cancelled = true;
      remove?.();
    };
  }, [url]);

  return (
    <main>
      <p id="status" role="status">{status}</p>
      <div ref={container} style={{ height: '75vh' }} />
    </main>
  );
}
