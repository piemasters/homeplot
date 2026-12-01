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
