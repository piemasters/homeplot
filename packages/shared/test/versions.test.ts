import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { currentVersion, isNewer, versionLog } from '../src/versions';

describe('the version log', () => {
  it('is newest first, with every version later than the one before it', () => {
    for (let i = 1; i < versionLog.length; i++) expect(isNewer(versionLog[i - 1]!.version, versionLog[i]!.version), versionLog[i]!.version).toBe(true);
  });
  it('stays at major version 0 while in alpha, in the form 0.N.P', () => {
    for (const entry of versionLog) expect(entry.version).toMatch(/^0\.\d+\.\d+$/);
  });
  it('has a date, a pull request number, a title and at least one change for every entry, with no pull request twice', () => {
    const seen = new Set<number>();
    for (const entry of versionLog) {
      expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isInteger(entry.pr) && entry.pr > 0).toBe(true);
      expect(seen.has(entry.pr), `PR ${entry.pr} twice`).toBe(false);
      seen.add(entry.pr);
      expect(entry.title.length).toBeGreaterThan(0);
      expect(entry.changes.length).toBeGreaterThan(0);
    }
  });
  it('has dates that never go backwards, going down the list', () => {
    for (let i = 1; i < versionLog.length; i++) expect(versionLog[i - 1]!.date >= versionLog[i]!.date).toBe(true);
  });
  it('matches the version in the root package.json', () => {
    const root = JSON.parse(fs.readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version: string };
    expect(root.version).toBe(currentVersion);
  });
  it('compares versions as numbers, not text', () => {
    expect(isNewer('0.10.0', '0.9.0')).toBe(true);
    expect(isNewer('0.1.0', '0.1.0')).toBe(false);
  });
});
