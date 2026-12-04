// Turns the YAML files into typed TypeScript and docs/features.md, after checking the registry rules.
// `--check` fails if the output is out of date.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { featuresDocument, validate } from '../src/registry.ts';
import { internalNotes, publicLog } from '../src/release-notes.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = (file) => parse(fs.readFileSync(`${root}${file}`, 'utf8'));
const names = ['brand', 'metrics', 'features', 'plans', 'versions'];
const data = Object.fromEntries(names.map((name) => [name, read(`${name}.yaml`)]));

// The version log has two outputs: the public log (only what shows in the app) as TypeScript, and the full internal notes as Markdown.
const notes = data.versions.entries;
data.versions = publicLog(notes);

const problems = validate(data.features, data.plans);
if (problems.length) {
  console.error(`The feature registry breaks the rules (§9.3):\n  ${problems.join('\n  ')}`);
  process.exit(1);
}

const outputs = names.map((name) => [
  `${root}src/generated/${name}.ts`,
  `// Generated from ${name}.yaml by scripts/generate.mjs. Do not edit.\nexport const ${name} = ${JSON.stringify(data[name], null, 2)} as const;\n`,
]);
outputs.push([`${root}../../docs/features.md`, featuresDocument(data.features, data.plans)]);
outputs.push([`${root}../../docs/release-notes.md`, internalNotes(notes)]);

let stale = false;
for (const [target, text] of outputs) {
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== text) {
      console.error(`${target.replace(root, '')} is out of date: run pnpm generate`);
      stale = true;
    }
  } else {
    fs.writeFileSync(target, text);
  }
}
process.exit(stale ? 1 : 0);
