import { parseSearchResponse, searchKind, tidyPostcode, type Place } from '@app/shared';

// Looking up a postcode or place name asks postcodes.io, a free service, where it is. What was typed goes to it and
// nowhere else; nothing is stored here (see the privacy page).
const API = process.env.NEXT_PUBLIC_SEARCH_API_URL || 'https://api.postcodes.io';

export async function findPlaces(text: string, signal?: AbortSignal): Promise<Place[]> {
  const typed = text.trim();
  if (!typed) return [];
  const kind = searchKind(typed);
  const path =
    kind === 'postcode' ? `/postcodes/${encodeURIComponent(tidyPostcode(typed))}`
    : kind === 'outcode' ? `/outcodes/${encodeURIComponent(typed.toUpperCase())}`
    : `/places?q=${encodeURIComponent(typed)}&limit=5`;
  const response = await fetch(`${API}${path}`, { signal });
  if (response.status === 404) return []; // not a postcode or place it knows
  if (!response.ok) throw new Error(`search returned ${response.status}`);
  return parseSearchResponse(kind, await response.json());
}
