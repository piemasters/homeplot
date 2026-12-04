'use client';

import { HOUSE_TYPES, metrics, normaliseTypes, type HouseType } from '@app/shared';
import { AllTypesIcon, DetachedIcon, FlatsIcon, SemiDetachedIcon, TerracedIcon } from '@/components/icons';

const TYPE_LABEL = metrics.prices.property_types;
const ICON: Record<HouseType, typeof DetachedIcon> = { D: DetachedIcon, S: SemiDetachedIcon, T: TerracedIcon, F: FlatsIcon };
export const chip = (on: boolean) => `inline-flex min-h-11 items-center gap-1 rounded-full border px-2.5 text-xs font-bold ${on ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card'}`;

/**
 * Switches for the types of home in the price shading and the price range. While "All" is on, choosing a type picks just that
 * one; after that, each press adds or takes off a type. At least one stays on, and "All" switches on all four again.
 */
export function HouseTypes({ chosen, onChange, hint }: { chosen: readonly HouseType[]; onChange: (types: HouseType[]) => void; hint?: string }) {
  const all = chosen.length === HOUSE_TYPES.length;
  return (
    <div role="group" aria-label="Types of home" className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-1.5">
        <button type="button" aria-pressed={all} onClick={() => onChange([...HOUSE_TYPES])} className={chip(all)}><AllTypesIcon width={14} height={14} />All</button>
        {HOUSE_TYPES.map((type) => {
          const on = chosen.includes(type);
          const lastOne = on && chosen.length === 1;
          const TypeIcon = ICON[type];
          return (
            <button key={type} type="button" aria-pressed={on} aria-disabled={lastOne || undefined} className={chip(on)}
              onClick={() => {
                if (all) return onChange([type]); // from "All": just this one
                if (!lastOne) onChange(normaliseTypes(on ? chosen.filter((t) => t !== type) : [...chosen, type]));
              }}>
              <TypeIcon width={14} height={14} />
              {type === 'F' ? 'Flats' : TYPE_LABEL[type]}
            </button>
          );
        })}
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
