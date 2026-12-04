import { brand } from '@app/shared';
import { currentVersion, versionLog } from '@app/shared/versions';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageFrame } from '@/components/page-frame';

export const metadata: Metadata = { title: `Version log · ${brand.name}` };

const date = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** What changed in each version, newest first (`packages/shared/versions.yaml`). Every change merged to main adds an entry. */
export default function Versions() {
  return (
    <PageFrame current="more">
      <Link href="/more" className="inline-flex min-h-11 items-center font-bold text-primary underline">Back to More</Link>
      <h1 className="mt-2 text-2xl font-extrabold">Version log</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {brand.name} is in alpha, so versions start with 0. You’re on <span className="font-bold text-foreground">v{currentVersion}</span>.
      </p>
      <ol className="mt-4 flex flex-col gap-3">
        {versionLog.map((entry) => (
          <li key={entry.version}>
            <section aria-labelledby={`v${entry.version}`} className="rounded-lg border border-border p-4">
              <h2 id={`v${entry.version}`} className="text-base font-extrabold">
                v{entry.version} <span className="font-normal text-muted-foreground">· {date(entry.date)}</span>
              </h2>
              <p className="mt-0.5 text-sm font-bold">{entry.title}</p>
              <ul className="mt-2 list-disc pl-5 text-sm">
                {entry.changes.map((change) => <li key={change} className="mt-1">{change}</li>)}
              </ul>
            </section>
          </li>
        ))}
      </ol>
    </PageFrame>
  );
}
