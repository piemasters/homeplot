'use client';

import { Button } from '@/components/ui/button';
import { monitoring } from '@/lib/config';
import { useConsent, writeConsent } from '@/lib/consent';

/** Lets a visitor change their answer at any time. */
export function AnalyticsChoice() {
  const consent = useConsent();
  if (!monitoring.analytics) return <p>Analytics isn’t running on this copy of the site.</p>;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-white p-4">
      <p role="status">
        {consent === 'granted' && 'Analytics is on.'}
        {consent === 'denied' && 'Analytics is off.'}
        {consent === 'unasked' && 'Analytics is off until you choose.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant={consent === 'granted' ? 'default' : 'soft'} aria-pressed={consent === 'granted'} onClick={() => writeConsent('granted')}>
          Allow analytics
        </Button>
        <Button variant={consent === 'denied' ? 'default' : 'soft'} aria-pressed={consent === 'denied'} onClick={() => writeConsent('denied')}>
          Don’t allow
        </Button>
      </div>
    </div>
  );
}
