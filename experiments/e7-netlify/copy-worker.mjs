// MapLibre 6 loads its worker from a URL, so the files are served from public/.
import fs from 'node:fs';
fs.mkdirSync('public/maplibre', { recursive: true });
for (const f of ['maplibre-gl-worker.mjs', 'maplibre-gl-shared.mjs'])
  fs.copyFileSync(`node_modules/maplibre-gl/dist/${f}`, `public/maplibre/${f}`);
