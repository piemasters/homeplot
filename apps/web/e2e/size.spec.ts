import { gzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { catchOutside } from './outside';

// The budget in §15.2: all JavaScript the map page downloads on a first visit, compressed.
const BUDGET_BYTES = 730_000;

test('the map page stays within its JavaScript budget', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the download is the same on every screen size');
  await catchOutside(page);
  const files = new Map<string, Promise<number>>();
  page.context().on('response', (response) => {
    const path = new URL(response.url()).pathname;
    if (/\.m?js$/.test(path)) files.set(path, response.body().then((body) => gzipSync(body, { level: 9 }).length));
  });
  await page.goto('/?p=balanced');
  await expect(page.locator('[data-status="ready"]')).toBeVisible({ timeout: 30_000 });
  await page.waitForLoadState('networkidle');
  const total = (await Promise.all(files.values())).reduce((sum, size) => sum + size, 0);
  console.log(`map page JavaScript: ${(total / 1000).toFixed(0)} KB in ${files.size} files`);
  expect(files.size).toBeGreaterThan(3); // guards against measuring nothing
  expect(total).toBeLessThanOrEqual(BUDGET_BYTES);
});
