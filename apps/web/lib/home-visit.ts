'use client';

import { useEffect, useRef, useState } from 'react';
import { parseVisit, snapshotOf, whatsNew, type HomeSummary, type WhatsNewItem } from '@app/shared/home-summary';

// "New since your last visit" for a home kept in this browser (feature `home_whats_new`, §6.5). What was last seen is kept on
// the device, beside the saved home; nothing is sent. The key doesn't use the product name (§18.1).
const KEY = 'home.visit.v1';

export interface WhatsNew {
  /** The day of the last visit, or null on the first visit to this home. */
  since: string | null;
  items: WhatsNewItem[];
}

const read = (): string | null => {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

/**
 * Compares the dashboard with what was seen last time, then remembers what it shows now. The result stays the same until the
 * page is left, so the highlights are still there when you move between tabs.
 */
export function useWhatsNew(oa: string | null, summary: HomeSummary | null, enabled: boolean): WhatsNew | null {
  const [result, setResult] = useState<WhatsNew | null>(null);
  const done = useRef<HomeSummary | null>(null);
  useEffect(() => {
    if (!enabled || !oa || !summary || done.current === summary) return;
    done.current = summary;
    const stored = parseVisit(read());
    const before = stored && stored.oa === oa ? stored.snapshot : null;
    setResult(before ? { since: before.visited, items: whatsNew(summary, before) } : { since: null, items: [] });
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ oa, snapshot: snapshotOf(summary, new Date().toISOString().slice(0, 10)) }));
    } catch {
      // Not kept, so the next visit starts afresh.
    }
  }, [oa, summary, enabled]);
  return enabled ? result : null;
}
