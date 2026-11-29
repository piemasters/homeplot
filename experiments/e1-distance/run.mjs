// Runs both methods in headless Chromium and checks them against independent distances.
// Usage: node run.mjs  (after: python build_truth step in README)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { PMTiles } from 'pmtiles';
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { createExpression } from '@maplibre/maplibre-gl-style-spec';
import { serve } from './serve.mjs';
import { distanceExpr, centroidExpr } from './expressions.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const truth = JSON.parse(fs.readFileSync(path.join(root, 'data/raw/e1-oa/truth.json')));
const cases = [...new Set(truth.map((r) => r.pin))];
const pins = { croydon: [-0.0925, 51.3755], sutton: [-0.1913, 51.3595], purley: [-0.114, 51.3375] };
const radii = [1000, 3000, 5000];
const methods = { distance: distanceExpr, centroid: centroidExpr };

const server = await serve(root);
const url = `http://127.0.0.1:${server.address().port}/experiments/e1-distance/index.html`;
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1200, height: 1200 } });
const consoleErrors = [];
page.on('pageerror', (e) => consoleErrors.push(e.message));
await page.goto(url);
await page.waitForFunction(() => window.map?.loaded(), null, { timeout: 60000 });

const idle = () => page.evaluate(() => new Promise((r) => { map.once('idle', r); map.triggerRepaint(); }));
console.log('\n== Browser: areas drawn vs independent shape distance (zoom 11.5)');
for (const [name, pin] of Object.entries(pins)) {
  for (const radius of radii) {
    for (const [method, build] of Object.entries(methods)) {
      await page.evaluate(([f, c]) => { map.jumpTo({ center: c }); map.setFilter('fill', f); }, [build(pin, radius), pin]);
      await idle();
      const got = new Set(await page.evaluate(() => map.queryRenderedFeatures({ layers: ['fill'] }).map((f) => f.properties.OA21CD)));
      const key = method === 'distance' ? 'shape_m' : 'centre_m';
      const rows = truth.filter((r) => r.pin === name);
      const want = rows.filter((r) => r[key] <= radius);
      const missed = want.filter((r) => !got.has(r.oa));
      const extra = rows.filter((r) => r[key] > radius && got.has(r.oa));
      const worst = Math.max(0, ...[...missed, ...extra].map((r) => Math.abs(r[key] - radius)));
      console.log(`${name.padEnd(8)}${String(radius).padStart(5)} m  ${method.padEnd(8)} expected ${String(want.length).padStart(5)}  drawn ${String(got.size).padStart(5)}  missed ${missed.length}  extra ${extra.length}  worst boundary error ${worst.toFixed(0)} m`);
    }
  }
}

console.log('\n== Per tile piece: areas that would be only partly coloured');
const buf = fs.readFileSync(path.join(root, 'data/raw/e1-oa/oa.pmtiles'));
const archive = new PMTiles({ getKey: () => 'k', getBytes: async (o, l) => ({ data: buf.buffer.slice(buf.byteOffset + o, buf.byteOffset + o + l) }) });
const tile = (lng, lat, z) => [Math.floor(((lng + 180) / 360) * 2 ** z), Math.floor(((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z)];
for (const z of [11, 12, 14]) {
  for (const [method, build] of Object.entries(methods)) {
    let split = 0, inMore = 0;
    for (const pin of Object.values(pins)) for (const radius of radii) {
      const compiled = createExpression(build(pin, radius), { type: 'boolean' });
      if (compiled.result !== 'success') throw new Error(JSON.stringify(compiled.value));
      const seen = new Map();
      const [x0, y0] = tile(pin[0] - 0.1, pin[1] + 0.06, z), [x1, y1] = tile(pin[0] + 0.1, pin[1] - 0.06, z);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const t = await archive.getZxy(z, x, y);
        if (!t) continue;
        const layer = new VectorTile(new PbfReader(new Uint8Array(t.data))).layers.oa;
        for (let i = 0; i < layer.length; i++) {
          const f = layer.feature(i);
          // Skip pieces that sit wholly in the tile's buffer, as they are never drawn.
          const [minX, minY, maxX, maxY] = f.bbox();
          if (maxX <= 0 || maxY <= 0 || minX >= f.extent || minY >= f.extent) continue;
          const canonical = { z, x, y };
          const pass = compiled.value.evaluate({ zoom: z }, { type: 'Polygon', properties: f.properties, geometry: f.loadGeometry() }, {}, canonical);
          const s = seen.get(f.properties.OA21CD) ?? new Set();
          seen.set(f.properties.OA21CD, s.add(pass));
        }
      }
      inMore += seen.size;
      split += [...seen.values()].filter((s) => s.size > 1).length;
    }
    console.log(`z${z}  ${method.padEnd(8)} partly coloured: ${split} (of ${inMore} area checks, 3 pins x 3 radii)`);
  }
}

console.log('\n== Paint expression (fill-color) using each method');
for (const [method, build] of Object.entries(methods)) {
  await page.evaluate(([f]) => { map.jumpTo({ center: [-0.0925, 51.3755] }); map.setFilter('fill', null); map.setPaintProperty('fill', 'fill-color', ['case', f, '#ff0000', '#0000ff']); }, [build(pins.croydon, 3000)]);
  await idle();
  const colours = await page.evaluate(() => {
    const c = document.createElement('canvas'), src = map.getCanvas();
    c.width = src.width; c.height = src.height;
    const g = c.getContext('2d'); g.drawImage(src, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data;
    let red = 0, blue = 0;
    for (let i = 0; i < d.length; i += 4) { if (d[i] > 240 && d[i + 2] < 15) red++; if (d[i + 2] > 240 && d[i] < 15) blue++; }
    return { red, blue };
  });
  console.log(`${method.padEnd(8)} pixels red=${colours.red} blue=${colours.blue}`);
  await page.evaluate(() => map.setPaintProperty('fill', 'fill-color', '#21918c'));
}

console.log('\n== Re-evaluation time after moving the pin (headless desktop, 4x CPU slowdown; not a phone)');
const cdp = await page.context().newCDPSession(page);
await page.setViewportSize({ width: 390, height: 844 });
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
for (const zoom of [11.5, 13]) for (const [method, build] of Object.entries(methods)) {
  await page.evaluate((z) => map.jumpTo({ center: [-0.0925, 51.3755], zoom: z }), zoom);
  await idle();
  const times = [];
  for (let i = 0; i < 12; i++) {
    const f = build([-0.0925 + (i % 4) * 0.01, 51.3755 + (i % 3) * 0.005], 3000);
    times.push(await page.evaluate((f) => new Promise((r) => { const t = performance.now(); map.once('idle', () => r(performance.now() - t)); map.setFilter('fill', f); }), f));
  }
  times.sort((a, b) => a - b);
  console.log(`zoom ${zoom}  ${method.padEnd(8)} median ${times[6].toFixed(0)} ms  worst ${times.at(-1).toFixed(0)} ms`);
}
console.log('\nmap errors:', await page.evaluate(() => errors), 'page errors:', consoleErrors, 'cases:', cases.length);
await browser.close();
server.close();
