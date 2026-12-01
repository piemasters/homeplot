import { brand } from '@app/shared';
import { AreaMap } from '@/components/area-map';
import { FeatureGate } from '@/components/feature-gate';
import { appStage, tilesBaseUrl } from '@/lib/config';

export default function Home() {
  return (
    <main className="flex h-dvh flex-col">
      <header className="flex items-center gap-3 border-b border-border bg-white px-4 py-2">
        <h1 className="text-lg font-extrabold">{brand.name}</h1>
        {appStage === 'prototype' && (
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-primary">Preview</span>
        )}
      </header>
      <FeatureGate feature="area_map">
        <AreaMap tilesBaseUrl={tilesBaseUrl} />
      </FeatureGate>
    </main>
  );
}
