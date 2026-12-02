import { brand } from '@app/shared';
import { ConsentBanner } from '@/components/consent-banner';
import { FeatureGate } from '@/components/feature-gate';
import { MapShell } from '@/components/map/map-shell';
import { BottomNav, TopBar } from '@/components/site-nav';
import { stage } from '@/lib/config';

export default function Home() {
  return (
    <div className="flex h-dvh flex-col">
      <TopBar current="map" />
      <ConsentBanner />
      <main className="flex min-h-0 flex-1 flex-col">
        <h1 className="sr-only">{brand.name}: map of areas</h1>
        <FeatureGate feature="area_map">
          <MapShell tilesBaseUrl={stage.tilesBaseUrl} />
        </FeatureGate>
      </main>
      <BottomNav current="map" />
    </div>
  );
}
