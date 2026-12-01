// Rebuilds the made-up test map. Needs tippecanoe and pmtiles. Run from apps/web.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';

const dir = 'public/tiles/fixtures';
fs.mkdirSync(dir, { recursive: true });
const ring = [[-0.11, 51.36], [-0.08, 51.36], [-0.08, 51.38], [-0.11, 51.38], [-0.11, 51.36]];
const feature = {
  type: 'Feature',
  properties: { oa_code: 'TEST00001', greenspace: 72, greenspace_region: 40 },
  geometry: { type: 'Polygon', coordinates: [ring] },
};
fs.writeFileSync(`${dir}/fixture.geojsonl`, `${JSON.stringify(feature)}\n`);
execFileSync('tippecanoe', ['-q', '-f', '-o', `${dir}/fixture.mbtiles`, '-l', 'areas', '-Z10', '-z14', `${dir}/fixture.geojsonl`]);
execFileSync('pmtiles', ['convert', `${dir}/fixture.mbtiles`, `${dir}/areas-v0.pmtiles`, '--force'], { stdio: 'ignore' });
for (const file of ['fixture.geojsonl', 'fixture.mbtiles']) fs.rmSync(`${dir}/${file}`);
const manifest = {
  dataVersion: 0,
  areas: { file: 'areas-v0.pmtiles', layer: 'areas', minZoom: 10, maxZoom: 14, bounds: [-0.11, 51.36, -0.08, 51.38] },
  attribution: ['Made-up test data'],
};
fs.writeFileSync(`${dir}/tiles.json`, `${JSON.stringify(manifest, null, 2)}\n`);
