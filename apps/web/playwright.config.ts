import { defineConfig, devices } from '@playwright/test';

// Runs against a small made-up map file in public/tiles/fixtures, so tests need no outside services.
export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  use: { baseURL: 'http://localhost:3100' },
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'pnpm build && pnpm start --port 3100',
    url: 'http://localhost:3100',
    // Made-up addresses: the tests catch every request to them, so nothing real is sent.
    env: {
      NEXT_PUBLIC_TILES_BASE_URL: '/tiles/fixtures',
      NEXT_PUBLIC_MONITORING_LOCAL: 'true',
      NEXT_PUBLIC_SENTRY_DSN: 'https://public@errors.test/1',
      NEXT_PUBLIC_POSTHOG_KEY: 'phc_test',
      NEXT_PUBLIC_POSTHOG_HOST: 'https://analytics.test',
      NEXT_PUBLIC_SUPABASE_URL: 'https://accounts.test',
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
      SIGNUP_MODE: 'invite',
      CONTEXT: '',
    },
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
