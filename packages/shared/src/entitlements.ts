import { features } from './generated/features';
import { plans } from './generated/plans';
import { planValues, type Features, type Plans, type Value } from './registry';

export type FeatureId = keyof typeof features;
export type PlanId = keyof typeof plans;

export const FEATURES: Features & Record<FeatureId, Features[string]> = features;
export const PLANS: Plans & Record<PlanId, Plans[string]> = plans;

export type Entitlements = Readonly<Record<FeatureId, Value>>;

export interface Subscription {
  planId: PlanId;
  status: 'active' | 'trialing' | 'past_due' | 'canceled';
  /** When a pass or a cancelled subscription ends. */
  endsAt?: Date | null;
}

export interface Override {
  featureId: FeatureId;
  value: Value;
  expiresAt?: Date | null;
}

/**
 * What a user can use, in the order of §9.4: their plan (free if there is no active subscription),
 * with everything it inherits, then their unexpired overrides.
 * Whether a missed payment keeps access for a while is to be settled with payments (phase 7).
 */
export function entitlementsFor(
  { subscription, overrides = [] }: { subscription?: Subscription | null; overrides?: readonly Override[] } = {},
  now: Date = new Date(),
): Entitlements {
  const active =
    subscription &&
    (subscription.status === 'active' || subscription.status === 'trialing') &&
    (!subscription.endsAt || subscription.endsAt > now);
  const values = planValues(PLANS, active ? subscription.planId : 'free');
  const result = Object.fromEntries(
    (Object.keys(FEATURES) as FeatureId[]).map((id) => [id, values[id] ?? (FEATURES[id].type === 'boolean' ? false : 0)]),
  ) as Record<FeatureId, Value>;
  for (const o of overrides) if (!o.expiresAt || o.expiresAt > now) result[o.featureId] = o.value;
  return result;
}

export const allows = (entitlements: Entitlements, id: FeatureId): boolean => Boolean(entitlements[id]);

/** For limit and quota features: how many. */
export const limitOf = (entitlements: Entitlements, id: FeatureId): number => Number(entitlements[id]) || 0;

/** What a refused request tells the app, so it can show the right prompt. */
export interface UpgradePrompt {
  featureId: FeatureId;
  name: string;
  copy: string;
}

export function upgradePrompt(id: FeatureId): UpgradePrompt {
  const feature = FEATURES[id];
  return { featureId: id, name: feature.name, copy: feature.upgrade_copy ?? feature.description };
}
