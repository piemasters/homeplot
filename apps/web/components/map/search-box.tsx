'use client';

import type { Place } from '@app/shared';
import { useId, useRef, useState, type FormEvent } from 'react';
import { SearchIcon } from '@/components/icons';
import { findPlaces } from '@/lib/search';

type State = { name: 'idle' } | { name: 'searching' } | { name: 'none'; text: string } | { name: 'error' } | { name: 'choose'; places: Place[] };

/** A postcode or place search. One answer goes straight to the map; several are listed to choose from. */
export function SearchBox({ onPick }: { onPick: (place: Place) => void }) {
  const [state, setState] = useState<State>({ name: 'idle' });
  const asked = useRef<AbortController | null>(null);
  const hint = useId();

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get('q') ?? '').trim();
    if (!text) return;
    asked.current?.abort();
    const controller = (asked.current = new AbortController());
    setState({ name: 'searching' });
    try {
      const places = await findPlaces(text, controller.signal);
      if (controller.signal.aborted) return;
      if (places.length === 0) setState({ name: 'none', text });
      else if (places.length === 1) {
        setState({ name: 'idle' });
        onPick(places[0]!);
      } else setState({ name: 'choose', places });
    } catch (error) {
      if (!controller.signal.aborted) setState({ name: 'error' });
      console.warn('search failed', error instanceof Error ? error.message : error);
    }
  }

  return (
    <div className="relative">
      <form role="search" onSubmit={search} className="flex items-center gap-2 rounded-full bg-white py-1 pr-1 pl-4 shadow-lg">
        <SearchIcon className="flex-none text-muted-foreground" />
        <label htmlFor="place-search" className="sr-only">Place or postcode</label>
        <input id="place-search" name="q" type="search" autoComplete="off" placeholder="Place or postcode" aria-describedby={hint}
          className="min-h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground" />
        <button type="submit" className="min-h-11 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground">Search</button>
      </form>
      <p id={hint} className="sr-only">Type a postcode, or the name of a town or area, then press Search.</p>
      <div aria-live="polite">
        {state.name === 'searching' && <p className="mt-2 rounded-2xl bg-white px-4 py-2 text-sm shadow-lg">Searching…</p>}
        {state.name === 'none' && <p className="mt-2 rounded-2xl bg-white px-4 py-2 text-sm shadow-lg">No match for “{state.text}”. Try a postcode, or a town name.</p>}
        {state.name === 'error' && <p className="mt-2 rounded-2xl bg-white px-4 py-2 text-sm text-danger shadow-lg">Search isn’t working just now. Check your connection and try again.</p>}
        {state.name === 'choose' && (
          <ul className="mt-2 overflow-hidden rounded-2xl bg-white shadow-lg" aria-label="Search results">
            {state.places.map((place) => (
              <li key={`${place.label}${place.lng}${place.lat}`} className="border-b border-border last:border-0">
                <button type="button" className="min-h-11 w-full px-4 py-2 text-left text-sm font-bold"
                  onClick={() => { setState({ name: 'idle' }); onPick(place); }}>
                  {place.label}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
