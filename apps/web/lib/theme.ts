'use client';

import { useSyncExternalStore } from 'react';

// Light or dark (§18.2). By default the page follows the visitor's system. They can pin one in More or in the layers panel; it is
// kept in their browser and shown in the page's <meta name="color-scheme">, which the first script on every page sets before
// anything is drawn. The key doesn't use the product name (§18.1).
export type ThemeChoice = 'system' | 'light' | 'dark';
export type Scheme = 'light' | 'dark';

const KEY = 'color-scheme';
const CHANGED = 'theme-changed';
const DARK = '(prefers-color-scheme: dark)';
let memory: ThemeChoice = 'system';

function readChoice(): ThemeChoice {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch {
    return memory;
  }
}

/** Puts the choice in the page: the meta tag the CSS reads, and an attribute for the few things only script can restyle. */
function apply(choice: ThemeChoice) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.setAttribute('content', choice === 'system' ? 'light dark' : choice);
  const scheme = choice === 'system' ? (window.matchMedia(DARK).matches ? 'dark' : 'light') : choice;
  document.documentElement.dataset.scheme = scheme;
}

export function setTheme(choice: ThemeChoice) {
  memory = choice;
  try {
    if (choice === 'system') window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, choice);
  } catch {
    // Applies until the page is closed.
  }
  apply(choice);
  window.dispatchEvent(new Event(CHANGED));
}

const subscribe = (listener: () => void) => {
  const system = window.matchMedia(DARK);
  const onSystem = () => {
    if (readChoice() === 'system') apply('system');
    listener();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY) return;
    apply(readChoice());
    listener();
  };
  system.addEventListener('change', onSystem);
  window.addEventListener('storage', onStorage);
  window.addEventListener(CHANGED, listener);
  return () => {
    system.removeEventListener('change', onSystem);
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CHANGED, listener);
  };
};

/** What the visitor chose: system, light or dark. */
export const useThemeChoice = (): ThemeChoice => useSyncExternalStore(subscribe, readChoice, () => 'system');

/** What is actually showing: light or dark. Light until the browser has been asked. */
export const useScheme = (): Scheme =>
  useSyncExternalStore(
    subscribe,
    () => {
      const choice = readChoice();
      return choice === 'system' ? (window.matchMedia(DARK).matches ? 'dark' : 'light') : choice;
    },
    () => 'light',
  );

/** The script every page runs first, so there's no flash of the wrong colours. Kept as small as it can be. */
export const THEME_SCRIPT = `try{var c=localStorage.getItem('${KEY}');var m=document.querySelector('meta[name="color-scheme"]');if(c==='light'||c==='dark'){m.content=c}document.documentElement.dataset.scheme=(c==='light'||c==='dark')?c:(matchMedia('${DARK}').matches?'dark':'light')}catch(e){}`;
