import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { internalNotes, publicLog, type RawEntry } from '../src/release-notes';
import { currentVersion, isNewer, versionLog } from '../src/versions';

const raw = (parse(fs.readFileSync(new URL('../versions.yaml', import.meta.url), 'utf8')) as { entries: RawEntry[] }).entries;

describe('the version log source', () => {
  it('is newest first, with every version later than the one before it', () => {
    for (let i = 1; i < raw.length; i++) expect(isNewer(raw[i - 1]!.version, raw[i]!.version), raw[i]!.version).toBe(true);
  });
  it('stays at major version 0 while in alpha, in the form 0.N.P', () => {
    for (const entry of raw) expect(entry.version).toMatch(/^0\.\d+\.\d+$/);
  });
  it('has a date, a pull request number, a title and at least one change for every entry, with no pull request twice', () => {
    const seen = new Set<number>();
    for (const entry of raw) {
      expect(entry.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isInteger(entry.pr) && entry.pr > 0).toBe(true);
      expect(seen.has(entry.pr), `PR ${entry.pr} twice`).toBe(false);
      seen.add(entry.pr);
      expect(entry.title.length).toBeGreaterThan(0);
      expect(entry.changes.length).toBeGreaterThan(0);
    }
  });
  it('has dates that never go backwards, going down the list', () => {
    for (let i = 1; i < raw.length; i++) expect(raw[i - 1]!.date >= raw[i]!.date).toBe(true);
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

describe('the public log', () => {
  const entry = (over: Partial<RawEntry> = {}): RawEntry => ({ version: '0.2.0', date: '2026-01-02', pr: 2, title: 'T', changes: ['Internal'], ...over });

  it('lists only the entries that have something a person can notice', () => {
    const log = publicLog([entry({ version: '0.2.1' }), entry({ public: [{ fixed: 'A fix' }] }), entry({ version: '0.1.0', public: [{ new: 'A thing' }] })]);
    expect(log.entries.map((e) => e.version)).toEqual(['0.2.0', '0.1.0']);
    expect(log.current).toBe('0.2.1'); // newest overall, even though it has nothing to show
    expect(log.entries[0]!.changes).toEqual([{ kind: 'fixed', text: 'A fix' }]);
  });
  it('orders the items in a version as new, then improved, then fixed, keeping the written order within each', () => {
    const log = publicLog([entry({ public: [{ fixed: 'f1' }, { improved: 'i1' }, { new: 'n1' }, { fixed: 'f2' }, { new: 'n2' }, { improved: 'i2' }] })]);
    expect(log.entries[0]!.changes.map((c) => c.text)).toEqual(['n1', 'n2', 'i1', 'i2', 'f1', 'f2']);
  });
  it('shows every version of the real log in that order', () => {
    for (const e of versionLog) {
      const order = e.changes.map((c) => ['new', 'improved', 'fixed'].indexOf(c.kind));
      expect(order, e.version).toEqual([...order].sort((a, b) => a - b));
    }
  });
  it('never carries the internal bullets, the title or the pull request number', () => {
    const text = JSON.stringify(publicLog([entry({ title: 'Secret title', changes: ['Internal only'], public: [{ new: 'Shown' }] })]));
    expect(text).not.toContain('Internal only');
    expect(text).not.toContain('Secret title');
    expect(text).not.toContain('"pr"');
  });
  it('rejects an item that is not new, improved or fixed', () => {
    expect(() => publicLog([entry({ public: [{ decision: 'x' }] })])).toThrow(/new, improved, fixed/);
    expect(() => publicLog([entry({ public: [{ new: ' ' }] })])).toThrow();
    expect(() => publicLog([entry({ public: [{ new: 'a', fixed: 'b' }] })])).toThrow();
  });
  it('is what the app shows: no entry is docs-only, and every bullet is plain text', () => {
    expect(versionLog.length).toBeGreaterThan(0);
    for (const e of versionLog) for (const c of e.changes) expect(c.text).not.toMatch(/\b(decision|D\d+|migration|pipeline|CI|PR #?\d+)\b/);
  });
  it('is made from the same entries as the internal notes, which hold every version', () => {
    const notes = internalNotes(raw);
    for (const e of raw) expect(notes).toContain(`## v${e.version} · ${e.date} · #${e.pr}`);
    for (const e of versionLog) expect(raw.some((r) => r.version === e.version)).toBe(true);
  });
});
