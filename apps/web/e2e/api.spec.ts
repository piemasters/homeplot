import { expect, test } from '@playwright/test';

// Limits are off in the prototype, so requests pass straight through the proxy.
test('answers the health check', async ({ request }) => {
  const response = await request.get('/api/health');
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok' });
  expect(response.headers()['cache-control']).toContain('no-store');
});
