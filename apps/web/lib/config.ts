import { parseStage } from '@app/shared';

// The one place the app reads its stage switches (§11.3). Each public name is written out in full,
// because Next.js only puts a value into browser code where it sees the exact name.
// Switches without the NEXT_PUBLIC_ prefix are only set on the server.
export const stage = parseStage({
  NEXT_PUBLIC_APP_STAGE: process.env.NEXT_PUBLIC_APP_STAGE,
  NEXT_PUBLIC_COVERAGE_BBOX: process.env.NEXT_PUBLIC_COVERAGE_BBOX,
  NEXT_PUBLIC_TILES_BASE_URL: process.env.NEXT_PUBLIC_TILES_BASE_URL,
  PDF_MODE: process.env.PDF_MODE,
  PAYMENTS_ENABLED: process.env.PAYMENTS_ENABLED,
  SIGNUP_MODE: process.env.SIGNUP_MODE,
  RATE_LIMIT_ENABLED: process.env.RATE_LIMIT_ENABLED,
  ALERTS_ENABLED: process.env.ALERTS_ENABLED,
});

// Error reports and analytics. Both stay off on a developer's computer unless asked for, so local work
// doesn't mix with real data. Analytics is only collected from the live site, and only after consent.
const context = process.env.NEXT_PUBLIC_DEPLOY_CONTEXT || 'local';
const local = process.env.NEXT_PUBLIC_MONITORING_LOCAL === 'true';
const sentryDsn = process.env.NEXT_PUBLIC_SENTRY_DSN || '';
const posthogKey = process.env.NEXT_PUBLIC_POSTHOG_KEY || '';
const posthogHost = process.env.NEXT_PUBLIC_POSTHOG_HOST || '';

export const monitoring = {
  environment: context,
  sentryDsn: context !== 'local' || local ? sentryDsn : '',
  analytics: posthogKey && posthogHost && (context === 'production' || local) ? { key: posthogKey, host: posthogHost, testing: local } : null,
} as const;

// Accounts (Supabase Auth). The publishable key is made to be public: row-level security protects the data.
export const accounts = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL || '',
  key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || '',
} as const;
