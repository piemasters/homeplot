import { NO_PERSONAL_DATA, scrubErrorReport } from '@app/shared';
import type { Instrumentation } from 'next';
import { monitoring } from '@/lib/config';

// Errors on the server go to Sentry too, with request details removed.
const enabled = () => Boolean(monitoring.sentryDsn) && process.env.NEXT_RUNTIME === 'nodejs';

export async function register() {
  if (!enabled()) return;
  const Sentry = await import('@sentry/nextjs');
  Sentry.init({
    dsn: monitoring.sentryDsn,
    environment: monitoring.environment,
    dataCollection: NO_PERSONAL_DATA,
    maxBreadcrumbs: 0,
    beforeSend: (event) => scrubErrorReport(event),
  });
}

export const onRequestError: Instrumentation.onRequestError = async (...args) => {
  if (!enabled()) return;
  const Sentry = await import('@sentry/nextjs');
  Sentry.captureRequestError(...args);
  // A serverless function may stop as soon as it has answered, so wait for the report to leave.
  await Sentry.flush(2000);
};
