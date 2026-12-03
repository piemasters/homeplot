'use client';

import { metrics, PROFILE_IDS, type ProfileId } from '@app/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/button';

const PRICES = [200_000, 300_000, 400_000, 500_000, 600_000, 750_000, 1_000_000, 1_500_000];
const money = (n: number) => (n >= 1_000_000 ? `£${+(n / 1_000_000).toFixed(2)}m` : `£${n / 1000}k`);

/** The first thing a new visitor sees: pick a starting point, optionally a budget, and the map is useful straight away (§6.2). */
export function ProfilePicker({ onChoose }: { onChoose: (profile: ProfileId, budget: number | null) => void }) {
  const [profile, setProfile] = useState<ProfileId>('balanced');
  const [budget, setBudget] = useState<number | null>(null);
  return (
    <section aria-labelledby="first-title" className="flex flex-col gap-3 p-4">
      <div>
        <h2 id="first-title" className="text-2xl font-extrabold">What matters most?</h2>
        <p className="text-sm text-muted-foreground">Pick a starting point. You can change anything afterwards.</p>
      </div>
      <fieldset className="grid grid-cols-2 gap-2">
        <legend className="sr-only">Starting point</legend>
        {PROFILE_IDS.map((id) => (
          <label key={id} className="relative flex min-h-11 cursor-pointer flex-col gap-0.5 rounded-2xl border border-border bg-white p-3 has-[:checked]:border-2 has-[:checked]:border-primary has-[:checked]:bg-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-primary">
            <input type="radio" name="profile" value={id} checked={profile === id} onChange={() => setProfile(id)} className="sr-only" />
            <span className="text-sm font-extrabold">{metrics.profiles[id].label}</span>
            <span className="text-xs text-muted-foreground">{metrics.profiles[id].description}</span>
          </label>
        ))}
      </fieldset>
      <label className="flex flex-col gap-1 text-sm font-bold">
        Budget (optional)
        <select value={budget ?? ''} onChange={(e) => setBudget(e.target.value ? Number(e.target.value) : null)} className="min-h-11 rounded-xl border border-border bg-white px-3">
          <option value="">Show me everywhere</option>
          {PRICES.map((p) => <option key={p} value={p}>Up to {money(p)}</option>)}
        </select>
        <span className="text-xs font-normal text-muted-foreground">The middle price of recent sales, for all types of home. You can narrow it to some types later.</span>
      </label>
      <Button onClick={() => onChoose(profile, budget)}>Show me the map</Button>
    </section>
  );
}
