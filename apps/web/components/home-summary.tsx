'use client';

import Link from 'next/link';
import { plotSizeText } from '@app/shared';
import { HomeCards } from '@/components/home-cards';
import { Button } from '@/components/ui/button';
import { useEntitlement } from '@/lib/entitlements';
import { forgetHome, useHome } from '@/lib/home';
import { useUnits } from '@/lib/units';

/** The My Home page's content: the saved home and the dashboard's cards, which fill in with data in later steps. */
export function HomeSummary() {
  const home = useHome();
  const canSave = useEntitlement('home_local_save').allowed;
  const dashboard = useEntitlement('home_dashboard').allowed;
  const units = useUnits();
  if (!canSave) return <p className="mt-2">Saving a home isn’t available yet.</p>;
  if (!home) {
    return (
      <>
        <p className="mt-2">Tap a property outline on the map, close in, and choose “This is my home”. It’s kept in this browser only.</p>
        <Link href="/" className="mt-4 inline-flex min-h-11 items-center font-bold text-primary underline">Go to the map</Link>
      </>
    );
  }
  return (
    <>
      <section aria-label="Your home" className="mt-3 rounded-lg border border-border p-4">
        <h2 className="text-lg font-extrabold">{home.name ? `Home near ${home.name}` : 'Your home'}</h2>
        {home.areaM2 && <p className="text-sm font-bold">Plot: {plotSizeText(home.areaM2, units)}</p>}
        <p className="mt-1 text-sm text-muted-foreground">Saved in this browser only. Nothing about it is stored on our side.</p>
      </section>
      {dashboard && <HomeCards />}
      <div className="mt-4 flex flex-wrap gap-3">
        <Link href="/" className="inline-flex min-h-11 items-center font-bold text-primary underline">Back to the map</Link>
        <Button variant="soft" onClick={forgetHome}>Forget this home</Button>
      </div>
    </>
  );
}
