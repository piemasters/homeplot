// Turns the YAML files into typed TypeScript. `--check` fails if the output is out of date.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const root = fileURLToPath(new URL('..', import.meta.url));
const files = { brand: 'brand.yaml', metrics: 'metrics.yaml' };
let stale = false;
for (const [name, source] of Object.entries(files)) {
  const data = parse(fs.readFileSync(`${root}${source}`, 'utf8'));
  const text = `// Generated from ${source} by scripts/generate.mjs. Do not edit.\nexport const ${name} = ${JSON.stringify(data, null, 2)} as const;\n`;
  const target = `${root}src/generated/${name}.ts`;
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(target) || fs.readFileSync(target, 'utf8') !== text) {
      console.error(`src/generated/${name}.ts is out of date: run pnpm generate`);
      stale = true;
    }
  } else {
    fs.writeFileSync(target, text);
  }
}
process.exit(stale ? 1 : 0);
