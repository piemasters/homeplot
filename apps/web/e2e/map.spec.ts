import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { catchOutside } from './outside';

// The test map files hold one square area in the middle of the map: green-space score 72 (England) and 40 (region),
// terraced houses at £450,000 from 12 sales in the neighbourhood, flood zone 3 and surface-water risk 1.
const ready = (page: Page) => expect(page.locator('[data-status="ready"]')).toBeVisible({ timeout: 30_000 });
const tapMiddle = async (page: Page) => {
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};
const panel = (page: Page) => page.getByRole('region', { name: 'Selected area' });

test.beforeEach(async ({ page }) => {
  await catchOutside(page);
});

test('draws the map and shows an area’s figures when tapped', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await expect(page.getByText('darker is more')).toBeVisible();
  await expect(page.getByText('Made-up test data')).toBeAttached(); // data credits
  await tapMiddle(page);
  await expect(panel(page)).toContainText('72 out of 100');
  await expect(panel(page)).toContainText('Within its region: 40 out of 100');
  await expect(panel(page)).toContainText('£450,000');
  await expect(panel(page)).toContainText('based on 12 sales in the neighbourhood');
  await expect(panel(page)).toContainText('Not enough sales'); // the test area has no detached or semi-detached figure
  await expect(panel(page)).toContainText('Flood zone 3: high chance of river or sea flooding');
  await expect(panel(page)).toContainText('not any one property');
  await panel(page).getByRole('button', { name: 'Close' }).click();
  await expect(panel(page)).toBeHidden();
});

test('works from the keyboard', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.locator('canvas').focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toContainText('72 out of 100');
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
});

test('changes what the map is coloured by, and what is drawn on top', async ({ page, isMobile }) => {
  await page.goto('/');
  await ready(page);
  if (isMobile) await page.getByRole('button', { name: 'Layers' }).click();
  const layers = isMobile ? page.getByRole('dialog', { name: 'Layers' }) : page.getByRole('complementary', { name: 'Layers' });
  await layers.getByLabel('Median house price').check();
  await layers.getByRole('button', { name: 'Flat' }).click();
  await layers.getByLabel('Flood zones 2 and 3').check();
  await layers.getByLabel('Surface water risk: medium or high').check();
  if (isMobile) await layers.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Median flat price')).toBeVisible();
  await expect(page.getByText('£250k–£350k')).toBeVisible();
  await tapMiddle(page);
  await expect(panel(page)).toContainText('£250,000');
  await expect(panel(page)).toContainText('based on 99+ sales in this area');
});

test('finds a place and says so when it is outside the preview', async ({ page }) => {
  await page.route('https://api.postcodes.io/**', (route) => {
    const where = route.request().url().includes('CR0%201AA') ? { latitude: 51.3, longitude: 0.01, postcode: 'CR0 1AA', admin_district: 'Croydon' }
      : { latitude: 52.48, longitude: -1.9, postcode: 'B1 1AA', admin_district: 'Birmingham' };
    return route.fulfill({ json: { status: 200, result: where }, headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  await page.goto('/');
  await ready(page);
  const search = page.getByRole('search');
  await search.getByLabel('Place or postcode').fill('cr01aa');
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('outside the preview')).toBeHidden();
  await search.getByLabel('Place or postcode').fill('B1 1AA');
  await search.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('B1 1AA, Birmingham is outside the preview')).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss' }).click();
  await expect(page.getByText('outside the preview')).toBeHidden();
});

test('says so when nothing matches a search', async ({ page }) => {
  await page.route('https://api.postcodes.io/**', (route) => route.fulfill({ status: 404, json: { status: 404, error: 'Postcode not found' }, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await page.goto('/');
  await ready(page);
  await page.getByLabel('Place or postcode').fill('ZZ9 9ZZ');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('No match for “ZZ9 9ZZ”')).toBeVisible();
});

test('has the main navigation, and its pages that are not built yet say so', async ({ page, isMobile }) => {
  await page.goto('/');
  await ready(page);
  const nav = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
  await expect(nav.getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page');
  await nav.getByRole('link', { name: 'Matches' }).click();
  await expect(page.getByRole('heading', { name: 'Matches' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to the map' }).click();
  await ready(page);
  if (isMobile) {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'More' }).click();
    await expect(page.getByRole('heading', { name: 'More' })).toBeVisible();
  }
});

test('has no automatically detectable accessibility problems', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  await page.locator('canvas').focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeVisible();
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
