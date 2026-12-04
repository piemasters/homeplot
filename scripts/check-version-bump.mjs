// On a pull request: the version log must have a new, higher version at the top than main has (see "Versioning" in CLAUDE.md).
// Usage: node scripts/check-version-bump.mjs [base-ref]   (default origin/main)
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const base = process.argv[2] ?? 'origin/main';
const file = 'packages/shared/versions.yaml';
const top = (text) => text.match(/^\s*-\s*version:\s*(\d+)\.(\d+)\.(\d+)\s*$/m)?.slice(1).map(Number);

const mine = top(fs.readFileSync(file, 'utf8'));
let theirs;
try {
  theirs = top(execFileSync('git', ['show', `${base}:${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
} catch {
  console.log(`${base} has no version log yet, nothing to compare with.`);
  process.exit(0);
}
if (!mine || !theirs) {
  console.error('Could not read the top version from versions.yaml.');
  process.exit(1);
}
const newer = mine[0] !== theirs[0] ? mine[0] > theirs[0] : mine[1] !== theirs[1] ? mine[1] > theirs[1] : mine[2] > theirs[2];
if (!newer) {
  console.error(`The version log's top entry is ${mine.join('.')}, but ${base} is already at ${theirs.join('.')}. Add an entry with the next version to packages/shared/versions.yaml and set "version" in the root package.json to match.`);
  process.exit(1);
}
console.log(`Version ${theirs.join('.')} -> ${mine.join('.')}`);
