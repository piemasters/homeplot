'use client';

import { useHighContrast } from '@/lib/palette';

/** A more distinct set of colours for the match bands (§18.2), kept in this browser. */
export function ContrastChoiceControl() {
  const [palette, setHighContrast] = useHighContrast();
  return (
    <fieldset>
      <legend className="mb-1 text-base font-extrabold">Colours</legend>
      <label className="flex min-h-11 items-center gap-3 rounded-2xl border border-border bg-card px-3 text-sm font-bold">
        <input type="checkbox" checked={palette === 'high_contrast'} onChange={(e) => setHighContrast(e.target.checked)} />
        High-contrast colours
      </label>
      <p className="mt-1 text-sm text-muted-foreground">A more distinct set of colours for how well each area matches. It also changes the map key.</p>
    </fieldset>
  );
}
