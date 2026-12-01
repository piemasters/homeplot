import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

// The fixture is one square area in the middle of the map, scored 72 (national) and 40 (region).
const ready = (page: Page) => expect(page.locator('[data-status="ready"]')).toBeVisible({ timeout: 30_000 });

test('colours the map and shows an area’s score when tapped', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await expect(page.getByText('darker is more')).toBeVisible();
  await expect(page.getByText('Made-up test data')).toBeAttached(); // data credits
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  const card = page.getByRole('region', { name: 'Selected area' });
  await expect(card).toContainText('72 out of 100');
  await expect(card).toContainText('Within its region: 40 out of 100');
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toBeHidden();
});

test('works from the keyboard', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.locator('canvas').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Selected area' })).toContainText('72 out of 100');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('region', { name: 'Selected area' })).toBeHidden();
});

test('has no automatically detectable accessibility problems', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.locator('canvas').focus();
  await page.keyboard.press('Enter');
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('says so when the map file list can’t be loaded', async ({ page }) => {
  await page.route('**/tiles.json', (route) => route.fulfill({ status: 500 }));
  await page.goto('/');
  // Next.js adds its own hidden alert region, so pick ours by its text.
  await expect(page.getByRole('alert').filter({ hasText: 'couldn’t be loaded' })).toBeVisible();
  // Trying again, once the list is reachable, draws the map.
  await page.unroute('**/tiles.json');
  await page.getByRole('button', { name: 'Try again' }).click();
  await ready(page);
});
