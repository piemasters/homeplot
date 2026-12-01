'use client';

import { useSyncExternalStore } from 'react';

// The visitor's answer about analytics, kept in their browser. The key doesn't use the product name (§18.1).
export type Consent = 'granted' | 'denied' | 'unasked';

const KEY = 'consent.analytics';
const CHANGED = 'consent-changed';
let fallback: Consent = 'unasked'; // Used when the browser won't store anything.

export function readConsent(): Consent {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === 'granted' || value === 'denied' ? value : fallback;
  } catch {
    return fallback;
  }
}

export function writeConsent(value: 'granted' | 'denied') {
  fallback = value;
  try {
    window.localStorage.setItem(KEY, value);
  } catch {
    // The choice still applies until the page is closed.
  }
  window.dispatchEvent(new Event(CHANGED));
}

function subscribe(listener: () => void) {
  window.addEventListener(CHANGED, listener);
  window.addEventListener('storage', listener); // changed in another tab
  return () => {
    window.removeEventListener(CHANGED, listener);
    window.removeEventListener('storage', listener);
  };
}

/** Null while the page is first drawn, before the browser's answer is known. */
export const useConsent = (): Consent | null => useSyncExternalStore<Consent | null>(subscribe, readConsent, () => null);
