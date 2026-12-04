'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { plotSizeText } from '@app/shared';
import type { HomeSummary as Summary } from '@app/shared/home-summary';
import { PropertyPanel, SchoolsPanel, SummaryPanel, TrackersPanel } from '@/components/home-cards';
import { SafetyPanel } from '@/components/home-crime';
import { WhenReady, type SummaryState } from '@/components/home-shell';
import { PricesPanel } from '@/components/home-prices';
import { HomeTabs, PANEL_ID, tabId, type HomeTab } from '@/components/home-tabs';
import { Button } from '@/components/ui/button';
import { useEntitlement } from '@/lib/entitlements';
import { track } from '@/lib/analytics';
import { forgetHome, useHome } from '@/lib/home';
import { useWhatsNew } from '@/lib/home-visit';
import { useUnits } from '@/lib/units';

/** The My Home page's content: the saved home and its tabs, with figures where we have them and "coming soon" where we don't yet. */
export function HomeSummary() {
  const home = useHome();
  const oa = home?.oa ?? null;
  const [state, setState] = useState<SummaryState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<HomeTab>('summary');
  // "See all nearby sales" opens the Prices tab with the list already showing.
  const [salesOpen, setSalesOpen] = useState(false);
  const open = useCallback((next: HomeTab) => {
    setSalesOpen(false);
    setTab(next);
    if (next !== 'summary') void track('home_card_opened', { card: next });
  }, []);
  const openSales = useCallback(() => {
    setSalesOpen(true);
    setTab('prices');
    void track('home_card_opened', { card: 'sales' });
  }, []);
  // Only the area code is sent, never the address or where the home is (§7).
  useEffect(() => {
    if (!oa) return;
    const controller = new AbortController();
    fetch(`/api/home/summary?oa=${encodeURIComponent(oa)}`, { signal: controller.signal })
      .then((response) => (response.ok ? (response.json() as Promise<Summary>) : Promise.reject(new Error(String(response.status)))))
      .then((summary) => {
        setState({ status: 'ready', summary });
        void track('home_dashboard_viewed', { card_count: 8, storage: 'browser' });
      })
      .catch(() => { if (!controller.signal.aborted) setState({ status: 'failed' }); });
    return () => controller.abort();
  }, [oa, attempt]);
  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);
  const canSave = useEntitlement('home_local_save').allowed;
  const whatsNew = useWhatsNew(oa, state.status === 'ready' ? state.summary : null, useEntitlement('home_whats_new').allowed);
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
      {dashboard && (
        <>
          <HomeTabs tab={tab} onTab={open} />
          <div role="tabpanel" id={PANEL_ID} aria-labelledby={tabId(tab)} tabIndex={-1}>
            {tab !== 'summary' && (
              <button type="button" onClick={() => open('summary')} className="mt-4 inline-flex min-h-11 items-center gap-1 rounded-full bg-accent px-4 text-sm font-bold text-primary">
                <span aria-hidden="true">‹</span> Back to summary
              </button>
            )}
            {tab === 'summary' && <SummaryPanel state={state} onRetry={retry} onOpen={open} onOpenSales={openSales} whatsNew={whatsNew} />}
            {tab === 'prices' && <WhenReady state={state} onRetry={retry}>{(summary) => <PricesPanel summary={summary} openSales={salesOpen} />}</WhenReady>}
            {tab === 'safety' && <SafetyPanel state={state} onRetry={retry} />}
            {tab === 'schools' && <SchoolsPanel />}
            {tab === 'property' && <PropertyPanel />}
            {tab === 'trackers' && <TrackersPanel />}
          </div>
        </>
      )}
      <div className="mt-6 flex flex-wrap gap-3">
        <Link href="/" className="inline-flex min-h-11 items-center font-bold text-primary underline">Back to the map</Link>
        <Button variant="soft" onClick={forgetHome}>Forget this home</Button>
      </div>
    </>
  );
}
