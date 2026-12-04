'use client';

import { parseHome, type SavedHome } from '@app/shared';
import { useSyncExternalStore } from 'react';
import { track } from '@/lib/analytics';

// The one home a visitor can keep in this browser (feature `home_local_save`, §1.2). Only its area code ever goes to the server.
// The key doesn't use the product name (§18.1).
const KEY = 'home.v1';
const CHANGED = 'home-changed';
let memory: string | null = null;

const raw = (): string | null => {
  try {
    return window.localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
};

const write = (value: SavedHome | null) => {
  memory = value ? JSON.stringify(value) : null;
  try {
    if (memory) window.localStorage.setItem(KEY, memory);
    else window.localStorage.removeItem(KEY);
  } catch {
    // Applies until the page is closed.
  }
  window.dispatchEvent(new Event(CHANGED));
};

export function saveHome(home: SavedHome, entry: 'plot' | 'report' | 'search') {
  write(home);
  void track('home_saved', { storage: 'browser', entry });
}

export const forgetHome = () => write(null);

const subscribe = (listener: () => void) => {
  const onStorage = (event: StorageEvent) => { if (event.key === KEY) listener(); };
  window.addEventListener('storage', onStorage);
  window.addEventListener(CHANGED, listener);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CHANGED, listener);
  };
};

/** The saved home, or null. The server render has none; the browser fills it in after load. */
export function useHome(): SavedHome | null {
  const text = useSyncExternalStore(subscribe, raw, () => null);
  return parseHome(text);
}
