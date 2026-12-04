import type { Metadata } from 'next';
import Link from 'next/link';
import { PageFrame } from '@/components/page-frame';
import { ContrastChoiceControl } from '@/components/contrast-choice';
import { ThemeChoiceControl } from '@/components/theme-choice';
import { UnitsChoiceControl } from '@/components/units-choice';

export const metadata: Metadata = { title: 'Settings' };

export default function Settings() {
  return (
    <PageFrame current="more">
      <Link href="/more" className="inline-flex min-h-11 items-center font-bold text-primary underline">Back to More</Link>
      <h1 className="mt-2 text-2xl font-extrabold">Settings</h1>
      <p className="mt-1 text-sm text-muted-foreground">Kept in this browser. Nothing here is sent anywhere.</p>
      <div className="mt-4 flex flex-col gap-6">
        <ThemeChoiceControl />
        <ContrastChoiceControl />
        <UnitsChoiceControl />
      </div>
    </PageFrame>
  );
}
