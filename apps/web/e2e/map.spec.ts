import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { catchOutside } from './outside';

// The test map files hold three small areas side by side (see etl/make_fixtures.py). The middle one, "Middleton": green-space
// score 72 (England) and 40 (region), terraced houses at £450,000 from 12 sales in the neighbourhood, flood zone 3 and
// surface-water risk 1. "Eastbourne Park" to its east scores higher and has flood zone 1; "Westfold" to the west scores lower.
// A link that already carries criteria skips the first-visit question.
const HOME = '/?p=balanced';
const ready = (page: Page) => expect(page.locator('[data-status="ready"]')).toBeVisible({ timeout: 30_000 });
async function openLayers(page: Page, isMobile: boolean) {
  if (isMobile) await page.getByRole('button', { name: 'Layers' }).click();
  else await page.getByRole('complementary', { name: 'Panels' }).getByRole('tab', { name: 'Layers' }).click();
}
const tapMiddle = async (page: Page) => {
  const box = (await page.locator('canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
};
// The home dashboard's figures come from the database, which these tests don't have, so the route is answered here. The requests are kept
// so a test can check that only an area code is sent.
const MONTHS = ['2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09'];
const series = (start: number, step: number) => MONTHS.map((month, i) => ({ month, averagePrice: start + i * step, provisional: i >= MONTHS.length - 3 }));
const SUMMARY = {
  dataVersion: 1,
  oa: 'E00000001',
  sales: {
    radiusM: 500, months: 24, total: 12, median: { price: 545000, sales: 12 },
    sales: [
      { date: '2026-09-18', price: 835000, type: 'S', street: 'WIDMORE ROAD' },
      { date: '2026-09-04', price: 197000, type: 'F', street: null },
      { date: '2026-06-11', price: 640000, type: 'T', street: 'LIDDON ROAD' },
      { date: '2026-02-20', price: 560000, type: 'S', street: 'CANON ROAD' },
    ],
  },
  trend: {
    areaCode: 'E09000006',
    figures: [
      { type: 'A', month: '2026-09', averagePrice: 523668, changePct: 1, provisional: true },
      { type: 'D', month: '2026-09', averagePrice: 1089026, changePct: -2, provisional: true },
    ],
    series: { A: series(519000, 400), D: series(1120000, -2000) },
  },
  crime: {
    months: 12,
    trend: { level: 'lsoa', direction: 'higher', change: 0.2, rateRecent: 150, rateBefore: 125, crimesRecent: 60, crimesBefore: 50, residents: 400, gaps: false,
      types: [
        { category: 'Shoplifting', recent: 30, before: 20, share: 0.5, direction: 'higher' },
        { category: 'Burglary', recent: 20, before: 25, share: 1 / 3, direction: 'lower' },
        { category: 'Bicycle theft', recent: 10, before: 5, share: 1 / 6, direction: null },
      ],
      // Twenty-four months (Oct 2024 to Sep 2026), one of which a police force didn't supply.
      months: Array.from({ length: 24 }, (_, i) => ({ month: `${2024 + Math.floor((9 + i) / 12)}-${String(((9 + i) % 12) + 1).padStart(2, '0')}`, count: i === 5 ? null : 20 + (i % 7) })),
      compare: { council: { rate: 100, direction: 'higher' }, england: { rate: 148, direction: 'same' } },
      outcomes: { total: 50, groups: [{ label: 'No suspect identified', count: 30, share: 0.6 }, { label: 'Still under investigation', count: 20, share: 0.4 }] },
    },
  },
};
async function mockSummary(page: Page, answer: (attempt: number) => { status: number; body: unknown } = () => ({ status: 200, body: SUMMARY })) {
  const requests: URL[] = [];
  await page.route('**/api/home/summary**', (route) => {
    requests.push(new URL(route.request().url()));
    const { status, body } = answer(requests.length);
    return route.fulfill({ status, json: body });
  });
  return requests;
}
const panel = (page: Page) => page.getByRole('region', { name: 'Selected area' });

test.beforeEach(async ({ page }) => {
  await catchOutside(page);
});

const sidePanel = (page: Page) => page.getByRole('complementary', { name: 'Panels' });
/** The criteria, in the side panel on a large screen and in a dialog on a phone. */
async function openCriteria(page: Page, isMobile: boolean) {
  if (isMobile) {
    await page.getByRole('button', { name: 'Criteria' }).click();
    return page.getByRole('dialog', { name: 'What matters to you?' });
  }
  await sidePanel(page).getByRole('tab', { name: 'Criteria' }).click();
  return sidePanel(page);
}
const closeCriteria = async (page: Page, isMobile: boolean) => {
  if (isMobile) await page.getByRole('dialog', { name: 'What matters to you?' }).getByRole('button', { name: 'Done', exact: true }).first().click();
};
/** Flies to the test area (zoom 14, where all three small areas are drawn) by searching a postcode. */
async function goToAreas(page: Page) {
  await page.route('https://api.postcodes.io/**', (route) =>
    route.fulfill({ json: { status: 200, result: { latitude: 51.3, longitude: 0, postcode: 'CR0 1AA', admin_district: 'Croydon' } }, headers: { 'Access-Control-Allow-Origin': '*' } }));
  await page.getByRole('search').getByLabel('Place or postcode').fill('cr01aa');
  await page.getByRole('search').getByRole('button', { name: 'Search' }).click();
  await page.waitForTimeout(1500);
}
/** After putting a pin down: the criteria again (on a phone the dialog comes back by itself). */
async function openCriteriaAgain(page: Page, isMobile: boolean) {
  return isMobile ? page.getByRole('dialog', { name: 'What matters to you?' }) : sidePanel(page);
}
/** Zooms in on the middle of the test area to street level (zoom 17), where the plot outlines are drawn. */
async function zoomToStreet(page: Page) {
  await goToAreas(page);
  await page.locator('canvas').focus();
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('+');
    await page.waitForTimeout(600);
  }
  await page.waitForTimeout(1500);
}
/** The list of matches: a tab of the side panel on a large screen, the Matches page on a phone. */
async function openMatches(page: Page, isMobile: boolean) {
  if (isMobile) await page.getByRole('navigation', { name: 'Main' }).filter({ visible: true }).getByRole('link', { name: 'Matches' }).click();
  else await sidePanel(page).getByRole('tab', { name: 'Matches' }).click();
  return page.getByRole('region', { name: 'Matches' });
}

test('draws the map in the match colours and shows an area’s figures when tapped', async ({ page }) => {
  await page.goto(HOME);
  await ready(page);
  await expect(page.getByText('darker is closer')).toBeVisible();
  await expect(page.getByText('Fails', { exact: true })).toBeVisible();
  await expect(page.getByText('Made-up test data')).toBeAttached(); // data credits
  await tapMiddle(page);
  await expect(panel(page).getByRole('heading', { level: 2 })).toContainText('Middleton'); // the nearest place
  await expect(panel(page)).toContainText('Match 68%'); // balanced: schools 80, safety 60, transport 90, amenities 40, green space 72
  await expect(panel(page)).toContainText('Why this colour?');
  await expect(panel(page)).toContainText('Schools');
  await expect(panel(page)).toContainText('Scores are 0 to 100 compared with all of England');
  await expect(panel(page)).toContainText('£450,000');
  await expect(panel(page)).toContainText('based on 12 sales in the neighbourhood');
  await expect(panel(page)).toContainText('Not enough sales'); // the test area has no detached or semi-detached figure
  await expect(panel(page)).toContainText('Flood zone 3: high chance of river or sea flooding');
  await expect(panel(page)).toContainText('not any one property');
  await panel(page).getByRole('button', { name: 'Close' }).click();
  await expect(panel(page)).toBeHidden();
});

test('shows the green-space score when the map is coloured by it', async ({ page, isMobile }) => {
  await page.goto(HOME);
  await ready(page);
  if (isMobile) await page.getByRole('button', { name: 'Layers' }).click();
  else await sidePanel(page).getByRole('tab', { name: 'Layers' }).click();
  const layers = isMobile ? page.getByRole('dialog', { name: 'Layers' }) : sidePanel(page);
  await layers.getByRole('radio', { name: 'Green space score' }).check();
  if (isMobile) await layers.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('darker is more')).toBeVisible();
  await tapMiddle(page);
  await expect(panel(page)).toContainText('72 out of 100');
  await expect(panel(page)).toContainText('Within its region: 40 out of 100');
});

test('works from the keyboard', async ({ page }) => {
  await page.goto(HOME);
  await ready(page);
  await page.locator('canvas').focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toContainText('72 out of 100');
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeHidden();
});

test('changes what the map is coloured by, and what is drawn on top', async ({ page, isMobile }) => {
  await page.goto(HOME);
  await ready(page);
  await openLayers(page, isMobile);
  const layers = isMobile ? page.getByRole('dialog', { name: 'Layers' }) : sidePanel(page);
  await layers.getByRole('radio', { name: 'Median house price' }).check();
  await layers.getByRole('checkbox', { name: 'Flood zones 2 and 3' }).check();
  await layers.getByRole('checkbox', { name: 'Surface water risk: medium or high' }).check();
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
  await page.goto(HOME);
  await ready(page);
  await openLayers(page, isMobile);
  const layers = isMobile ? page.getByRole('dialog', { name: 'Layers' }) : sidePanel(page);
  await layers.getByRole('radio', { name: 'Median house price' }).check();
  const types = layers.getByRole('group', { name: 'Types of home' });
  const on = (name: string) => expect(types.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'true');
  const off = (name: string) => expect(types.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'false');
  // Everything is on to begin with.
  for (const name of ['All', 'Detached', 'Semi-detached', 'Terraced', 'Flats']) await on(name);

  // From "All", choosing a type picks just that one. The last type can't be switched off.
  await types.getByRole('button', { name: 'Flats', exact: true }).click();
  await on('Flats');
  for (const name of ['All', 'Detached', 'Semi-detached', 'Terraced']) await off(name);
  await types.getByRole('button', { name: 'Flats', exact: true }).click({ force: true }); // it's marked unavailable, so a click does nothing
  await on('Flats');
  if (isMobile) await layers.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Median price: flats · darker is dearer')).toBeVisible();
  await tapMiddle(page);
  await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Median price, flats: £250,000');
  await expect(panel(page)).toContainText('Based on 99+ sales in this area');

  // Detached and semi-detached together have no price in this area, and the panel says so.
  await openLayers(page, isMobile);
  await types.getByRole('button', { name: 'Detached', exact: true }).click(); // adds to flats
  await types.getByRole('button', { name: 'Semi-detached', exact: true }).click();
  await types.getByRole('button', { name: 'Flats', exact: true }).click(); // takes flats off
  if (isMobile) await layers.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('Median price: detached and semi-detached · darker is dearer')).toBeVisible();
  await expect(panel(page).getByRole('heading', { level: 2 })).toHaveText('Median price, detached and semi-detached: not enough sales');
  // The choice leads the list, then the overall price, then each type.
  await expect(panel(page).getByRole('listitem').first()).toContainText('Detached and semi-detached');
  await expect(panel(page).getByRole('listitem').nth(1)).toContainText('All types of home');
  await expect(panel(page).getByRole('listitem').nth(1)).toContainText('£525,000');

  // "All" puts everything back.
  await openLayers(page, isMobile);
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
    await page.goto(HOME);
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
  await page.goto(HOME);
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
  await page.goto(HOME);
  await ready(page);
  await page.getByLabel('Place or postcode').fill('ZZ9 9ZZ');
  await page.getByRole('button', { name: 'Search' }).click();
  await expect(page.getByText('No match for “ZZ9 9ZZ”')).toBeVisible();
});

test('has the main navigation, and its pages that are not built yet say so', async ({ page, isMobile }) => {
  await page.goto(HOME);
  await ready(page);
  const nav = page.getByRole('navigation', { name: 'Main' }).filter({ visible: true });
  await expect(nav.getByRole('link', { name: 'Map' })).toHaveAttribute('aria-current', 'page');
  await nav.getByRole('link', { name: 'Matches' }).click();
  await expect(nav.getByRole('link', { name: 'Matches' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('region', { name: 'Matches' })).toBeVisible();
  expect(page.url()).toContain('p=balanced'); // the criteria go with the visitor
  await nav.getByRole('link', { name: 'Map' }).click();
  await expect(page.locator('[data-status="ready"]')).toBeVisible(); // the same map, not a new one
  if (isMobile) {
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'More' }).click();
    await expect(page.getByRole('heading', { name: 'More' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Settings/ })).toHaveAttribute('href', '/settings');
    await expect(page.getByRole('main').getByRole('listitem').nth(1)).toContainText('Settings'); // second, under the account
    // Your account first, privacy last.
    const rows = page.getByRole('main').getByRole('listitem');
    await expect(rows.first()).toContainText('Your account');
    await expect(rows.last()).toContainText('Privacy');
  }
});

test('has no automatically detectable accessibility problems', async ({ page }) => {
  await page.goto(HOME);
  await ready(page);
  await page.locator('canvas').focus();
  await page.keyboard.press('Enter');
  await expect(panel(page)).toBeVisible();
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
});

test('says so when the map file list can’t be loaded', async ({ page }) => {
  await page.route('**/tiles.json', (route) => route.fulfill({ status: 500 }));
  await page.goto(HOME);
  // Next.js adds its own hidden alert region, so pick ours by its text.
  await expect(page.getByRole('alert').filter({ hasText: 'couldn’t be loaded' })).toBeVisible();
  // Trying again, once the list is reachable, draws the map.
  await page.unroute('**/tiles.json');
  await page.getByRole('button', { name: 'Try again' }).click();
  await ready(page);
});

test('the map credits open above the legend and can be closed', async ({ page }) => {
  await page.goto(HOME);
  await ready(page);
  await page.locator('.maplibregl-ctrl-attrib-button').click();
  const credits = page.locator('.maplibregl-ctrl-attrib');
  await expect(credits).toContainText('Made-up test data');
  // Nothing is drawn over the credits: what's at the middle of the box is the box.
  const covered = await credits.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return !top || !el.contains(top);
  });
  expect(covered).toBe(false);
  await page.locator('.maplibregl-ctrl-attrib-button').click();
  await expect(credits).not.toHaveClass(/compact-show/);
});

test.describe('light and dark', () => {
  test('follows the device, and can be set to light or dark and remembered', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/settings');
    await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark');
    await expect(page.getByText('Your device is set to dark colours, so that’s what you’re seeing.')).toBeVisible();
    const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(await background()).toBe('rgb(21, 25, 23)');
    await page.getByText('Light', { exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-scheme', 'light');
    expect(await background()).toBe('rgb(252, 251, 249)');
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-scheme', 'light'); // remembered, even though the device is dark
    await page.getByText('System', { exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark');
    expect(await page.evaluate(() => Object.keys(localStorage))).not.toContain('color-scheme'); // back to following the device
  });

  test('draws the map and passes the accessibility checks in dark colours', async ({ page, isMobile }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(HOME);
    await ready(page);
    await expect(page.getByText('darker is closer')).toBeVisible();
    await tapMiddle(page);
    await expect(panel(page)).toContainText('Match 68%');
    await openLayers(page, isMobile);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
});

test.describe('the match engine', () => {
  test('asks a first-time visitor what matters, then remembers it in the address', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const question = page.getByRole('dialog', { name: 'What matters most?' });
    await expect(question).toBeVisible();
    await question.getByText('Schools first').click();
    await question.getByLabel(/Budget/).selectOption('500000');
    await question.getByRole('button', { name: 'Show me the map' }).click();
    await expect(question).toBeHidden();
    expect(page.url()).toContain('p=schools');
    expect(page.url()).toContain('pr=dstf%3A-500000');
    await page.reload();
    await ready(page);
    await expect(question).toBeHidden(); // the link carries the answer
  });

  test('greys out areas that fail a must-have and says why', async ({ page, isMobile }) => {
    await page.goto(HOME);
    await ready(page);
    await goToAreas(page);
    const criteria = await openCriteria(page, isMobile);
    await criteria.getByRole('button', { name: /^River and sea flooding/ }).click();
    await criteria.locator('#editor-flood').getByText('Lowest risk only').click();
    await closeCriteria(page, isMobile);
    expect(page.url()).toContain('fz=1');
    await tapMiddle(page); // Middleton is in flood zone 3
    await expect(panel(page).getByRole('heading', { level: 2 })).toContainText('Middleton');
    await expect(panel(page)).toContainText('Doesn’t pass your filters');
    await expect(panel(page)).toContainText('High river or sea flood risk (flood zone 3; you asked for the lowest risk only)');
    await expect(panel(page)).toContainText('Its scores would otherwise be');
  });

  test('does not grey out a larger area when some part of it could pass', async ({ page }) => {
    // The test neighbourhood is in flood zone 3 in its worst part but zone 1 in its best, so with "lowest risk only" it stays coloured.
    await page.goto(`${HOME}&fz=1`);
    await ready(page);
    await tapMiddle(page);
    await expect(panel(page)).toContainText('Match 68%');
    await expect(panel(page)).toContainText('Some parts of this area don’t pass your must-haves. Zoom in to see which.');
    await expect(panel(page)).toContainText('High river or sea flood risk somewhere inside');
  });

  test('lists the best matches first, and filters take areas out', async ({ page, isMobile }) => {
    await page.goto(HOME);
    await ready(page);
    await goToAreas(page);
    const list = await openMatches(page, isMobile);
    const rows = list.locator('ol > li');
    // Westfold scores 20, below the lowest a match can be (35), so it isn't listed.
    await expect(list.getByRole('heading', { level: 2 })).toHaveText('2 matches');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('Eastbourne Park');
    await expect(rows.nth(0)).toContainText('Near Park Road'); // the nearest street tells areas in one place apart
    await expect(rows.nth(0)).not.toContainText('E0000000'); // the area code is in the panel, not the list
    await expect(rows.nth(0)).not.toContainText('in this area');
    await expect(rows.nth(0).locator('.text-success')).toHaveCSS('color', 'rgb(31, 107, 69)'); // strong in green
    await expect(rows.nth(1).locator('.text-danger')).toBeVisible(); // weaker in red
    await expect(rows.nth(0)).toContainText('78%');
    await expect(rows.nth(1)).toContainText('Middleton');
    await expect(rows.nth(0)).toContainText('Strong: Schools');
    await expect(rows.nth(1)).toContainText('Weaker:');
    // A filter chip: taking flood zones 2 and 3 out leaves only the area in zone 1.
    await page.goto(`${HOME}&fz=1`);
    await ready(page);
    await goToAreas(page);
    await openMatches(page, isMobile);
    await expect(page.getByRole('region', { name: 'Matches' }).getByRole('heading', { level: 2 })).toHaveText('1 match');
    await page.getByRole('button', { name: 'Remove: Lowest flood risk' }).click();
    await expect(page.getByRole('region', { name: 'Matches' }).getByRole('heading', { level: 2 })).toHaveText('2 matches');
  });

  test('lists every area that passes the must-haves when nothing is marked as mattering', async ({ page, isMobile }) => {
    await page.goto(`${HOME}&w=000000`);
    await ready(page);
    await goToAreas(page);
    const list = await openMatches(page, isMobile);
    await expect(list.getByRole('heading', { level: 2 })).toHaveText('3 matches');
    await expect(list).toContainText('You haven’t said anything matters yet');
    // Must-haves still apply.
    await page.goto(`${HOME}&w=000000&fz=1`);
    await ready(page);
    await goToAreas(page);
    await openMatches(page, isMobile);
    await expect(page.getByRole('region', { name: 'Matches' }).getByRole('heading', { level: 2 })).toHaveText('1 match');
  });

  test('opens an area from the list', async ({ page, isMobile }) => {
    await page.goto(HOME);
    await ready(page);
    await goToAreas(page);
    const list = await openMatches(page, isMobile);
    await list.getByRole('button', { name: /Eastbourne Park/ }).click();
    await expect(panel(page)).toContainText('Eastbourne Park');
    await expect(panel(page)).toContainText('Match 78%');
  });

  test('switches to comparing within the region, and the match changes', async ({ page, isMobile }) => {
    await page.goto(HOME);
    await ready(page);
    const criteria = await openCriteria(page, isMobile);
    await criteria.getByText('Within my region').click();
    await closeCriteria(page, isMobile);
    await expect(page.getByText('compared within the region')).toBeVisible();
    await tapMiddle(page);
    // The region scores of the middle area: schools 70, safety 55, transport 85, amenities 35, green space 40.
    await expect(panel(page)).toContainText('Match 57%');
    await expect(panel(page)).toContainText('compared with the other areas in its region');
  });

  test('keeps places you care about as a distance from each area’s centre', async ({ page, isMobile }) => {
    // A place at the east area, half a kilometre: only that area is close enough.
    await page.goto(`${HOME}&pin=51.3~0.011~0.5~Work`);
    await ready(page);
    await goToAreas(page);
    const list = await openMatches(page, isMobile);
    await expect(list.getByRole('heading', { level: 2 })).toHaveText('1 match');
    await expect(list.locator('ol > li').first()).toContainText('Eastbourne Park');
    await expect(list).toContainText('Work within 500 m');
  });

  test('applies a budget for the types of home chosen', async ({ page, isMobile }) => {
    // The middle area: £525,000 for all types of home, no figure for detached and semi-detached together.
    await page.goto(`${HOME}&pr=dstf:500000`);
    await ready(page);
    await goToAreas(page);
    const list = await openMatches(page, isMobile);
    // All types of home: east £350,000 passes; the middle £525,000 and west £800,000 are over £500,000.
    await expect(list.getByRole('heading', { level: 2 })).toHaveText('1 match');
    await expect(list).toContainText('up to £500k');
  });

  test('takes a price range typed in, with either end left open, and says when it can’t be read', async ({ page, isMobile }) => {
    await page.goto(HOME);
    await ready(page);
    await goToAreas(page);
    const criteria = await openCriteria(page, isMobile);
    await criteria.getByRole('button', { name: /^Budget/ }).click();
    const budget = criteria.getByRole('group', { name: 'Budget' });
    await budget.getByLabel('From').fill('300k');
    await budget.getByLabel('To').fill('£400,000');
    await budget.getByLabel('To').press('Enter');
    expect(page.url()).toContain('pr=dstf%3A300000-400000');
    await expect(criteria.getByRole('button', { name: /^Budget/ })).toContainText('£300k to £400k');
    // A number under 1,000 with no k or m is taken as thousands.
    await budget.getByLabel('From').fill('250');
    await budget.getByLabel('From').press('Enter');
    await expect(criteria.getByRole('button', { name: /^Budget/ })).toContainText('£250k to £400k');
    await budget.getByLabel('From').fill('300k');
    await budget.getByLabel('From').press('Enter');
    await budget.getByLabel('To').fill('lots');
    await budget.getByLabel('To').press('Enter');
    await expect(budget.getByText('Enter a price such as 650k')).toBeVisible();
    await budget.getByLabel('To').fill('200k');
    await budget.getByLabel('To').press('Enter');
    await expect(budget.getByText('“From” can’t be higher than “To”.')).toBeVisible();
    await budget.getByLabel('To').fill('');
    await budget.getByLabel('To').press('Enter');
    expect(page.url()).toContain('pr=dstf%3A300000-');
    await closeCriteria(page, isMobile);
    const list = await openMatches(page, isMobile);
    // From £300,000 up: east (£350,000) and the middle (£525,000) pass; west (£800,000) passes too but scores too low to be a match.
    await expect(list.getByRole('heading', { level: 2 })).toHaveText('2 matches');
  });

  test('picks one type of home when all are on, then adds and removes', async ({ page, isMobile }) => {
    await page.goto(HOME);
    await ready(page);
    const criteria = await openCriteria(page, isMobile);
    await criteria.getByRole('button', { name: /^Budget/ }).click();
    const types = criteria.getByRole('group', { name: 'Types of home' });
    await types.getByRole('button', { name: 'Terraced', exact: true }).click();
    await expect(types.getByRole('button', { name: 'Terraced', exact: true })).toHaveAttribute('aria-pressed', 'true');
    for (const name of ['All', 'Detached', 'Semi-detached', 'Flats']) await expect(types.getByRole('button', { name, exact: true })).toHaveAttribute('aria-pressed', 'false');
    await types.getByRole('button', { name: 'Flats', exact: true }).click();
    await expect(types.getByRole('button', { name: 'Flats', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(types.getByRole('button', { name: 'Terraced', exact: true })).toHaveAttribute('aria-pressed', 'true');
  });

  test('explains each setting in an info button, and the page behind never scrolls', async ({ page, isMobile }) => {
    await page.goto(HOME);
    await ready(page);
    const criteria = await openCriteria(page, isMobile);
    const about = criteria.getByRole('button', { name: 'About River and sea flooding' });
    if (isMobile) {
      await about.click();
      const note = page.getByRole('dialog', { name: 'River and sea flooding' });
      await expect(note).toContainText('Environment Agency');
      await note.getByRole('button', { name: 'Close' }).click();
      await expect(note).toBeHidden();
    } else {
      await about.hover();
      await expect(criteria.getByRole('tooltip').filter({ hasText: 'Environment Agency' })).toBeVisible();
    }
    await criteria.getByRole('button', { name: 'About Schools' }).focus();
    // Whatever is scrolled inside the panel, the page itself stays put.
    await criteria.getByText('How much each matters').scrollIntoViewIfNeeded();
    const scrolled = await page.evaluate(() => ({ top: document.scrollingElement!.scrollTop, over: document.scrollingElement!.scrollHeight - window.innerHeight }));
    expect(scrolled.top).toBe(0);
    expect(scrolled.over).toBeLessThanOrEqual(0);
  });

  test('saves areas to a shortlist with a note, on this device only', async ({ page, isMobile }) => {
    await page.goto(HOME);
    await ready(page);
    await tapMiddle(page);
    await panel(page).getByRole('button', { name: 'Save to shortlist' }).click();
    await expect(panel(page).getByRole('button', { name: 'Saved to shortlist' })).toBeVisible();
    await page.reload();
    await ready(page);
    const list = await openMatches(page, isMobile);
    await list.getByRole('button', { name: /Shortlist/ }).click();
    await expect(list.getByRole('heading', { level: 2 })).toHaveText('Shortlist · 1');
    await list.getByLabel('Your note').fill('Near the park');
    await list.getByLabel('Your note').blur();
    await page.reload();
    await ready(page);
    await openMatches(page, isMobile);
    await page.getByRole('region', { name: 'Matches' }).getByRole('button', { name: /Shortlist/ }).click();
    await expect(page.getByLabel('Your note')).toHaveValue('Near the park');
  });

  test('offers a high-contrast set of colours, in Settings', async ({ page }) => {
    await page.goto('/settings');
    await page.getByLabel('High-contrast colours').check();
    await page.goto(HOME);
    await ready(page);
    await expect(page.getByRole('list').filter({ hasText: 'Fails' }).locator('li').nth(1)).toHaveCSS('background-color', 'rgb(253, 231, 37)');
  });

  test('has Sign in, More and the light/dark switch in the header on a large screen, in that order, and Settings in More', async ({ page, isMobile }) => {
    test.skip(isMobile, 'the bottom bar has More on phones');
    await page.goto(HOME);
    const header = page.getByRole('navigation', { name: 'Account and information' });
    await expect(header.getByRole('link', { name: 'Privacy' })).toHaveCount(0);
    const order = await header.locator('a, button').evaluateAll((nodes) => nodes.map((n) => n.textContent?.trim() || n.getAttribute('role') || ''));
    expect(order).toEqual(['Sign in', 'More', 'Dark mode']);
    await header.getByRole('link', { name: 'More' }).click();
    await page.getByRole('link', { name: /Settings/ }).click();
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  });

  test('shows distances and plot sizes in miles and feet when imperial is chosen in Settings', async ({ page, isMobile }) => {
    await page.goto('/settings');
    await page.locator('label', { hasText: 'Imperial' }).click();
    await page.goto(`${HOME}&st=1600&pin=51.3~0.011~5~Work`);
    await ready(page);
    await goToAreas(page);
    const criteria = await openCriteria(page, isMobile);
    await criteria.getByRole('button', { name: /^Station/ }).click();
    await expect(criteria.getByRole('radio', { name: '1 mile' })).toBeChecked();
    await expect(criteria.getByRole('radio', { name: '0.25 miles' })).toBeAttached();
    for (const text of ['Any', '0.25', '0.5', '1', 'Custom']) expect((await criteria.getByText(text, { exact: true }).first().boundingBox())!.height).toBeLessThan(56); // each on one line (a row is 44 px; two lines would be over 60)
    await expect(criteria.getByText('miles', { exact: true }).first()).toBeVisible();
    await closeCriteria(page, isMobile);
    const list = await openMatches(page, isMobile);
    await expect(list).toContainText('Station within 1 mile');
    await expect(list).toContainText('Work within 3.1 miles');
    await expect(list).not.toContainText(' km');
    // And back: the same stored value reads as kilometres.
    await page.goto('/settings');
    await page.locator('label', { hasText: 'Metric' }).click();
    await page.goto(`${HOME}&st=1600`);
    await ready(page);
    await goToAreas(page);
    await expect(await openMatches(page, isMobile)).toContainText('Station within 1.6 km');
  });

  test('has no “no figure” line in the map key', async ({ page }) => {
    await page.goto(HOME);
    await ready(page);
    await expect(page.getByText('darker is closer')).toBeVisible();
    await expect(page.getByText('Grey: no figure')).toHaveCount(0);
  });

  test('takes a station distance typed in, and says when it can’t be read', async ({ page, isMobile }) => {
    await page.goto(HOME);
    await ready(page);
    await goToAreas(page);
    const criteria = await openCriteria(page, isMobile);
    await criteria.getByRole('button', { name: /^Station/ }).click();
    await criteria.getByText('Custom', { exact: true }).click();
    const box = criteria.getByLabel('Furthest distance to a station, in km');
    await box.fill('1.2');
    await expect(criteria.getByRole('button', { name: /^Station/ })).toContainText('Within 1.2 km');
    await box.fill('banana');
    await expect(criteria.getByText('Enter a distance between 0.1 and 50 km.')).toBeVisible();
    await box.fill('0.5');
    await expect(criteria.getByRole('button', { name: /^Station/ })).toContainText('Within 500 m');
  });

  test('keeps the layer descriptions behind info buttons, not printed', async ({ page, isMobile }) => {
    await page.goto(HOME);
    await ready(page);
    await openLayers(page, isMobile);
    const layers = isMobile ? page.getByRole('dialog', { name: 'Layers' }) : sidePanel(page);
    await expect(layers.getByText('Environment Agency')).toBeHidden();
    await expect(layers.getByRole('button', { name: /^About / })).toHaveCount(4 + 2);
    const about = layers.getByRole('button', { name: 'About Flood zones 2 and 3' });
    if (isMobile) {
      await about.click();
      await expect(page.getByRole('dialog', { name: 'Flood zones 2 and 3' })).toContainText('Environment Agency');
    } else {
      await about.hover();
      await expect(layers.getByRole('tooltip').filter({ hasText: 'Environment Agency' })).toBeVisible();
    }
  });

  test('shows an icon on each type of home, and the main button stands apart from the choices', async ({ page, isMobile }) => {
    await page.goto(HOME);
    await ready(page);
    await goToAreas(page);
    const criteria = await openCriteria(page, isMobile);
    await criteria.getByRole('button', { name: /^Budget/ }).click();
    const types = criteria.getByRole('group', { name: 'Types of home' });
    for (const name of ['All', 'Detached', 'Semi-detached', 'Terraced', 'Flats']) await expect(types.getByRole('button', { name, exact: true }).locator('svg')).toBeVisible();
    const main = criteria.getByRole('button', { name: /^See .* matching area/ });
    const colour = (el: typeof main) => el.evaluate((node) => getComputedStyle(node).backgroundColor);
    expect(await colour(main)).not.toBe(await colour(types.getByRole('button', { name: 'All' })));
  });

  test('puts a pin down where the map is tapped, then names it after the area', async ({ page, isMobile }) => {
    await page.goto(HOME);
    await ready(page);
    await goToAreas(page);
    const criteria = await openCriteria(page, isMobile);
    await criteria.getByRole('button', { name: /^Places/ }).click();
    await criteria.getByRole('button', { name: 'Or tap the map to drop a pin' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Tap the map to place your pin' })).toBeVisible();
    await tapMiddle(page);
    await expect(page.getByRole('status').filter({ hasText: 'Tap the map to place your pin' })).toBeHidden();
    const back = await openCriteriaAgain(page, isMobile);
    await expect(back.getByText('Pin near Middleton').first()).toBeVisible();
    expect(new URL(page.url()).searchParams.get('pin')).toContain('Pin near Middleton');
  });

  test('cancels placing a pin, and puts nothing down', async ({ page, isMobile }) => {
    await page.goto(HOME);
    await ready(page);
    await goToAreas(page);
    const criteria = await openCriteria(page, isMobile);
    await criteria.getByRole('button', { name: /^Places/ }).click();
    await criteria.getByRole('button', { name: 'Or tap the map to drop a pin' }).click();
    await page.getByRole('status').filter({ hasText: 'Tap the map' }).getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Tap the map' })).toBeHidden();
    expect(new URL(page.url()).searchParams.get('pin')).toBeNull();
  });

  test('has no automatically detectable accessibility problems in the criteria, the list and the question', async ({ page, isMobile }) => {
    await page.goto('/');
    await ready(page);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]); // the first-visit question
    await page.getByRole('dialog', { name: 'What matters most?' }).getByRole('button', { name: 'Show me the map' }).click();
    await goToAreas(page);
    const criteria = await openCriteria(page, isMobile);
    await expect(criteria.getByText('How much each matters')).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await closeCriteria(page, isMobile);
    await openMatches(page, isMobile);
    await expect(page.getByRole('region', { name: 'Matches' }).getByRole('heading', { level: 2 })).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
});

test.describe('property outlines', () => {
  const plotCard = (page: Page) => page.getByRole('region', { name: 'Selected plot' });

  test('shows a plot’s size when it is tapped close in, and says the boundary is indicative', async ({ page }) => {
    await page.goto(HOME);
    await ready(page);
    await zoomToStreet(page);
    await tapMiddle(page);
    await expect(plotCard(page)).toContainText('420 m² (0.10 acres)');
    await expect(plotCard(page)).toContainText('indicative boundary');
    await expect(plotCard(page)).toContainText('not a legal boundary');
    await expect(page.getByRole('region', { name: 'Selected area' }).or(page.getByText('Why this colour?')).first()).toBeVisible(); // the area is picked too
    await plotCard(page).getByRole('button', { name: 'Close plot' }).click();
    await expect(plotCard(page)).toBeHidden();
  });

  test('draws no outlines and offers no plot when zoomed out', async ({ page }) => {
    await page.goto(HOME);
    await ready(page);
    await goToAreas(page);
    await tapMiddle(page);
    await expect(plotCard(page)).toBeHidden();
  });

  test('credits HM Land Registry and Ordnance Survey for the outlines', async ({ page }) => {
    await page.goto(HOME);
    await ready(page);
    await expect(page.getByText('Made-up plot outlines for tests')).toBeAttached();
  });

  test('has no automatically detectable accessibility problems with a plot open', async ({ page }) => {
    await page.goto(HOME);
    await ready(page);
    await zoomToStreet(page);
    await tapMiddle(page);
    await expect(plotCard(page)).toBeVisible();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
});

test.describe('this is my home', () => {
  test('saves a tapped plot in the browser, shows it on My Home, and can forget it', async ({ page }) => {
    const requests = await mockSummary(page);
    await page.goto(HOME);
    await ready(page);
    await zoomToStreet(page);
    await tapMiddle(page);
    const card = page.getByRole('region', { name: 'Selected plot' });
    await card.getByRole('button', { name: 'This is my home' }).click();
    await expect(card.getByRole('status')).toContainText('This is your home');
    const saved = await page.evaluate(() => window.localStorage.getItem('home.v1'));
    expect(JSON.parse(saved!)).toMatchObject({ oa: expect.stringMatching(/^E00\d{6}$/), areaM2: 420 });
    await card.getByRole('link', { name: 'See what’s around it' }).click();
    await expect(page).toHaveURL(/\/my-home$/);
    await expect(page.getByRole('region', { name: 'Your home' })).toContainText('420 m²');
    // The sections are tabs, Summary first; the ones not built yet say so.
    await expect(page.getByRole('tab')).toHaveText(['Summary', 'Prices', 'Safety', 'Schools', 'Property', 'Trackers · soon']);
    await expect(page.getByRole('tab', { name: 'Summary' })).toHaveAttribute('aria-selected', 'true');
    const figures = page.getByRole('list', { name: 'Key figures' });
    await expect(figures).toContainText('£545k');
    await expect(page.getByRole('region', { name: 'Latest nearby sales' })).toContainText('Widmore Road');
    await expect(figures.getByRole('listitem').filter({ hasText: 'Safety' })).toContainText('Higher');
    await expect(figures.getByText('Higher', { exact: true })).toHaveClass(/text-danger/);
    // A key figure opens its tab, with a way back.
    await figures.getByRole('button', { name: /^Prices/ }).click();
    await expect(page.getByRole('tab', { name: 'Prices' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('region', { name: 'Local price trend' })).toContainText('up 1% in the year');
    await expect(page.getByRole('region', { name: 'Recent sales nearby' })).toContainText('Typical price nearby: £545,000, based on 12 sales within 500 m in the last 24 months');
    await page.getByRole('button', { name: 'Back to summary' }).click();
    await expect(page.getByRole('tab', { name: 'Summary' })).toHaveAttribute('aria-selected', 'true');
    for (const [tab, card] of [['Schools', 'Schools nearby'], ['Property', 'Council planning']] as const) {
      await page.getByRole('tab', { name: tab }).click();
      await expect(page.getByRole('region', { name: card })).toContainText('Coming soon');
    }
    // Recorded crime shows the direction, both periods and where the figures come from.
    await page.getByRole('tab', { name: 'Safety' }).click();
    const crimeCard = page.getByRole('region', { name: 'Recorded crime', exact: true });
    await expect(crimeCard).toContainText('Higher than the 12 months before (up 20%)');
    await expect(crimeCard).toContainText('150 per 1,000 residents');
    await expect(crimeCard).toContainText('125 per 1,000 residents');
    await expect(crimeCard).toContainText('your neighbourhood');
    await expect(crimeCard).toContainText('too few recorded crimes to compare fairly');
    // Higher crime is bad, so it reads as red, with an arrow and the word as well.
    await expect(crimeCard.getByText('Higher', { exact: true })).toHaveClass(/text-danger/);
    const types = page.getByRole('region', { name: 'Types of recorded crime' });
    await expect(types.getByRole('listitem')).toHaveCount(3);
    await expect(types.getByRole('listitem').first()).toContainText('Shoplifting');
    await expect(types.getByRole('listitem').first()).toContainText('50%');
    await expect(types.getByRole('listitem').first()).toContainText('Up from 20 the 12 months before');
    await expect(types.getByRole('listitem').nth(1)).toContainText('Down from 25');
    await expect(types.getByRole('listitem').nth(1).getByText('Down', { exact: true })).toHaveClass(/text-success/); // fewer is good
    await expect(types.getByRole('listitem').nth(2)).toContainText('Too few to call a change');
    // Only the area code is sent: not the address, the place or where the home is.
    expect(requests.length).toBe(1);
    expect([...requests[0]!.searchParams.keys()]).toEqual(['oa']);
    expect(requests[0]!.searchParams.get('oa')).toMatch(/^E00\d{6}$/);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.reload();
    await expect(page.getByRole('region', { name: 'Your home' })).toBeVisible();
    await page.getByRole('button', { name: 'Forget this home' }).click();
    await expect(page.getByText('choose “This is my home”')).toBeVisible();
    expect(await page.evaluate(() => window.localStorage.getItem('home.v1'))).toBeNull();
  });

  test('keeps a marker on the map for the saved home, and tapping it opens the home again', async ({ page }) => {
    await page.goto(HOME);
    await ready(page);
    await zoomToStreet(page);
    await tapMiddle(page);
    const card = page.getByRole('region', { name: 'Selected plot' });
    await card.getByRole('button', { name: 'This is my home' }).click();
    // Escape puts the plot and the area away, so on a phone the sheet isn't covering the marker.
    await page.locator('canvas').focus();
    await page.keyboard.press('Escape');
    await expect(card).toBeHidden();
    // Out to where no outlines are drawn: the marker is still there to tap.
    await page.locator('canvas').focus();
    for (let i = 0; i < 4; i++) {
      await page.keyboard.press('-');
      await page.waitForTimeout(600);
    }
    await page.waitForTimeout(1200);
    await tapMiddle(page);
    await expect(card.getByRole('status')).toContainText('This is your home');
    await expect(card).toContainText('420 m²');
    // The area panel follows the home too: once the map has come in close it shows the home's own area, not the wide one.
    await expect(page.getByText('Why this colour?').first()).toBeVisible();
    await expect(page.getByText('Near High Street').first()).toBeVisible();
  });

  test('stops offering to save a plot once the browser holds as many homes as the plan allows', async ({ page }) => {
    await page.goto(HOME);
    await ready(page);
    await zoomToStreet(page);
    await tapMiddle(page);
    const card = page.getByRole('region', { name: 'Selected plot' });
    await card.getByRole('button', { name: 'This is my home' }).click();
    // Another plot: the neighbour to the right.
    await page.locator('canvas').focus();
    await page.keyboard.press('Escape');
    await expect(card).toBeHidden();
    await page.waitForTimeout(800); // the map settles once the panel has gone
    const box = (await page.locator('canvas').boundingBox())!;
    await page.mouse.click(box.x + box.width / 2 + 190, box.y + box.height / 2);
    await expect(card).toContainText('indicative boundary');
    await expect(card.getByRole('button', { name: 'This is my home' })).toHaveCount(0);
  });

  test('says so plainly when there is not enough recorded crime for a trend', async ({ page }) => {
    await mockSummary(page, () => ({ status: 200, body: { ...SUMMARY, crime: { months: 12, trend: null } } }));
    await page.addInitScript(() => window.localStorage.setItem('home.v1', JSON.stringify({ oa: 'E00000001', lat: 51.3, lng: 0 })));
    await page.goto('/my-home');
    await expect(page.getByRole('list', { name: 'Key figures' }).getByRole('listitem').filter({ hasText: 'Safety' })).toContainText('Not enough');
    await page.getByRole('tab', { name: 'Safety' }).click();
    await expect(page.getByRole('region', { name: 'Recorded crime', exact: true })).toContainText('Not enough recorded crime to show a trend');
  });

  test('says the police force supplies no data, rather than that there is too little crime', async ({ page }) => {
    await mockSummary(page, () => ({ status: 200, body: { ...SUMMARY, crime: { months: 12, noForceData: true, trend: null } } }));
    await page.addInitScript(() => window.localStorage.setItem('home.v1', JSON.stringify({ oa: 'E00000001', lat: 51.3, lng: 0 })));
    await page.goto('/my-home');
    const safety = page.getByRole('list', { name: 'Key figures' }).getByRole('listitem').filter({ hasText: 'Safety' });
    await expect(safety).toContainText('No data');
    await expect(safety).toContainText('The police force here doesn’t supply crime data');
    await page.getByRole('tab', { name: 'Safety' }).click();
    const card = page.getByRole('region', { name: 'Recorded crime', exact: true });
    await expect(card).toContainText('doesn’t supply street-level crime data');
    await expect(card).not.toContainText('Not enough recorded crime');
  });

  test.describe('new since your last visit', () => {
    const OLD = { oa: 'E00000001', snapshot: { visited: '2026-11-01', latestSale: '2026-09-04', priceMonth: '2026-08', crimeMonth: '2026-08', crimeDirection: 'lower' } };

    test('says nothing on a first visit, then remembers it for the next', async ({ page }) => {
      await mockSummary(page);
      await page.addInitScript(() => window.localStorage.setItem('home.v1', JSON.stringify({ oa: 'E00000001', lat: 51.3, lng: 0 })));
      await page.goto('/my-home');
      await expect(page.getByRole('list', { name: 'Key figures' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'New since your last visit' })).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => window.localStorage.getItem('home.visit.v1'))).toContain('"latestSale":"2026-09-18"');
      await page.reload();
      const card = page.getByRole('region', { name: 'New since your last visit' });
      await expect(card).toContainText('Nothing new since then');
    });

    test('lists what is new and opens the tab it is on, and keeps it while you move around', async ({ page }) => {
      await mockSummary(page);
      await page.addInitScript((old) => {
        window.localStorage.setItem('home.v1', JSON.stringify({ oa: 'E00000001', lat: 51.3, lng: 0 }));
        if (!window.sessionStorage.getItem('seeded')) {
          window.sessionStorage.setItem('seeded', '1');
          window.localStorage.setItem('home.visit.v1', JSON.stringify(old));
        }
      }, OLD);
      await page.goto('/my-home');
      const card = page.getByRole('region', { name: 'New since your last visit' });
      await expect(card).toContainText('Last looked on 1 Nov 2026');
      await expect(card).toContainText('1 new recorded sale nearby, the latest on 18 Sep 2026');
      await expect(card).toContainText('Council area prices now go up to Sep 2026');
      await expect(card).toContainText('Recorded crime now goes up to Sep 2026');
      await expect(card).toContainText('The crime trend is now higher than the year before, it was lower than');
      await card.getByRole('button', { name: /Recorded crime now goes up/ }).click();
      await expect(page.getByRole('region', { name: 'Recorded crime', exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Back to summary' }).click();
      await expect(page.getByRole('region', { name: 'New since your last visit' })).toContainText('1 new recorded sale nearby');
    });

    test('starts again when the saved home is a different area', async ({ page }) => {
      await mockSummary(page);
      await page.addInitScript((old) => {
        window.localStorage.setItem('home.v1', JSON.stringify({ oa: 'E00000001', lat: 51.3, lng: 0 }));
        window.localStorage.setItem('home.visit.v1', JSON.stringify({ ...old, oa: 'E00000002' }));
      }, OLD);
      await page.goto('/my-home');
      await expect(page.getByRole('list', { name: 'Key figures' })).toBeVisible();
      await expect(page.getByRole('region', { name: 'New since your last visit' })).toHaveCount(0);
    });
  });

  test('says so when there are too few sales for a typical price', async ({ page }) => {
    await mockSummary(page, () => ({ status: 200, body: { ...SUMMARY, sales: { ...SUMMARY.sales, total: 3, median: null } } }));
    await page.addInitScript(() => window.localStorage.setItem('home.v1', JSON.stringify({ oa: 'E00000001', lat: 51.3, lng: 0 })));
    await page.goto('/my-home');
    await page.getByRole('tab', { name: 'Prices' }).click();
    const sales = page.getByRole('region', { name: 'Recent sales nearby' });
    await expect(sales).toContainText('Only 3 recorded sales within 500 m');
    await expect(sales).not.toContainText('Typical price');
  });

  test('offers another go when the figures could not be loaded', async ({ page }) => {
    await mockSummary(page, (attempt) => (attempt === 1 ? { status: 503, body: { error: 'unavailable' } } : { status: 200, body: SUMMARY }));
    await page.addInitScript(() => window.localStorage.setItem('home.v1', JSON.stringify({ oa: 'E00000001', lat: 51.3, lng: 0 })));
    await page.goto('/my-home');
    await expect(page.getByText('We couldn’t load the figures just now')).toBeVisible();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByRole('list', { name: 'Key figures' })).toContainText('£545k');
  });

  test('the summary route turns away anything that is not an Output Area code', async ({ request }) => {
    for (const oa of ['', 'nope', 'E01000001', "E00000001'; drop table x"]) {
      const response = await request.get(`/api/home/summary?oa=${encodeURIComponent(oa)}`);
      expect(response.status(), oa).toBe(400);
    }
  });

  test('ignores a damaged saved home', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('home.v1', '{"oa":"nope"}'));
    await page.goto('/my-home');
    await expect(page.getByText('choose “This is my home”')).toBeVisible();
  });
});

test.describe('my home tabs and charts', () => {
  const OPEN = (page: Page) => page.addInitScript(() => window.localStorage.setItem('home.v1', JSON.stringify({ oa: 'E00000001', lat: 51.3, lng: 0, name: 'Testville', areaM2: 420, plotId: 1 })));

  test('moves between tabs with the arrow keys', async ({ page }) => {
    await mockSummary(page);
    await OPEN(page);
    await page.goto('/my-home');
    await page.getByRole('tab', { name: 'Summary' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Prices' })).toBeFocused();
    await expect(page.getByRole('tab', { name: 'Prices' })).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('End');
    await expect(page.getByRole('tab', { name: /Trackers/ })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('region', { name: 'Home trackers' })).toContainText('Planned');
  });

  test('"See all nearby sales" on the summary opens the Prices tab with the list showing', async ({ page }) => {
    await mockSummary(page);
    await OPEN(page);
    await page.goto('/my-home');
    await page.getByRole('button', { name: 'See all nearby sales' }).click();
    await expect(page.getByRole('tab', { name: 'Prices' })).toHaveAttribute('aria-selected', 'true');
    const list = page.getByRole('region', { name: 'Nearby sales' });
    await expect(list.getByRole('row')).toHaveCount(5); // the header and four sales
    await expect(list).toContainText('Widmore Road');
    await expect(list).toContainText('Liddon Road');
  });

  test('picking a dot on the sales chart picks that sale in the list, and the list picks it back', async ({ page }) => {
    await mockSummary(page);
    await OPEN(page);
    await page.goto('/my-home');
    await page.getByRole('tab', { name: 'Prices' }).click();
    const card = page.getByRole('region', { name: 'Recent sales nearby' });
    await expect(card).toContainText('4 sales. Tap a dot to see it.');
    const dot = card.locator('svg circle').first();
    await dot.scrollIntoViewIfNeeded();
    const at = (await dot.boundingBox())!;
    await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
    // The list opens by itself, with that sale picked, and the line above the chart gives its figures.
    const picked = card.locator('button[aria-current="true"]');
    await expect(picked).toHaveCount(1);
    await expect(card.getByRole('region', { name: 'Nearby sales' })).toBeVisible();
    await expect(card.locator('[aria-live="polite"]')).toContainText('£');
    // Choosing another row moves the pick.
    const other = card.getByRole('region', { name: 'Nearby sales' }).locator('button[aria-current="false"]').first();
    const text = (await other.textContent())!;
    await other.click();
    await expect(card.locator('button[aria-current="true"]')).toHaveText(text);
  });

  test('the list scrolls to the sale that was picked on the chart', async ({ page }) => {
    const sales = Array.from({ length: 40 }, (_, i) => ({ date: `2026-${String(9 - Math.floor(i / 5)).padStart(2, '0')}-${String(28 - (i % 5)).padStart(2, '0')}`, price: 400000 + i * 5000, type: 'T', street: `ROAD ${i}` }));
    await mockSummary(page, () => ({ status: 200, body: { ...SUMMARY, sales: { ...SUMMARY.sales, total: 40, sales } } }));
    await OPEN(page);
    await page.goto('/my-home');
    await page.getByRole('tab', { name: 'Prices' }).click();
    const card = page.getByRole('region', { name: 'Recent sales nearby' });
    // The keyboard goes to the oldest sale first, which is at the far end of the list.
    await card.getByRole('group', { name: /Each sale of a home/ }).focus();
    await page.keyboard.press('ArrowRight'); // which also opens the list
    const list = card.getByRole('region', { name: 'Nearby sales' });
    const row = list.locator('button[aria-current="true"]');
    await expect(row).toBeVisible();
    await expect(row).toContainText('Road 39');
    const [outer, inner] = [(await list.boundingBox())!, (await row.boundingBox())!];
    expect(inner.y).toBeGreaterThanOrEqual(outer.y);
    expect(inner.y + inner.height).toBeLessThanOrEqual(outer.y + outer.height + 1);
  });

  test('the sales chart can be used with the keyboard', async ({ page }) => {
    await mockSummary(page);
    await OPEN(page);
    await page.goto('/my-home');
    await page.getByRole('tab', { name: 'Prices' }).click();
    const card = page.getByRole('region', { name: 'Recent sales nearby' });
    await card.getByRole('group', { name: /Each sale of a home/ }).focus();
    await page.keyboard.press('ArrowRight'); // the oldest first
    await expect(card.locator('[aria-live="polite"]')).toContainText('£560,000');
    await page.keyboard.press('ArrowRight');
    await expect(card.locator('[aria-live="polite"]')).toContainText('£640,000');
  });

  test('a type of home narrows the chart and the list together', async ({ page }) => {
    await mockSummary(page);
    await OPEN(page);
    await page.goto('/my-home');
    await page.getByRole('tab', { name: 'Prices' }).click();
    const card = page.getByRole('region', { name: 'Recent sales nearby' });
    await card.getByRole('button', { name: 'Semi-detached' }).click();
    await expect(card).toContainText('2 sales. Tap a dot to see it.');
    await expect(card.locator('svg circle')).toHaveCount(2);
    await card.getByRole('button', { name: /See all nearby sales \(2\)/ }).click();
    await expect(card.getByRole('region', { name: 'Nearby sales' }).getByRole('row')).toHaveCount(3);
    await card.getByRole('button', { name: 'Flat', exact: true }).click();
    await expect(card).toContainText('1 sale. Tap a dot to see it.');
  });

  test('the price chart leads into the monthly figures, by pointer and by keyboard', async ({ page }) => {
    await mockSummary(page);
    await OPEN(page);
    await page.goto('/my-home');
    await page.getByRole('tab', { name: 'Prices' }).click();
    const card = page.getByRole('region', { name: 'Local price trend' });
    await expect(card.locator('[aria-live="polite"]')).toContainText('£523,800 average in Sep 2026'); // the latest month to begin with
    await card.getByRole('button', { name: 'See monthly figures' }).click();
    const table = card.getByRole('region', { name: 'Monthly average prices' });
    await expect(table.getByRole('row')).toHaveCount(14); // the header and thirteen months
    await card.getByRole('group', { name: /Average price for all homes/ }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(card.locator('[aria-live="polite"]')).toContainText('Aug 2026');
    await expect(table.locator('button[aria-current="true"]')).toContainText('Aug 2026');
    await table.getByRole('button', { name: /Nov 2025/ }).click();
    await expect(card.locator('[aria-live="polite"]')).toContainText('Nov 2025');
    await card.getByRole('button', { name: 'Detached' }).click();
    await expect(card.locator('[aria-live="polite"]')).toContainText('average in Sep 2026');
  });

  test('the Safety tab compares the area, shows the months, and how crimes were dealt with', async ({ page }) => {
    await mockSummary(page);
    await OPEN(page);
    await page.goto('/my-home');
    await page.getByRole('tab', { name: 'Safety' }).click();
    // Compared with the council area and England, as rates, with the direction in words.
    const trend = page.getByRole('region', { name: 'Recorded crime', exact: true });
    const compared = trend.getByRole('list', { name: 'Recorded crime compared with the council area and England' });
    await expect(compared).toContainText('Your council area');
    await expect(compared).toContainText('100 per 1,000 residents');
    await expect(compared).toContainText('148 per 1,000 residents');
    await expect(trend).toContainText('Higher than your council area');
    await expect(trend).toContainText('About the same as England');
    // The months: the chart leads into the table, and a month with no figures says so.
    const months = page.getByRole('region', { name: 'Crimes month by month' });
    await expect(months.locator('[aria-live="polite"]')).toContainText('recorded in Sep 2026');
    await expect(months).toContainText('One month is missing');
    await months.getByRole('button', { name: 'See monthly figures' }).click();
    const table = months.getByRole('region', { name: 'Recorded crimes by month' });
    await expect(table.getByRole('row')).toHaveCount(25);
    await expect(table.getByRole('row').filter({ hasText: 'Mar 2025' })).toContainText('Not supplied'); // the fifth month after Oct 2024
    await months.getByRole('group', { name: /Recorded crimes for your neighbourhood/ }).focus();
    await page.keyboard.press('ArrowLeft');
    await expect(months.locator('[aria-live="polite"]')).toContainText('Aug 2026');
    await expect(table.locator('button[aria-current="true"]')).toContainText('Aug 2026');
    await table.getByRole('button', { name: /Mar 2025/ }).click();
    await expect(months.locator('[aria-live="polite"]')).toContainText('No figures for Mar 2025');
    // How crimes were dealt with.
    const outcomes = page.getByRole('region', { name: 'How crimes were dealt with' });
    await expect(outcomes.getByRole('listitem')).toHaveCount(2);
    await expect(outcomes).toContainText('No suspect identified');
    await expect(outcomes).toContainText('60%');
    await expect(outcomes).toContainText('50 crimes recorded in your neighbourhood');
  });

  test('leaves out the comparison and the outcomes where there is nothing to show', async ({ page }) => {
    const trend = { ...SUMMARY.crime.trend, compare: { council: null, england: { rate: 148, direction: 'same' } }, outcomes: null };
    await mockSummary(page, () => ({ status: 200, body: { ...SUMMARY, crime: { months: 12, trend } } }));
    await OPEN(page);
    await page.goto('/my-home');
    await page.getByRole('tab', { name: 'Safety' }).click();
    await expect(page.getByRole('region', { name: 'How crimes were dealt with' })).toHaveCount(0);
    const trendCard = page.getByRole('region', { name: 'Recorded crime', exact: true });
    await expect(trendCard.getByRole('list', { name: /compared with the council area/ })).not.toContainText('Your council area');
    await expect(trendCard).toContainText('police force doesn’t supply data');
  });

  test('has no automatically detectable accessibility problems on any tab, with the lists open', async ({ page }) => {
    await mockSummary(page);
    await OPEN(page);
    await page.goto('/my-home');
    await page.getByRole('tab', { name: 'Prices' }).click();
    await page.getByRole('button', { name: 'See monthly figures' }).click();
    await page.getByRole('button', { name: /See all nearby sales/ }).click();
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.getByRole('tab', { name: 'Safety' }).click();
    await page.getByRole('button', { name: 'See monthly figures' }).click();
    expect((await new AxeBuilder({ page }).analyze()).violations, 'Safety').toEqual([]);
    for (const tab of ['Schools', 'Property', 'Trackers']) {
      await page.getByRole('tab', { name: new RegExp(tab) }).click();
      expect((await new AxeBuilder({ page }).analyze()).violations, tab).toEqual([]);
    }
  });
});

test('flips between light and dark from the top bar on a large screen', async ({ page, isMobile }) => {
  test.skip(isMobile, 'the top bar is for large screens; phones use Settings');
  await page.goto(HOME);
  await ready(page);
  const toggle = page.getByRole('switch', { name: 'Dark mode' });
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark');
  await page.goto('/settings');
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked(); // the same choice as in Settings
  await page.getByRole('switch', { name: 'Dark mode' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'light');
});

test('has no top-bar toggle on a phone', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'large screens have it');
  await page.goto(HOME);
  await expect(page.getByRole('switch', { name: 'Dark mode' })).toBeHidden();
});
