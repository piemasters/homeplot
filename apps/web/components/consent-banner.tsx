'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { monitoring } from '@/lib/config';
import { useConsent, writeConsent } from '@/lib/consent';

/** Asks before any analytics runs. Both answers are equally easy to give (§9.9). */
export function ConsentBanner() {
  const consent = useConsent();
  if (!monitoring.analytics || consent !== 'unasked') return null;
  return (
    <section aria-label="Analytics choice" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-accent px-4 py-3">
      <p className="min-w-52 flex-1 text-sm">
        May we count how the map is used, to help improve it? No names or search places are sent.{' '}
        <Link href="/privacy" className="font-bold underline">
          Privacy
        </Link>
      </p>
      <div className="flex gap-2">
        <Button onClick={() => writeConsent('granted')}>Accept analytics</Button>
        <Button onClick={() => writeConsent('denied')}>No thanks</Button>
      </div>
    </section>
  );
}
