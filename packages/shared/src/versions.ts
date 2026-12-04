import { versions } from './generated/versions';

// The version log (versions.yaml). Kept out of the main export so the map page doesn't carry it.

export interface VersionEntry {
  version: string;
  date: string;
  pr: number;
  title: string;
  changes: readonly string[];
}

export const versionLog: readonly VersionEntry[] = versions.entries;

/** The current version: the newest entry. */
export const currentVersion: string = versionLog[0]!.version;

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
