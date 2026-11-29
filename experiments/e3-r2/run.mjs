// E3: load the map file from R2 in a real browser, from an allowed and a not-allowed origin.
// Reuses E1's packages and page server. Needs R2_TEST_URL; the page is served on port 3000.
import { chromium } from '../e1-distance/node_modules/playwright/index.mjs';
import { serve } from '../e1-distance/serve.mjs';

const url = process.env.R2_TEST_URL;
const server = await serve(process.cwd(), 3000);
const browser = await chromium.launch();
for (const origin of ['http://localhost:3000', 'http://127.0.0.1:3000']) {
  const page = await browser.newPage();
  const responses = [];
  const failures = [];
  page.on('response', (r) => r.url() === url && responses.push(r.status()));
  page.on('requestfailed', (r) => r.url() === url && failures.push(r.failure()?.errorText));
  const started = Date.now();
  await page.goto(`${origin}/experiments/e1-distance/index.html`);
  await page.waitForFunction(() => window.map?.loaded());
  await page.evaluate((u) => {
    window.errors.length = 0;
    map.removeLayer('line'); map.removeLayer('fill'); map.removeSource('oa');
    map.addSource('oa', { type: 'vector', url: `pmtiles://${u}` });
    map.addLayer({ id: 'fill', type: 'fill', source: 'oa', 'source-layer': 'oa', paint: { 'fill-color': '#21918c' } });
  }, url);
  const t = Date.now();
  await page.waitForFunction(() => window.errors.length || (map.isSourceLoaded('oa') && map.queryRenderedFeatures({ layers: ['fill'] }).length), null, { timeout: 30000 });
  const loadMs = Date.now() - t;
  for (const zoom of [13, 9]) {
    await page.evaluate((z) => new Promise((ok) => { map.jumpTo({ zoom: z }); map.once('idle', ok); }), zoom);
  }
  const result = await page.evaluate(() => ({ rendered: map.queryRenderedFeatures({ layers: ['fill'] }).length, errors: window.errors }));
  console.log(JSON.stringify({ origin, ...result, errors: result.errors.slice(0, 2), requests: responses.length,
    statuses: [...new Set(responses)], failures: [...new Set(failures)], firstTilesMs: loadMs, totalMs: Date.now() - started }));
  await page.close();
}
await browser.close();
server.close();
