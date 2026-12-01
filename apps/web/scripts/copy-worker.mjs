// MapLibre 6 loads its worker from a URL, so the files are served from public/.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const css = createRequire(import.meta.url).resolve('maplibre-gl/dist/maplibre-gl.css');
const out = path.join(web, 'public/maplibre');
fs.mkdirSync(out, { recursive: true });
for (const file of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs']) {
  fs.copyFileSync(path.join(path.dirname(css), file), path.join(out, file));
}
