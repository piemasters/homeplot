// E7 (and E3 when deployed): node check.mjs <site URL>
import { chromium } from '../e1-distance/node_modules/playwright/index.mjs';

const base = process.argv[2].replace(/\/$/, '');
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
const HEADERS = ['cache-control', 'cdn-cache-control', 'netlify-cdn-cache-control', 'cache-status', 'age', 'x-nextjs-cache', 'x-e7-proxy'];

async function get(path, headers = {}) {
  const started = performance.now();
  const r = await fetch(base + path, { headers });
  const body = await r.text();
  const at = path.startsWith('/api') ? (r.ok ? JSON.parse(body).at : undefined) : Number(/id="at">(\d+)</.exec(body)?.[1]);
  return { status: r.status, at, body, ms: Math.round(performance.now() - started),
    headers: Object.fromEntries(HEADERS.map((h) => [h, r.headers.get(h)]).filter(([, v]) => v)) };
}
const show = (label, r) => console.log(label.padEnd(26), r.status, 'at', r.at, `${r.ms}ms`, JSON.stringify(r.headers));
const results = {};

for (const path of ['/api/now', '/api/cached', '/api/cdn', '/cached']) {
  await get(path);
  await sleep(1500);
  const a = await get(path);
  await sleep(2000);
  const b = await get(path);
  show(`${path} first`, a);
  show(`${path} +2s`, b);
  await sleep(35000);
  const c = await get(path); // may be served stale while it rebuilds
  await sleep(4000);
  const d = await get(path);
  show(`${path} +37s`, c);
  show(`${path} +41s`, d);
  results[path] = path === '/api/now' ? a.at !== b.at : a.at === b.at && d.at > a.at;
}
const nowRoute = await get('/api/now');
console.log('server route body', nowRoute.body);
results['proxy adds header'] = nowRoute.headers['x-e7-proxy'] === 'ran';
results['proxy can block'] = (await get('/api/cached', { 'x-e7-block': '1' })).status === 429;

const browser = await chromium.launch();
const page = await browser.newPage();
const statuses = [];
page.on('response', (r) => r.url().endsWith('.pmtiles') && statuses.push(r.status()));
await page.goto(`${base}/map`);
await page.waitForFunction(() => !document.getElementById('status')?.textContent?.startsWith('loading'), null, { timeout: 45000 }).catch(() => {});
const status = await page.textContent('#status');
console.log('map page:', status, 'tile responses', statuses.length, [...new Set(statuses)]);
results['map draws from R2 (206)'] = /^drawn: [1-9]/.test(status) && statuses.every((s) => s === 206);
await browser.close();
console.log(results);
process.exit(Object.values(results).every(Boolean) ? 0 : 1);
