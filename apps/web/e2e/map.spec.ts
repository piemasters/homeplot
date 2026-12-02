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
  await layers.getByLabel('Flood zones 2 and 3').check();
  await layers.getByLabel('Surface water risk: medium or high').check();
  if (isMobile) await layers.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Median price: all types of home · darker is dearer')).toBeVisible();
  await expect(page.getByText('£300k–£450k')).toBeVisible();
  // What is drawn on top is explained beside the colours, and the two look different.
  const key = page.getByRole('list', { name: 'On top' });
  await expect(key).toContainText('Flood zones 2 and 3');
  await expect(key).toContainText('Surface water risk');
  await tapMiddle(page);
  // The figure the map is coloured by comes first, then the green-space score is just one of the figures.
  await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Median price, all types of home: £525,000');
  await expect(panel(page)).toContainText('Based on 40 sales in this area');
  await expect(panel(page).getByRole('heading', { name: 'Green space' })).toBeVisible();
  await expect(panel(page)).toContainText('Score 72 out of 100');
});

test('shows the price of any types of home switched on together', async ({ page, isMobile }) => {
  await page.goto('/');
  await ready(page);
  if (isMobile) await page.getByRole('button', { name: 'Layers' }).click();
  const layers = isMobile ? page.getByRole('dialog', { name: 'Layers' }) : page.getByRole('complementary', { name: 'Layers' });
  await layers.getByLabel('Median house price').check();
  const types = layers.getByRole('group', { name: 'Types of home' });
  const on = (name: string) => expect(types.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
  const off = (name: string) => expect(types.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'false');
  // Everything is on to begin with.
  for (const name of ['All', 'Detached', 'Semi-detached', 'Terraced', 'Flats']) await on(name);

  // Flats alone. The last type can't be switched off.
  for (const name of ['Detached', 'Semi-detached', 'Terraced']) await types.getByRole('button', { name, exact: true }).click();
  await off('All');
  await types.getByRole('button', { name: 'Flats', exact: true }).click({ force: true }); // it's marked unavailable, so a click does nothing
  await on('Flats');
  if (isMobile) await layers.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Median price: flats · darker is dearer')).toBeVisible();
  await tapMiddle(page);
  await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Median price, flats: £250,000');
  await expect(panel(page)).toContainText('Based on 99+ sales in this area');

  // Detached and semi-detached together have no price in this area, and the panel says so.
  if (isMobile) await page.getByRole('button', { name: 'Layers' }).click();
  await types.getByRole('button', { name: 'Detached', exact: true }).click();
  await types.getByRole('button', { name: 'Semi-detached', exact: true }).click();
  await types.getByRole('button', { name: 'Flats', exact: true }).click();
  if (isMobile) await layers.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Median price: detached and semi-detached · darker is dearer')).toBeVisible();
  await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Median price, detached and semi-detached: not enough sales');
  // The choice leads the list, then the overall price, then each type.
  await expect(panel(page).getByRole('listitem').first()).toContainText('Detached and semi-detached');
  await expect(panel(page).getByRole('listitem').nth(1)).toContainText('All types of home');
  await expect(panel(page).getByRole('listitem').nth(1)).toContainText('£525,000');

  // "All" puts everything back.
  if (isMobile) await page.getByRole('button', { name: 'Layers' }).click();
  await types.getByRole('button', { name: 'All', exact: true }).click();
  await on('Semi-detached');
  if (isMobile) await layers.getByRole('button', { name: 'Done' }).click();
  await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Median price, all types of home: £525,000');
});

test.describe('show my location', () => {
  const here = async (page: Page, at: { latitude: number; longitude: number } | null) => {
    if (at) {
      await page.context().grantPermissions(['geolocation']);
      await page.context().setGeolocation(at);
    }
    await page.goto('/');
    await ready(page);
    await page.getByRole('button', { name: 'Show my location' }).click();
  };

  test('moves the map when the visitor is inside the preview', async ({ page }) => {
    await here(page, { latitude: 51.3, longitude: 0.01 });
    await expect(page.getByText('Finding your location')).toBeHidden();
    await expect(page.getByText('outside the preview')).toBeHidden();
  });

  test('says so when the visitor is outside it', async ({ page }) => {
    await here(page, { latitude: 52.48, longitude: -1.9 });
    await expect(page.getByText('You’re outside the preview')).toBeVisible();
  });

  test('explains when the browser says no', async ({ page }) => {
    await here(page, null);
    await expect(page.getByText('Location is switched off for this site')).toBeVisible();
  });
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
    // Your account first, privacy last.
    const rows = page.getByRole('main').getByRole('listitem');
    await expect(rows.first()).toContainText('Your account');
    await expect(rows.last()).toContainText('Privacy');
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
