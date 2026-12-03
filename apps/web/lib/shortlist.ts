'use client';

import type { AreaLevel } from '@app/shared';
import { useMemo, useSyncExternalStore } from 'react';
import { track } from '@/lib/analytics';

// Areas the visitor has saved, with their own notes, kept only in their browser (§6.2). Notes are never sent anywhere.
export interface Saved {
  code: string;
  level: AreaLevel | null;
  name: string | null;
  note: string;
  /** Where the area is, to fly back to it. */
  lat: number | null;
  lng: number | null;
}

const KEY = 'shortlist.v1';
export const MAX_SAVED = 50;
export const MAX_NOTE = 500;

function parse(text: string): Saved[] {
  try {
    const list: unknown = JSON.parse(text);
    if (!Array.isArray(list)) return [];
    return list.filter((item): item is Saved => !!item && typeof item.code === 'string' && /^E0[0-2]\d{6}$/.test(item.code)).slice(0, MAX_SAVED).map((item) => ({
      code: item.code, level: item.level ?? null, name: typeof item.name === 'string' ? item.name : null,
      note: typeof item.note === 'string' ? item.note.slice(0, MAX_NOTE) : '', lat: typeof item.lat === 'number' ? item.lat : null, lng: typeof item.lng === 'number' ? item.lng : null,
    }));
  } catch {
    return [];
  }
}

const read = (): Saved[] => parse(raw());

const CHANGED = 'shortlist-changed';
const subscribe = (listener: () => void) => {
  const onStorage = (event: StorageEvent) => { if (event.key === KEY) listener(); };
  window.addEventListener('storage', onStorage);
  window.addEventListener(CHANGED, listener);
  return () => {
    window.removeEventListener('storage', onStorage);
    window.removeEventListener(CHANGED, listener);
  };
};
// What the browser holds, as text, so React can tell when it has changed.
let memory = '[]';
const raw = () => {
  try {
    return window.localStorage.getItem(KEY) ?? '[]';
  } catch {
    return memory;
  }
};

function store(next: Saved[]) {
  memory = JSON.stringify(next);
  try {
    window.localStorage.setItem(KEY, memory);
  } catch {
    // Kept until the page is closed.
  }
  window.dispatchEvent(new Event(CHANGED));
}

function toggle(item: Omit<Saved, 'note'>) {
  const current = read();
  const has = current.some((s) => s.code === item.code);
  if (!has && current.length >= MAX_SAVED) return false;
  const next = has ? current.filter((s) => s.code !== item.code) : [...current, { ...item, note: '' }];
  store(next);
  void track('shortlist_changed', { action: has ? 'removed' : 'added', oa_code: item.code, count: next.length });
  return true;
}

const setNote = (code: string, note: string) => store(read().map((s) => (s.code === code ? { ...s, note: note.slice(0, MAX_NOTE) } : s)));

export function useShortlist() {
  const text = useSyncExternalStore(subscribe, raw, () => '[]');
  const saved = useMemo(() => parse(text), [text]);
  return { saved, toggle, setNote, has: (code: string) => saved.some((s) => s.code === code) };
}
