// Turns versions.yaml into the two release notes: the full internal notes (docs/release-notes.md) and the public log shown in the
// app. Used by scripts/generate.mjs. The public log carries only what a person can notice in the app (new, improved, fixed), never
// decisions, documents, data-pipeline or other behind-the-scenes work.

export const KINDS = ['new', 'improved', 'fixed'] as const;
export type Kind = (typeof KINDS)[number];

export interface RawEntry {
  version: string;
  date: string;
  pr: number;
  title: string;
  /** Everything that changed, for the internal notes. */
  changes: string[];
  /** What a person can notice in the app. Each item is `{ new | improved | fixed: "text" }`. Leave out for changes nobody can see. */
  public?: Record<string, string>[];
}

export interface PublicEntry {
  version: string;
  date: string;
  changes: { kind: Kind; text: string }[];
}

export interface PublicLog {
  /** The newest version overall, which may have no public entry (a docs-only release). */
  current: string;
  entries: PublicEntry[];
}

/** The public log, newest first, keeping only the entries that have something to show. Throws on a bullet that isn't new, improved or fixed. */
export function publicLog(entries: RawEntry[]): PublicLog {
  const shown: PublicEntry[] = [];
  for (const entry of entries) {
    const changes = (entry.public ?? []).map((item) => {
      const keys = Object.keys(item);
      const kind = keys[0] as Kind;
      if (keys.length !== 1 || !KINDS.includes(kind) || typeof item[kind] !== 'string' || !item[kind].trim()) {
        throw new Error(`${entry.version}: each public item is one of ${KINDS.join(', ')} with its text`);
      }
      return { kind, text: item[kind] };
    });
    // New first, then improved, then fixed; items of the same kind keep the order they are written in.
    changes.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
    if (changes.length) shown.push({ version: entry.version, date: entry.date, changes });
  }
  return { current: entries[0]!.version, entries: shown };
}

/** The full internal release notes as Markdown: every version, with its title and everything that changed, and what the public log shows. */
export function internalNotes(entries: RawEntry[]): string {
  const lines = [
    '# Release notes (internal)',
    '',
    'Generated from `packages/shared/versions.yaml` by `pnpm generate`. Do not edit. Newest first, every merged pull request.',
    'The public log in the app (`/versions`) shows only what a person can notice, marked here as **In the public log**. This repository is public',
    '(§11.9), so nothing sensitive goes in these notes: no secrets, tester names, emails, feedback or investor details.',
    '',
  ];
  for (const entry of entries) {
    lines.push(`## v${entry.version} · ${entry.date} · #${entry.pr}`, '', `**${entry.title}**`, '');
    for (const change of entry.changes) lines.push(`- ${change}`);
    const shown = publicLog([entry]).entries[0];
    if (shown) {
      lines.push('', '**In the public log:**', '');
      for (const item of shown.changes) lines.push(`- ${item.kind}: ${item.text}`);
    } else {
      lines.push('', '_Not in the public log (nothing a person can see in the app)._');
    }
    lines.push('');
  }
  return `${lines.join('\n').trimEnd()}\n`;
}
