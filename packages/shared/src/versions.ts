import { versions } from './generated/versions';

// The public version log (versions.yaml, public items only). Kept out of the main export so the map page doesn't carry it.
// The full internal notes are docs/release-notes.md.

export interface VersionEntry {
  version: string;
  date: string;
  changes: readonly { kind: 'new' | 'improved' | 'fixed'; text: string }[];
}

/** Versions with something a person can notice in the app, newest first. A release with only documents or behind-the-scenes work isn't listed. */
export const versionLog: readonly VersionEntry[] = versions.entries;

/** The current version, the newest release overall (which may not be in the public log). */
export const currentVersion: string = versions.current;

const parts = (version: string): [number, number, number] => {
  const [major = 0, minor = 0, patch = 0] = version.split('.').map(Number);
  return [major, minor, patch];
};

/** True if `a` is a later version than `b`. */
export function isNewer(a: string, b: string): boolean {
  const x = parts(a);
  const y = parts(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i]! > y[i]!;
  return false;
}

export const KIND_LABELS = { new: 'New', improved: 'Improved', fixed: 'Fixed' } as const;
