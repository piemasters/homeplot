'use client';

import type { Units } from '@app/shared';
import { useSyncExternalStore } from 'react';

// Metric or imperial, kept in the visitor's browser (§18). Everything is stored in metric; this only changes how it is shown.
// The key doesn't use the product name (§18.1).
const KEY = 'units';
const CHANGED = 'units-changed';
let memory: Units = 'metric';

const read = (): Units => {
  try {
    return window.localStorage.getItem(KEY) === 'imperial' ? 'imperial' : memory;
  } catch {
    return memory;
  }
};

export function setUnits(units: Units) {
  memory = units;
  try {
    if (units === 'imperial') window.localStorage.setItem(KEY, units);
    else window.localStorage.removeItem(KEY);
  } catch {
    // Applies until the page is closed.
  }
  window.dispatchEvent(new Event(CHANGED));
}

const subscribe = (listener: () => void) => {
  const onStorage = (event: StorageEvent) => { if (event.key === KEY) listener(); };
  window.addEventListener('storage', onStorage);
  window.addEventListener(CHANGED, listener);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CHANGED, listener);
  };
};

export const useUnits = (): Units => useSyncExternalStore(subscribe, read, () => 'metric');
