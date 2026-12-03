'use client';

import { useId } from 'react';
import { setTheme, useScheme, useThemeChoice, type ThemeChoice } from '@/lib/theme';

const OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

/** Light or dark colours: follows the device unless the visitor picks one. */
export function ThemeChoiceControl() {
  const choice = useThemeChoice();
  const scheme = useScheme();
  const name = useId();
  return (
    <fieldset>
      <legend className="mb-1 text-base font-extrabold">Appearance</legend>
      <p className="mb-2 text-sm text-muted-foreground">Light or dark colours. “System” follows your device.</p>
      <div className="flex gap-1 rounded-2xl bg-muted p-1">
        {OPTIONS.map((option) => (
          <label key={option.value} className={`relative flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl px-2 text-center text-sm font-bold has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary ${choice === option.value ? 'bg-primary text-primary-foreground' : ''}`}>
            <input type="radio" name={name} className="sr-only" checked={choice === option.value} onChange={() => setTheme(option.value)} />
            {option.label}
          </label>
        ))}
      </div>
      {choice === 'system' && <p className="mt-1 text-xs text-muted-foreground">Your device is set to {scheme} colours, so that’s what you’re seeing.</p>}
    </fieldset>
  );
}
