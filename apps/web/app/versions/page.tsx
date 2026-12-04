import { brand } from '@app/shared';
import { KIND_LABELS, currentVersion, versionLog } from '@app/shared/versions';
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
        Releases with nothing you’d notice in the app aren’t listed.
      </p>
      <ol className="mt-4 flex flex-col gap-3">
        {versionLog.map((entry) => (
          <li key={entry.version}>
            <section aria-labelledby={`v${entry.version}`} className="rounded-lg border border-border p-4">
              <h2 id={`v${entry.version}`} className="text-base font-extrabold">
                v{entry.version} <span className="font-normal text-muted-foreground">· {date(entry.date)}</span>
              </h2>
              <ul className="mt-2 flex flex-col gap-1.5 text-sm">
                {entry.changes.map((change) => (
                  <li key={change.text} className="flex items-baseline gap-2">
                    <span className="w-20 flex-none text-xs font-bold text-primary">{KIND_LABELS[change.kind]}</span>
                    <span>{change.text}</span>
                  </li>
                ))}
              </ul>
            </section>
          </li>
        ))}
      </ol>
    </PageFrame>
  );
}
