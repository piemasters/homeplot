'use client';

import type { PaletteName } from '@app/shared';
import { useSyncExternalStore } from 'react';

// The high-contrast colour setting (§18.2), kept in the visitor's browser. The key doesn't use the product name (§18.1).
const KEY = 'palette.high-contrast';
const CHANGED = 'palette-changed';
let memory = 'false';

const subscribe = (listener: () => void) => {
  const onStorage = (event: StorageEvent) => { if (event.key === KEY) listener(); };
  window.addEventListener('storage', onStorage);
  window.addEventListener(CHANGED, listener);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CHANGED, listener);
  };
};
const snapshot = () => {
  try {
    return window.localStorage.getItem(KEY) ?? memory;
  } catch {
    return memory;
  }
};

function set(on: boolean) {
  memory = String(on);
  try {
    window.localStorage.setItem(KEY, memory);
  } catch {
    // Applies until the page is closed.
  }
  window.dispatchEvent(new Event(CHANGED));
}

export function useHighContrast(): [PaletteName, (on: boolean) => void] {
  const on = useSyncExternalStore(subscribe, snapshot, () => 'false') === 'true';
  return [on ? 'high_contrast' : 'default', set];
}
