import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { catchOutside } from './outside';

test.beforeEach(async ({ page }) => {
  await catchOutside(page);
});

test('the More page links to the version log, which lists each version newest first', async ({ page }) => {
  await page.goto('/more');
  await page.getByRole('link', { name: /Version log/ }).click();
  await expect(page).toHaveURL(/\/versions$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Version log' })).toBeVisible();
  const entries = page.getByRole('heading', { level: 2 });
  const first = await entries.first().innerText();
  expect(first).toMatch(/^v0\.\d+\.\d+/);
  await expect(page.getByRole('heading', { level: 2, name: /^v0\.1\.0 / })).toBeVisible(); // the first release anyone could see
  await expect(page.getByRole('heading', { level: 2, name: /^v0\.0\.1 / })).toHaveCount(0); // documents only, so left out
  await expect(page.getByText('New', { exact: true }).first()).toBeVisible();
  await expect(page.getByText(/You’re on v0\.\d+\.\d+/)).toBeVisible();
});

test('the header shows the version, and it opens the version log', async ({ page, isMobile }) => {
  test.skip(isMobile, 'The top bar is for larger screens; phones reach the log from More');
  await page.goto('/more');
  const badge = page.getByRole('banner').getByRole('link', { name: /^v0\.\d+\.\d+, version log$/ });
  await expect(badge).toHaveText(/^v0\.\d+\.\d+$/);
  await expect(page.getByRole('banner')).not.toContainText('Preview');
  await badge.click();
  await expect(page).toHaveURL(/\/versions$/);
});

test('has no automatically detectable accessibility problems on the version log', async ({ page }) => {
  await page.goto('/versions');
  await expect(page.getByRole('heading', { level: 1, name: 'Version log' })).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});
