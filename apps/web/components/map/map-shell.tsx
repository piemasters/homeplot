'use client';

import { isCovered, parseManifest, type AreaFigures, type Place, type TilesManifest } from '@app/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import { LayersIcon } from '@/components/icons';
import { AreaPanel } from '@/components/map/area-panel';
import { BottomSheet, SHEET_HEIGHT, type SheetState } from '@/components/map/bottom-sheet';
import { LayerPanel } from '@/components/map/layer-panel';
import { Legend } from '@/components/map/legend';
import { MapView, type FlyTarget } from '@/components/map/map-view';
import { SearchBox } from '@/components/map/search-box';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/analytics';
import { reportError } from '@/lib/errors';
import { priceEdges, type OverlayId, type Shading } from '@/lib/map-style';
import { useMediaQuery } from '@/lib/use-media-query';

type Status = 'loading' | 'ready' | 'error';

/** The map page's body: the map, search, layers, the legend, and the panel for the selected area. */
export function MapShell({ tilesBaseUrl }: { tilesBaseUrl: string }) {
  const desktop = useMediaQuery('(min-width: 768px)');
  // The map files' list, and where they are, set together so the map isn't rebuilt by a new object on every draw.
  const [loaded, setLoaded] = useState<{ manifest: TilesManifest; base: URL } | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [attempt, setAttempt] = useState(0);
  const [shading, setShading] = useState<Shading>({ kind: 'greenspace' });
  const [overlays, setOverlays] = useState<OverlayId[]>([]);
  const [selected, setSelected] = useState<AreaFigures | null>(null);
  const [sheet, setSheet] = useState<SheetState>('peek');
  const [flyTo, setFlyTo] = useState<FlyTarget | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<{ lng: number; lat: number } | null>(null);
  const layers = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!tilesBaseUrl) throw new Error('NEXT_PUBLIC_TILES_BASE_URL is not set');
      const base = new URL(`${tilesBaseUrl}/`, window.location.origin);
      const response = await fetch(new URL('tiles.json', base), { cache: 'no-cache' });
      if (!response.ok) throw new Error(`tiles.json returned ${response.status}`);
      const manifest = parseManifest(await response.json());
      if (!cancelled) setLoaded({ manifest, base });
    })().catch((error: unknown) => {
      reportError(error);
      if (!cancelled) setStatus('error');
    });
    return () => {
      cancelled = true;
    };
  }, [tilesBaseUrl, attempt]);

  const choose = useCallback((area: AreaFigures | null) => {
    setSelected(area);
    setSheet(area ? 'half' : 'peek');
    // The code is of whatever size of area was tapped: an Output Area up close, a larger one when zoomed out.
    if (area) void track('area_opened', { source: 'map', oa_code: area.code, ...(area.level && { level: area.level }) });
  }, []);

  function pick(place: Place) {
    if (loaded && !isCovered(place, loaded.manifest.areas.bounds)) {
      setNotice(`${place.label} is outside the preview. It only covers part of south London and Surrey so far.`);
      return;
    }
    setNotice(null);
    setFlyTo({ lng: place.lng, lat: place.lat, zoom: 14, id: Date.now() });
  }

  // Asks the browser where the visitor is. It never leaves the device: it only moves the map and draws a dot.
  function locate() {
    if (!navigator.geolocation) {
      setNotice('Your browser can’t share your location.');
      return;
    }
    setNotice('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const here = { lng: coords.longitude, lat: coords.latitude };
        if (loaded && !isCovered(here, loaded.manifest.areas.bounds)) {
          setNotice('You’re outside the preview. It only covers part of south London and Surrey so far.');
          return;
        }
        setNotice(null);
        setUserLocation(here);
        setFlyTo({ ...here, zoom: 14, id: Date.now() });
      },
      (error) =>
        setNotice(
          error.code === error.PERMISSION_DENIED ? 'Location is switched off for this site. Allow it in your browser’s settings to use this button.'
          : error.code === error.TIMEOUT ? 'Finding your location took too long. Try again.'
          : 'Your location isn’t available just now.',
        ),
      { timeout: 10_000, maximumAge: 60_000 },
    );
  }

  const layerPanel = <LayerPanel shading={shading} onShading={setShading} overlays={overlays} onOverlays={setOverlays} />;
  const closeArea = () => choose(null);
  const panelEdges = shading.kind === 'price' && loaded ? priceEdges(loaded.manifest, shading.types) : undefined;

  return (
    <div className="relative flex min-h-0 flex-1" data-status={status}>
      {desktop && (
        <aside aria-label="Layers" className="w-80 flex-none overflow-y-auto border-r border-border bg-background p-4">{layerPanel}</aside>
      )}

      <div className="relative min-h-0 min-w-0 flex-1">
        {loaded && (
          <MapView manifest={loaded.manifest} tilesBase={loaded.base}
            shading={shading} overlays={overlays} selectedCode={selected?.code ?? null} flyTo={flyTo}
            userLocation={userLocation} onLocate={locate} bottomOffset={desktop ? '0px' : `calc(${SHEET_HEIGHT[sheet]} + 0.25rem)`}
            onReady={() => setStatus((s) => (s === 'loading' ? 'ready' : s))} onFailed={() => setStatus('error')} onSelect={choose} />
        )}

        <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-col gap-2 md:right-auto md:w-96">
          <div className="pointer-events-auto flex items-start gap-2">
            <div className="min-w-0 flex-1"><SearchBox onPick={pick} /></div>
            {!desktop && (
              <button type="button" onClick={() => layers.current?.showModal()} className="flex size-13 flex-none items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
                <LayersIcon />
                <span className="sr-only">Layers</span>
              </button>
            )}
          </div>
          {notice && (
            <p role="status" className="pointer-events-auto rounded-2xl bg-white px-4 py-3 text-sm shadow-lg">
              {notice}
              <button type="button" className="ml-2 font-bold text-primary underline" onClick={() => setNotice(null)}>Dismiss</button>
            </p>
          )}
        </div>

        {status === 'loading' && (
          <p role="status" className="absolute top-20 left-1/2 z-10 -translate-x-1/2 rounded-full bg-white px-4 py-2 text-sm font-bold shadow-lg">
            Loading the map…
          </p>
        )}
        {status === 'error' && (
          <div role="alert" className="absolute inset-x-4 top-24 z-30 flex flex-col items-center gap-2 rounded-3xl bg-white p-4 text-center shadow-lg md:mx-auto md:max-w-sm">
            <p className="font-bold">The map couldn’t be loaded.</p>
            <p className="text-sm text-muted-foreground">Check your connection and try again.</p>
            <Button onClick={() => { setStatus('loading'); setLoaded(null); setSelected(null); setAttempt((n) => n + 1); }}>Try again</Button>
          </div>
        )}

        <div className="pointer-events-none absolute left-3 z-10 md:bottom-4" style={desktop ? undefined : { bottom: `calc(${SHEET_HEIGHT[sheet]} + 0.5rem)` }}>
          <div className="pointer-events-auto"><Legend shading={shading} overlays={overlays} priceEdges={panelEdges} /></div>
        </div>

        {!desktop && (
          <BottomSheet state={sheet} onState={setSheet} title="Area details">
            {selected ? <AreaPanel area={selected} shading={shading} priceEdges={panelEdges} onClose={closeArea} /> : (
              <p className="px-4 pb-4 text-sm text-muted-foreground">Tap an area on the map to see its figures.</p>
            )}
          </BottomSheet>
        )}
      </div>

      {desktop && selected && (
        <aside aria-label="Selected area" className="w-96 flex-none overflow-y-auto border-l border-border bg-background">
          <AreaPanel area={selected} shading={shading} priceEdges={panelEdges} onClose={closeArea} />
        </aside>
      )}

      {!desktop && (
        <dialog ref={layers} aria-label="Layers" className="m-auto max-h-[90dvh] w-[min(28rem,92vw)] overflow-y-auto rounded-3xl bg-background p-4 shadow-2xl backdrop:bg-black/40">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-extrabold">Layers</h2>
            <Button variant="soft" onClick={() => layers.current?.close()}>Done</Button>
          </div>
          {layerPanel}
        </dialog>
      )}
    </div>
  );
}
