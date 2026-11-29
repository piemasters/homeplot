// E5: screenshots of the outlines at street zooms. Reuses E1's packages and page server.
import { chromium } from '../e1-distance/node_modules/playwright/index.mjs';
import { serve } from '../e1-distance/serve.mjs';

const server = await serve(process.cwd());
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
const views = { 'suburb-z16': '16/51.3600/-0.1900', 'suburb-z17': '17/51.3600/-0.1900', 'centre-z17': '17/51.3746/-0.0985', 'suburb-z19': '19/51.3600/-0.1900' };
for (const [name, hash] of Object.entries(views)) {
  await page.goto(`http://127.0.0.1:${server.address().port}/experiments/e5-inspire/index.html#${hash}`);
  await page.waitForFunction(() => window.map?.loaded() && map.areTilesLoaded());
  await page.waitForTimeout(500);
  await page.screenshot({ path: `data/raw/e5-inspire/${name}.png` });
  console.log(name, await page.evaluate(() => map.queryRenderedFeatures({ layers: ['fill'] }).length), 'features');
}
await browser.close();
server.close();
