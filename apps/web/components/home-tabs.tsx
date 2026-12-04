'use client';

import { useRef, type KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';

// The My Home sections (§6.7): Summary first, then a tab for each kind of content. A tab for something not built yet says so.
export const HOME_TABS = [
  { id: 'summary', label: 'Summary' },
  { id: 'prices', label: 'Prices' },
  { id: 'safety', label: 'Safety' },
  { id: 'schools', label: 'Schools' },
  { id: 'property', label: 'Property' },
  { id: 'trackers', label: 'Trackers', soon: true },
] as const;

export type HomeTab = (typeof HOME_TABS)[number]['id'];

export const tabId = (id: HomeTab) => `home-tab-${id}`;
export const PANEL_ID = 'home-panel';

/** The row of section tabs. It scrolls sideways on a narrow screen; the arrow keys move between tabs. */
export function HomeTabs({ tab, onTab }: { tab: HomeTab; onTab: (tab: HomeTab) => void }) {
  const list = useRef<HTMLDivElement>(null);
  const key = (event: KeyboardEvent) => {
    const at = HOME_TABS.findIndex((t) => t.id === tab);
    const next = event.key === 'ArrowRight' ? at + 1 : event.key === 'ArrowLeft' ? at - 1 : event.key === 'Home' ? 0 : event.key === 'End' ? HOME_TABS.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    const target = HOME_TABS[(next + HOME_TABS.length) % HOME_TABS.length]!;
    onTab(target.id);
    list.current?.querySelector<HTMLElement>(`#${tabId(target.id)}`)?.focus();
  };
  return (
    <div ref={list} role="tablist" aria-label="My Home sections" onKeyDown={key} className="-mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
      {HOME_TABS.map((t) => {
        const selected = t.id === tab;
        return (
          <button
            key={t.id}
            id={tabId(t.id)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={PANEL_ID}
            tabIndex={selected ? 0 : -1}
            onClick={() => onTab(t.id)}
            className={cn(
              'min-h-11 flex-none rounded-full border px-4 text-sm font-bold whitespace-nowrap',
              selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background text-foreground',
            )}
          >
            {t.label}
            {'soon' in t && <span className={cn('font-normal', selected ? '' : 'text-muted-foreground')}> · soon</span>}
          </button>
        );
      })}
    </div>
  );
}
