import { allows, entitlementsFor, limitOf, upgradePrompt, type FeatureId } from '@app/shared';

/**
 * Until sign-in exists, everyone is on the free plan, and development allows everything (§12.3, 1b).
 * The server stays authoritative: these client checks only shape what is shown (§9.4).
 */
const allowAll = process.env.NODE_ENV === 'development';

const current = () => entitlementsFor();

export function useEntitlement(feature: FeatureId) {
  const entitlements = current();
  return {
    allowed: allowAll || allows(entitlements, feature),
    limit: allowAll ? Number.POSITIVE_INFINITY : limitOf(entitlements, feature),
    prompt: upgradePrompt(feature),
  };
}

/** For API routes: nothing when allowed, otherwise a 403 carrying the upgrade prompt. */
export function requireFeature(feature: FeatureId): Response | null {
  if (allowAll || allows(current(), feature)) return null;
  return Response.json({ error: 'not_available_on_plan', upgrade: upgradePrompt(feature) }, { status: 403 });
}
