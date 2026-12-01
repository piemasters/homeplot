import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { catchOutside } from './outside';

const EMAIL = 'invited@example.test';
const USER = { id: '00000000-0000-4000-8000-000000000001', aud: 'authenticated', role: 'authenticated', email: EMAIL };

/** Stands in for the account service: only invited@example.test is invited, and its code is 123456. */
async function accountService(page: Page) {
  const requests: { path: string; body: Record<string, unknown> }[] = [];
  await page.context().route('https://accounts.test/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'X-Supabase-Api-Version', 'X-Supabase-Api-Version': '2024-01-01' };
    const reply = (status: number, json: unknown) => route.fulfill({ status, json, headers });
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { ...headers, 'Access-Control-Allow-Headers': '*' } });
    const body = (request.postDataJSON() ?? {}) as Record<string, unknown>;
    requests.push({ path, body });
    if (path.endsWith('/otp')) {
      return body.email === EMAIL ? reply(200, {}) : reply(422, { code: 'otp_disabled', message: 'Signups not allowed for otp' });
    }
    if (path.endsWith('/verify')) {
      if (body.token !== '123456') return reply(403, { code: 'otp_expired', message: 'Token has expired or is invalid' });
      const expires = Math.floor(Date.now() / 1000) + 3600;
      const token = ['{"alg":"HS256"}', JSON.stringify({ sub: USER.id, exp: expires }), 'x'].map((part) => Buffer.from(part).toString('base64url')).join('.');
      return reply(200, { access_token: token, token_type: 'bearer', expires_in: 3600, expires_at: expires, refresh_token: 'test', user: USER });
    }
    if (path.endsWith('/logout')) return route.fulfill({ status: 204, headers });
    return reply(404, {});
  });
  return requests;
}

const askForCode = async (page: Page, email: string) => {
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Email me a code' }).click();
};
const enterCode = async (page: Page, code: string) => {
  await page.getByLabel('Code').fill(code);
  await page.getByRole('button', { name: 'Sign in' }).click();
};

test('signs in with an emailed code, stays signed in, and signs out', async ({ page }) => {
  await catchOutside(page);
  const requests = await accountService(page);
  await page.goto('/');
  await page.getByRole('link', { name: 'Sign in' }).click();
  await askForCode(page, EMAIL);
  await expect(page.getByRole('status')).toContainText(EMAIL);
  expect(requests[0]!.body).toMatchObject({ email: EMAIL, create_user: false });

  await enterCode(page, '000000');
  await expect(page.getByRole('alert').filter({ hasText: 'code didn’t work' })).toBeVisible();
  await enterCode(page, '123 456');
  await expect(page.getByRole('status')).toHaveText(`Signed in as ${EMAIL}.`);

  await page.reload();
  await expect(page.getByRole('status')).toHaveText(`Signed in as ${EMAIL}.`);
  await page.getByRole('link', { name: 'Back to the map' }).click();
  await page.getByRole('link', { name: 'Account' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByLabel('Email address')).toBeVisible();
  await page.getByRole('link', { name: 'Back to the map' }).click();
  await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

test('answers the same way for an address that isn’t invited', async ({ page }) => {
  await accountService(page);
  await page.goto('/sign-in');
  await askForCode(page, 'stranger@example.test');
  await expect(page.getByRole('status')).toContainText('If that address has been invited');
  await expect(page.getByLabel('Code')).toBeVisible();
});

test('counts a sign-in without the email address, only with consent', async ({ page }) => {
  const sent = await catchOutside(page);
  await accountService(page);
  await page.goto('/privacy');
  await page.getByRole('button', { name: 'Allow analytics' }).click();
  await page.goto('/sign-in');
  await askForCode(page, EMAIL);
  await enterCode(page, '123456');
  const analytics = () => sent.filter((s) => s.host === 'analytics').map((s) => s.body).join('\n');
  await expect.poll(analytics, { timeout: 15_000 }).toContain('signed_in');
  expect(analytics()).toContain(USER.id);
  for (const request of sent) expect(request.body + request.url).not.toMatch(/invited(@|%40)example/);
});

test('has no automatically detectable accessibility problems', async ({ page }) => {
  await accountService(page);
  const check = async () => expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.goto('/sign-in');
  await expect(page.getByLabel('Email address')).toBeVisible();
  await check();
  await askForCode(page, EMAIL);
  await enterCode(page, '000000');
  await expect(page.getByRole('alert').filter({ hasText: 'code didn’t work' })).toBeVisible();
  await check();
});
