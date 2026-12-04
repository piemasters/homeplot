'use client';

import { areaBand, DEFAULT_CRITERIA, isCovered, MAX_PINS, matchArea, parseManifest, profileCriteria, rank, type AreaFigures, type Criteria, type Place, type ProfileId, type TilesManifest } from '@app/shared';
import dynamic from 'next/dynamic';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LayersIcon, SlidersIcon } from '@/components/icons';
import { AreaPanel } from '@/components/map/area-panel';
import { BottomSheet, SHEET_HEIGHT, type SheetState } from '@/components/map/bottom-sheet';
import { useHome } from '@/lib/home';
import { PlotCard } from '@/components/map/plot-card';
import { LayerPanel } from '@/components/map/layer-panel';
import { Legend } from '@/components/map/legend';
import { MapView, type FlyTarget, type PlacedPin, type TappedPlot } from '@/components/map/map-view';
import { SearchBox } from '@/components/map/search-box';
import { FeatureGate } from '@/components/feature-gate';
import { Button } from '@/components/ui/button';
import { track } from '@/lib/analytics';
import { syncUrl, useCriteria } from '@/lib/criteria-store';
import { useEntitlement } from '@/lib/entitlements';
import { reportError } from '@/lib/errors';
import { priceEdges, type OverlayId, type Shading } from '@/lib/map-style';
import { useHighContrast } from '@/lib/palette';
import { useScheme } from '@/lib/theme';
import { useUnits } from '@/lib/units';
import { useShortlist, type Saved } from '@/lib/shortlist';
import { useMediaQuery } from '@/lib/use-media-query';

type Status = 'loading' | 'ready' | 'error';

// These are only needed once the visitor opens them, so they're fetched then and don't count towards the first load (§15.2).
const CriteriaPanel = dynamic(() => import('@/components/map/criteria-panel').then((m) => m.CriteriaPanel), { ssr: false });
const MatchesList = dynamic(() => import('@/components/map/matches-list').then((m) => m.MatchesList), { ssr: false });
const ProfilePicker = dynamic(() => import('@/components/map/profile-picker').then((m) => m.ProfilePicker), { ssr: false });

/** The map page's body: the map, search, layers, the legend, and the panel for the selected area. */
export function MapShell({ tilesBaseUrl }: { tilesBaseUrl: string }) {
  const desktop = useMediaQuery('(min-width: 768px)');
  // The map files' list, and where they are, set together so the map isn't rebuilt by a new object on every draw.
  const [loaded, setLoaded] = useState<{ manifest: TilesManifest; base: URL } | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [attempt, setAttempt] = useState(0);
  const pathname = usePathname();
  const router = useRouter();
  const view: 'map' | 'matches' = pathname === '/matches' ? 'matches' : 'map';
  const { criteria, loaded: criteriaLoaded, update } = useCriteria();
  const [palette] = useHighContrast();
  const scheme = useScheme();
  const units = useUnits();
  const shortlist = useShortlist();
  const pinLimit = Math.min(useEntitlement('near_places').limit, MAX_PINS);
  const [shading, setShading] = useState<Shading>({ kind: 'match' });
  // The areas in view and every area loaded, for the ranked list; sent by the map whenever they change.
  const [areas, setAreas] = useState<{ inView: AreaFigures[]; loaded: AreaFigures[] }>({ inView: [], loaded: [] });
  const [leftTab, setLeftTab] = useState<'criteria' | 'matches' | 'layers'>('criteria');
  const [overlays, setOverlays] = useState<OverlayId[]>([]);
  const [selected, setSelected] = useState<AreaFigures | null>(null);
  const [sheet, setSheet] = useState<SheetState>('peek');
  const [flyTo, setFlyTo] = useState<FlyTarget | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [plot, setPlot] = useState<TappedPlot | null>(null);
  const [placing, setPlacing] = useState(false);
  const plotsOn = useEntitlement('plot_boundaries').allowed;
  const home = useHome();
  const [userLocation, setUserLocation] = useState<{ lng: number; lat: number } | null>(null);
  const layers = useRef<HTMLDialogElement>(null);
  const criteriaDialog = useRef<HTMLDialogElement>(null);
  const [criteriaOpen, setCriteriaOpen] = useState(false);
  // Moving between the map and the matches keeps the criteria in the address bar.
  useEffect(() => syncUrl(), [pathname]);
  const first = useRef<HTMLDialogElement>(null);
  // Until a visitor chooses, the map shows the balanced starting point behind the first-visit question.
  const active: Criteria = criteria ?? DEFAULT_CRITERIA;
  const needsChoice = criteriaLoaded && criteria === null;
  const startingProfiles = useEntitlement('starting_profiles').allowed;

  // Opening /matches shows the list in the side panel (adjusting during the render, so there's no extra draw).
  const [seenView, setSeenView] = useState(view);
  if (view !== seenView) {
    setSeenView(view);
    if (view === 'matches') setLeftTab('matches');
  }
  useEffect(() => {
    const dialog = first.current;
    if (needsChoice && startingProfiles && dialog && !dialog.open) dialog.showModal();
  }, [needsChoice, startingProfiles]);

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

  const choose = useCallback((area: AreaFigures | null, from: 'map' | 'list' = 'map', rankInList?: number | null) => {
    setSelected(area);
    setSheet(area ? 'half' : 'peek');
    // The code is of whatever size of area was tapped: an Output Area up close, a larger one when zoomed out.
    if (area) {
      const result = matchArea(area, active);
      void track('area_opened', { source: from, oa_code: area.code, ...(area.level && { level: area.level }), ...(result.match !== null && { match_pct: result.match }), ...(rankInList ? { rank: rankInList } : {}) });
    }
  }, [active]);

  // The home marker: selects the home's plot (the map then brings itself in close and picks the area under it).
  function openHome() {
    if (home && home.plotId !== null && home.areaM2 !== null) setPlot({ id: home.plotId, areaM2: home.areaM2, lng: home.lng, lat: home.lat });
  }

  function choosePlot(next: TappedPlot | null) {
    setPlot(next);
    if (next) void track('plot_selected', { area_m2_band: areaBand(next.areaM2) });
  }

  // "Tap the map to drop a pin": the panel is put away so the map can be tapped, and comes back with the pin added.
  function startPlacing() {
    setPlacing(true);
    setNotice(null);
    criteriaDialog.current?.close();
  }
  function stopPlacing() {
    setPlacing(false);
    if (!desktop) {
      setCriteriaOpen(true);
      criteriaDialog.current?.showModal();
    }
  }
  function placePin({ lng, lat, near }: PlacedPin) {
    if (loaded && !isCovered({ lng, lat }, loaded.manifest.areas.bounds)) {
      setNotice('That’s outside the preview. It only covers part of south London and Surrey so far.');
      return;
    }
    const pin = { label: near ? `Pin near ${near}` : 'Dropped pin', lat, lng, maxKm: 5 };
    update({ ...active, filters: { ...active.filters, pins: [...active.filters.pins, pin].slice(0, pinLimit) } });
    void track('pin_added', { pins_count: Math.min(active.filters.pins.length + 1, pinLimit), max_km: 5 });
    stopPlacing();
  }
  useEffect(() => {
    if (!placing) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') stopPlacing();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function openFromList(area: AreaFigures, position: number | null) {
    choose(area, 'list', position);
    if (area.lat !== null && area.lng !== null) setFlyTo({ lng: area.lng, lat: area.lat, zoom: 14.5, id: Date.now() });
    if (view === 'matches' && !desktop) router.push('/');
  }
  function openSaved(item: Saved) {
    setSelected(null);
    if (item.lat !== null && item.lng !== null) setFlyTo({ lng: item.lng, lat: item.lat, zoom: 14.5, id: Date.now() });
    if (view === 'matches' && !desktop) router.push('/');
  }
  function chooseProfile(profile: ProfileId, budget: number | null) {
    const next = profileCriteria(profile);
    if (budget) next.filters.price = { types: ['D', 'S', 'T', 'F'], max: budget };
    update(next);
    void track('profile_chosen', { profile_id: profile });
    first.current?.close();
  }
  // Taking a filter off from the list's chips.
  function removeChip(id: string) {
    const f = { ...active.filters };
    if (id === 'price') delete f.price;
    else if (id === 'flood') delete f.maxFloodZone;
    else if (id === 'surface_water') delete f.maxSurfaceWaterRisk;
    else if (id === 'station') delete f.maxStationDistanceM;
    else if (id === 'conservation') delete f.excludeConservationAreas;
    else if (id.startsWith('pin')) f.pins = f.pins.filter((_, i) => `pin${i}` !== id);
    update({ ...active, compare: id === 'compare' ? 'england' : active.compare, filters: f });
  }
  const editCriteria = () => {
    if (desktop) setLeftTab('criteria');
    else {
      setCriteriaOpen(true);
      criteriaDialog.current?.showModal();
    }
  };
  const showMatches = () => {
    criteriaDialog.current?.close();
    if (desktop) setLeftTab('matches');
    else router.push('/matches');
  };

  const selectedResult = useMemo(() => (selected ? matchArea(selected, active, units) : null), [selected, active, units]);
  const matching = useMemo(() => rank(areas.inView.map((area) => ({ area, result: matchArea(area, active) }))).length, [areas.inView, active]);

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

  const layerPanel = <FeatureGate feature="map_layers"><LayerPanel shading={shading} onShading={setShading} overlays={overlays} onOverlays={setOverlays} /></FeatureGate>;
  const criteriaPanel = <FeatureGate feature="match_engine"><CriteriaPanel criteria={active} onChange={update} matching={areas.inView.length ? matching : null} onShowMatches={showMatches} onPlacePin={startPlacing} maxPins={pinLimit} /></FeatureGate>;
  const matchesList = (
    <FeatureGate feature="ranked_list">
    <MatchesList inView={areas.inView} loaded={areas.loaded} criteria={active} palette={palette} selectedCode={selected?.code ?? null} saved={shortlist.saved}
      onOpen={openFromList} onOpenSaved={openSaved} onRemoveSaved={(code) => shortlist.toggle({ code, level: null, name: null, lat: null, lng: null })} onNote={shortlist.setNote}
      onEditCriteria={editCriteria} onChipRemoved={removeChip} />
    </FeatureGate>
  );
  const closeArea = () => {
    choose(null);
    setPlot(null);
  };
  const areaPanel = (area: AreaFigures) => (
    <AreaPanel area={area} shading={shading} priceEdges={panelEdges} onClose={closeArea} criteria={active} result={selectedResult} palette={palette} saved={shortlist.has(area.code)}
      onToggleSaved={() => shortlist.toggle({ code: area.code, level: area.level, name: area.street ? `${area.name ?? 'Area'}, near ${area.street}` : area.name, lat: area.lat, lng: area.lng })} />
  );
  const panelEdges = shading.kind === 'price' && loaded ? priceEdges(loaded.manifest, shading.types) : undefined;

  return (
    <div className="relative flex min-h-0 flex-1" data-status={status}>
      {desktop && (
        <aside aria-label="Panels" className="w-96 flex-none overflow-y-auto border-r border-border bg-background">
          <div role="tablist" aria-label="Panels" className="sticky top-0 z-10 flex gap-1 border-b border-border bg-background p-2">
            {(['criteria', 'matches', 'layers'] as const).map((id) => (
              <button key={id} type="button" role="tab" aria-selected={leftTab === id} onClick={() => setLeftTab(id)}
                className={`min-h-11 flex-1 rounded-full px-3 text-sm font-bold ${leftTab === id ? 'bg-accent text-primary' : ''}`}>
                {id === 'criteria' ? 'Criteria' : id === 'matches' ? 'Matches' : 'Layers'}
              </button>
            ))}
          </div>
          <div role="tabpanel" className={leftTab === 'matches' ? '' : 'p-4'}>
            {leftTab === 'criteria' ? criteriaPanel : leftTab === 'matches' ? matchesList : layerPanel}
          </div>
        </aside>
      )}

      <div className="relative min-h-0 min-w-0 flex-1">
        {loaded && (
          <MapView manifest={loaded.manifest} tilesBase={loaded.base}
            shading={shading} overlays={overlays} criteria={active} palette={palette} scheme={scheme} selectedCode={selected?.code ?? null} plotsOn={plotsOn && !!loaded.manifest.plots} selectedPlot={plot?.id ?? null} onPlot={choosePlot}
            placing={placing} onPlace={placePin} home={home} onHome={openHome} flyTo={flyTo}
            userLocation={userLocation} onLocate={locate} bottomOffset={desktop ? '0px' : `calc(${SHEET_HEIGHT[sheet]} + 0.25rem)`}
            onReady={() => setStatus((s) => (s === 'loading' ? 'ready' : s))} onFailed={() => setStatus('error')} onSelect={(area) => choose(area)}
            onAreas={(inView, loadedAreas) => setAreas({ inView, loaded: loadedAreas })} />
        )}

        <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-col gap-2 md:right-auto md:w-96">
          <div className="pointer-events-auto flex items-start gap-2">
            <div className="min-w-0 flex-1"><SearchBox onPick={pick} /></div>
            {!desktop && (
              <>
                <button type="button" onClick={editCriteria} className="flex size-13 flex-none items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
                  <SlidersIcon />
                  <span className="sr-only">Criteria</span>
                </button>
                <button type="button" onClick={() => layers.current?.showModal()} className="flex size-13 flex-none items-center justify-center rounded-full bg-card text-primary shadow-lg">
                  <LayersIcon />
                  <span className="sr-only">Layers</span>
                </button>
              </>
            )}
          </div>
          {placing && (
            <p role="status" className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl bg-card px-4 py-3 text-sm font-bold shadow-lg">
              Tap the map to place your pin.
              <Button variant="soft" onClick={stopPlacing}>Cancel</Button>
            </p>
          )}
          {notice && (
            <p role="status" className="pointer-events-auto rounded-2xl bg-card px-4 py-3 text-sm shadow-lg">
              {notice}
              <button type="button" className="ml-2 font-bold text-primary underline" onClick={() => setNotice(null)}>Dismiss</button>
            </p>
          )}
        </div>

        {status === 'loading' && (
          <p role="status" className="absolute top-20 left-1/2 z-10 -translate-x-1/2 rounded-full bg-card px-4 py-2 text-sm font-bold shadow-lg">
            Loading the map…
          </p>
        )}
        {status === 'error' && (
          <div role="alert" className="absolute inset-x-4 top-24 z-30 flex flex-col items-center gap-2 rounded-3xl bg-card p-4 text-center shadow-lg md:mx-auto md:max-w-sm">
            <p className="font-bold">The map couldn’t be loaded.</p>
            <p className="text-sm text-muted-foreground">Check your connection and try again.</p>
            <Button onClick={() => { setStatus('loading'); setLoaded(null); setSelected(null); setAttempt((n) => n + 1); }}>Try again</Button>
          </div>
        )}

        <div className="pointer-events-none absolute left-3 z-10 md:bottom-4" style={desktop ? undefined : { bottom: `calc(${SHEET_HEIGHT[sheet]} + 0.5rem)` }}>
          <div className="pointer-events-auto"><Legend shading={shading} overlays={overlays} priceEdges={panelEdges} palette={palette} compare={active.compare} /></div>
        </div>

        {!desktop && (
          <BottomSheet state={sheet} onState={setSheet} title="Area details">
            {plot && <PlotCard plot={plot} area={selected} onClose={() => setPlot(null)} />}
            {selected ? areaPanel(selected) : (
              <p className="px-4 pb-4 text-sm text-muted-foreground">Tap an area on the map to see its figures.</p>
            )}
          </BottomSheet>
        )}
      </div>

      {desktop && (selected || plot) && (
        <aside aria-label="Selected area" className="w-96 flex-none overflow-y-auto border-l border-border bg-background">
          {plot && <PlotCard plot={plot} area={selected} onClose={() => setPlot(null)} />}
          {selected && areaPanel(selected)}
        </aside>
      )}

      {!desktop && view === 'matches' && (
        <div className="absolute inset-0 z-20 overflow-y-auto bg-background">{matchesList}</div>
      )}

      <dialog ref={first} aria-label="What matters most?" className="m-auto max-h-[90dvh] w-[min(28rem,92vw)] overflow-y-auto rounded-3xl bg-background shadow-2xl backdrop:bg-black/40" onCancel={(e) => e.preventDefault()}>
        {needsChoice && startingProfiles && <ProfilePicker onChoose={chooseProfile} />}
      </dialog>

      {!desktop && (
        <dialog ref={criteriaDialog} aria-label="What matters to you?" onClose={(e) => { if (e.target === e.currentTarget) setCriteriaOpen(false); }} className="m-auto max-h-[90dvh] w-[min(28rem,92vw)] overflow-y-auto rounded-3xl bg-background p-4 shadow-2xl backdrop:bg-black/40">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-lg font-extrabold">What matters to you?</h2>
            <Button variant="soft" onClick={() => criteriaDialog.current?.close()}>Done</Button>
          </div>
          {criteriaOpen && criteriaPanel}
        </dialog>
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
