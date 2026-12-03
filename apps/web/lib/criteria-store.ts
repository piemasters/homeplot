'use client';

import { criteriaFromParams, criteriaToParams, type Criteria } from '@app/shared';
import { useSyncExternalStore } from 'react';
import { track } from '@/lib/analytics';

// What the visitor has asked for, kept in the address bar so a link carries it (§6.2). Once they've changed something it is also
// kept for as long as the tab is open (session storage), so leaving the page and coming back doesn't ask again. Nothing is sent
// anywhere, and nothing is stored until they choose. The key doesn't use the product name (§18.1).
const KEY = 'criteria.v1';
const PARAMS = ['p', 'w', 'c', 'fz', 'sw', 'pr', 'st', 'cv', 'pin'];

function stored(): string | null {
  try {
    return window.sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

/** The criteria from the address bar if it has any, otherwise from the browser's memory; null if the visitor hasn't chosen yet. */
export function readCriteria(): Criteria | null {
  const fromUrl = new URLSearchParams(window.location.search);
  if (PARAMS.some((name) => fromUrl.has(name))) return criteriaFromParams(fromUrl);
  const memory = stored();
  return memory === null ? null : criteriaFromParams(new URLSearchParams(memory));
}

function write(criteria: Criteria, remember: boolean) {
  const params = criteriaToParams(criteria);
  // A visitor who chose the default still has chosen: the address says so.
  if ([...params.keys()].length === 0) params.set('p', 'balanced');
  const url = new URL(window.location.href);
  for (const name of PARAMS) url.searchParams.delete(name);
  for (const [name, value] of params) url.searchParams.append(name, value);
  window.history.replaceState(window.history.state, '', url);
  if (!remember) return;
  try {
    window.sessionStorage.setItem(KEY, params.toString());
  } catch {
    // The criteria still apply until the page is closed.
  }
}

const activeFilters = (c: Criteria) => [
  ...(c.filters.maxFloodZone !== undefined ? ['flood'] : []),
  ...(c.filters.maxSurfaceWaterRisk !== undefined ? ['surface_water'] : []),
  ...(c.filters.maxPrice ? ['price'] : []),
  ...(c.filters.maxStationDistanceM !== undefined ? ['station'] : []),
  ...(c.filters.excludeConservationAreas ? ['conservation'] : []),
  ...(c.filters.pins.length ? ['near_places'] : []),
];

// One copy of the criteria for the whole page. React reads it with useSyncExternalStore, so a reload or a link that carries
// criteria shows them from the first draw on the browser, without a second render to fill them in.
let current: Criteria | null | undefined;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const snapshot = (): Criteria | null => (current === undefined ? (current = readCriteria()) : current);
const serverSnapshot = (): Criteria | null => null;
const onClient = () => true;
const notClient = () => false;
const never = () => () => {};

let before: Criteria | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function setCriteria(next: Criteria) {
  if (current === undefined) before = readCriteria();
  current = next;
  write(next, true);
  for (const listener of listeners) listener();
  // One event once the visitor stops changing things, saying which kinds of setting changed (never values like places or prices).
  clearTimeout(timer);
  timer = setTimeout(() => {
    const was = before;
    before = next;
    const changed = ['weights', 'filters', 'compare', 'profile'].filter((part) => {
      if (!was) return true;
      if (part === 'weights') return JSON.stringify(was.weights) !== JSON.stringify(next.weights);
      if (part === 'filters') return JSON.stringify(was.filters) !== JSON.stringify(next.filters);
      if (part === 'compare') return was.compare !== next.compare;
      return was.profile !== next.profile;
    });
    void track('criteria_changed', { changed, weights: next.weights, filters_active: activeFilters(next), compare_within: next.compare, pins_count: next.filters.pins.length });
  }, 1500);
}

/** Puts the current criteria back in the address bar, for when the page changes under it. */
export const syncUrl = () => {
  if (current) write(current, false);
};

/** The criteria, and a way to change them. `criteria` is null until the visitor has chosen a profile or opened a link that carries some. */
export function useCriteria() {
  const criteria = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const loaded = useSyncExternalStore(never, onClient, notClient);
  return { criteria, loaded, update: setCriteria };
}
