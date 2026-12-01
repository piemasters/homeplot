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
    env: { NEXT_PUBLIC_TILES_BASE_URL: '/tiles/fixtures' },
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
