'use client';

import { brand } from '@app/shared';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { ConsentBanner } from '@/components/consent-banner';
import { FeatureGate } from '@/components/feature-gate';
import { MapShell } from '@/components/map/map-shell';
import { BottomNav, TopBar } from '@/components/site-nav';
import { stage } from '@/lib/config';

/** The frame for the map and the list of matches. They share one map, so moving between them doesn't reload it. */
export function ExploreFrame({ children }: { children: ReactNode }) {
  const current = usePathname() === '/matches' ? 'matches' : 'map';
  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <TopBar current={current} />
      <ConsentBanner />
      <main className="flex min-h-0 flex-1 flex-col">
        <h1 className="sr-only">{brand.name}: map of areas</h1>
        <FeatureGate feature="area_map">
          <MapShell tilesBaseUrl={stage.tilesBaseUrl} />
        </FeatureGate>
        {children}
      </main>
      <BottomNav current={current} />
    </div>
  );
}
