'use client';

import type { FeatureId } from '@app/shared';
import type { ReactNode } from 'react';
import { useEntitlement } from '@/lib/entitlements';

/** Shows its content when the visitor can use the feature, otherwise the fallback. Never a security check. */
export function FeatureGate({ feature, fallback = null, children }: { feature: FeatureId; fallback?: ReactNode; children: ReactNode }) {
  return useEntitlement(feature).allowed ? children : fallback;
}
