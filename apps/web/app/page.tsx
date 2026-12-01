import { brand } from '@app/shared';
import Link from 'next/link';
import { AccountLink } from '@/components/account-link';
import { AreaMap } from '@/components/area-map';
import { ConsentBanner } from '@/components/consent-banner';
import { FeatureGate } from '@/components/feature-gate';
import { stage } from '@/lib/config';

export default function Home() {
  return (
    <main className="flex h-dvh flex-col">
      <header className="flex items-center gap-3 border-b border-border bg-white px-4 py-2">
        <h1 className="text-lg font-extrabold">{brand.name}</h1>
        {stage.appStage === 'prototype' && (
          <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-primary">Preview</span>
        )}
        <nav aria-label="Site" className="ml-auto flex gap-4">
          <Link href="/privacy" className="inline-flex min-h-11 items-center text-sm font-bold text-primary underline">
            Privacy
          </Link>
          <AccountLink />
        </nav>
      </header>
      <ConsentBanner />
      <FeatureGate feature="area_map">
        <AreaMap tilesBaseUrl={stage.tilesBaseUrl} />
      </FeatureGate>
    </main>
  );
}
