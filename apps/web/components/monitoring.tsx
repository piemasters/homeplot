'use client';

import { useEffect } from 'react';
import { applyConsent } from '@/lib/analytics';
import { useConsent } from '@/lib/consent';
import { startErrorReporting } from '@/lib/errors';

/** Starts error reporting, and starts or stops analytics when the visitor's answer changes. */
export function Monitoring() {
  const consent = useConsent();
  useEffect(() => {
    void startErrorReporting();
  }, []);
  useEffect(() => {
    if (consent) void applyConsent().catch((error: unknown) => console.warn('analytics unavailable', error));
  }, [consent]);
  return null;
}
