// E2 on this computer: the same page in headless Chromium, with the CPU slowed 1x, 4x and 6x.
import { chromium, devices } from '../e1-distance/node_modules/playwright/index.mjs';
import { serve } from './serve.mjs';

const server = await serve();
const browser = await chromium.launch({ args: ['--use-angle=metal', '--ignore-gpu-blocklist'] });
for (const rate of [1, 4]) {
  const context = await browser.newContext({ ...devices['Pixel 7'] });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForSelector('#run:not([disabled])', { timeout: 60000 });
  const gpu = await page.evaluate(() => { const g = document.createElement('canvas').getContext('webgl2'); const x = g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'unknown'; });
  await (await context.newCDPSession(page)).send('Emulation.setCPUThrottlingRate', { rate });
  if (rate === 1) for (const i of [1, 2, 7]) console.log('both methods, criteria', i, await page.evaluate((i) => window.compare(i), i));
  await page.evaluate(() => window.run());
  const result = await page.evaluate(() => window.result);
  console.log(`CPU ${rate}x`, gpu, result.errors);
  for (const [name, v] of Object.entries(result.views)) console.log(' ', name.padEnd(13), JSON.stringify(v));
  await context.close();
}
await browser.close();
server.close();
