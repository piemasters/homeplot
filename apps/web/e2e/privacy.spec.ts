import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { catchOutside, type Sent } from './outside';

const SECRET = '?p=balanced&near=51.3755,-0.0925';
const HOME = '/?p=balanced'; // a link that already carries criteria, so the first-visit question isn't asked
const analytics = (sent: Sent[]) => sent.filter((s) => s.host === 'analytics');
const ready = (page: Page) => expect(page.locator('[data-status="ready"]')).toBeVisible({ timeout: 30_000 });
const tapArea = async (page: Page) => {
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByRole('region', { name: 'Selected area' })).toBeVisible();
};
const banner = (page: Page) => page.getByRole('region', { name: 'Analytics choice' });

test('sends no analytics, and stores nothing, before consent', async ({ page, context }) => {
  const sent = await catchOutside(page);
  await page.goto(HOME);
  await ready(page);
  await expect(banner(page)).toBeVisible();
  await tapArea(page);
  await page.waitForTimeout(4000);
  expect(analytics(sent)).toEqual([]);
  expect(await context.cookies()).toEqual([]);
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([]);
});

test('sends nothing after “No thanks”, and remembers the answer', async ({ page }) => {
  const sent = await catchOutside(page);
  await page.goto(HOME);
  await ready(page);
  await banner(page).getByRole('button', { name: 'No thanks' }).click();
  await expect(banner(page)).toBeHidden();
  await tapArea(page);
  await page.reload();
  await ready(page);
  await expect(banner(page)).toBeHidden();
  await page.waitForTimeout(4000);
  expect(analytics(sent)).toEqual([]);
});

test('after consent, sends the event without the search part of the address', async ({ page }) => {
  const sent = await catchOutside(page);
  await page.goto(`/${SECRET}`);
  await ready(page);
  await banner(page).getByRole('button', { name: 'Accept analytics' }).click();
  await tapArea(page);
  const events = () => analytics(sent).filter((s) => s.body.includes('area_opened'));
  await expect.poll(() => events().length, { timeout: 15_000 }).toBeGreaterThan(0);
  expect(events()[0]!.body).toContain('E02000001');
  // Page speed measurements arrive a few seconds later.
  await expect.poll(() => analytics(sent).some((s) => s.body.includes('$web_vitals')), { timeout: 20_000 }).toBe(true);
  for (const request of sent) {
    expect(request.body).not.toContain('51.3755');
    expect(request.url).not.toContain('51.3755');
  }
});

test('lets the answer be changed, stops sending and deletes what was stored', async ({ page, context }) => {
  const stored = async () => [
    ...(await context.cookies()).map((c) => c.name),
    ...(await page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)])),
  ];
  const sent = await catchOutside(page);
  await page.goto('/privacy');
  await page.getByRole('button', { name: 'Allow analytics' }).click();
  await expect(page.getByRole('status')).toHaveText('Analytics is on.');
  await expect.poll(async () => (await stored()).some((name) => name.startsWith('ph_'))).toBe(true);
  await page.getByRole('button', { name: 'Don’t allow' }).click();
  await expect(page.getByRole('status')).toHaveText('Analytics is off.');
  await page.waitForTimeout(4000);
  sent.length = 0;
  await page.goto(HOME);
  await ready(page);
  await tapArea(page);
  await page.waitForTimeout(4000);
  expect(analytics(sent)).toEqual([]);
  expect(await stored()).toEqual(['consent.analytics']);
  // And it works again if allowed a second time.
  await page.goto('/privacy');
  await page.getByRole('button', { name: 'Allow analytics' }).click();
  await page.goto(HOME);
  await ready(page);
  await tapArea(page);
  await expect.poll(() => analytics(sent).some((s) => s.body.includes('area_opened')), { timeout: 15_000 }).toBe(true);
});

test('reports a browser error without cookies or the search part of the address', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'private_cookie', value: 'do-not-send', url: baseURL! }]);
  const sent = await catchOutside(page);
  await page.goto(`/${SECRET}`);
  await ready(page);
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error(`test fault at ${location.href}`);
    });
  });
  const reports = () => sent.filter((s) => s.host === 'errors' && s.body.includes('test fault'));
  await expect.poll(() => reports().length, { timeout: 15_000 }).toBeGreaterThan(0);
  for (const report of reports()) {
    expect(report.body).not.toContain('51.3755');
    expect(report.body).not.toContain('do-not-send');
    expect(report.body).toContain('"User-Agent"');
    expect(report.body).not.toContain('ip_address');
    expect(report.body).not.toContain('"infer_ip":"auto"');
  }
});

test('has no automatically detectable accessibility problems on the privacy page or banner', async ({ page }) => {
  await catchOutside(page);
  await page.goto('/privacy');
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.goto(HOME);
  await ready(page);
  await expect(banner(page)).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
