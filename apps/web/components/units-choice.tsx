'use client';

import type { Units } from '@app/shared';
import { useId } from 'react';
import { setUnits, useUnits } from '@/lib/units';

const OPTIONS: { value: Units; label: string; note: string }[] = [
  { value: 'metric', label: 'Metric', note: 'metres, kilometres' },
  { value: 'imperial', label: 'Imperial', note: 'miles, feet, square feet' },
];

/** Metric or imperial distances and sizes. Prices and scores are the same either way. */
export function UnitsChoiceControl() {
  const units = useUnits();
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1 text-base font-extrabold">Units</legend>
      <p className="mb-2 text-sm text-muted-foreground">How distances and sizes are shown. Figures are rounded to something you’d say aloud, such as “1 mile”.</p>
      <div className="flex gap-1 rounded-2xl bg-muted p-1">
        {OPTIONS.map((option) => (
          <label key={option.value} className={`relative flex min-h-11 flex-1 cursor-pointer flex-col items-center justify-center rounded-xl px-2 text-center text-sm font-bold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary ${units === option.value ? 'bg-primary text-primary-foreground' : ''}`}>
            <input type="radio" name={name} className="sr-only" checked={units === option.value} onChange={() => setUnits(option.value)} />
            {option.label}
            <span className="text-xs font-normal">{option.note}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
