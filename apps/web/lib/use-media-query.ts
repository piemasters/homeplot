'use client';

import { useSyncExternalStore } from 'react';

/** Whether a CSS media query matches. False while the page is first drawn, so mobile is the starting point. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', notify);
      return () => list.removeEventListener('change', notify);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}
