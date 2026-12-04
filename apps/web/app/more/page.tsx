import type { Metadata } from 'next';
import { currentVersion } from '@app/shared/versions';
import Link from 'next/link';
import { AccountLink } from '@/components/account-link';
import { PageFrame } from '@/components/page-frame';

export const metadata: Metadata = { title: 'More' };

const row = 'flex min-h-14 items-center justify-between rounded-2xl border border-border bg-card px-4 font-bold';

export default function More() {
  return (
    <PageFrame current="more">
      <h1 className="text-2xl font-extrabold">More</h1>
      <ul className="mt-4 flex flex-col gap-2">
        <li className={row}>Your account <AccountLink /></li>
        <li><Link href="/settings" className={row}>Settings <span className="text-sm font-normal text-muted-foreground">Light or dark, contrast, units</span></Link></li>
        <li className={`${row} text-muted-foreground`}>How it works <span className="rounded-full bg-muted px-2 py-0.5 text-xs">Coming soon</span></li>
        <li className={`${row} text-muted-foreground`}>Pricing <span className="rounded-full bg-muted px-2 py-0.5 text-xs">Coming soon</span></li>
        <li><Link href="/versions" className={row}>Version log <span className="text-sm font-normal text-muted-foreground">v{currentVersion}, what changed</span></Link></li>
        <li><Link href="/privacy" className={row}>Privacy</Link></li>
      </ul>
    </PageFrame>
  );
}
