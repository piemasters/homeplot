'use client';

import { NO_PERSONAL_DATA, scrubErrorReport } from '@app/shared';
import { monitoring } from '@/lib/config';

// Error reports go to Sentry without cookies, names or addresses. Its code is loaded after the page
// starts, so errors raised before then are held and sent once it's ready.
type Sentry = typeof import('@/lib/sentry-client');

let client: Promise<Sentry> | undefined;
const early: unknown[] = [];
const holdEarly = (event: ErrorEvent | PromiseRejectionEvent) => early.push('reason' in event ? event.reason : event.error);

export function startErrorReporting() {
  if (!monitoring.sentryDsn || client) return client;
  window.addEventListener('error', holdEarly);
  window.addEventListener('unhandledrejection', holdEarly);
  client = import('@/lib/sentry-client').then((sentry) => {
    sentry.init({
      dsn: monitoring.sentryDsn,
      environment: monitoring.environment,
      dataCollection: NO_PERSONAL_DATA,
      maxBreadcrumbs: 0,
      defaultIntegrations: false,
      integrations: [
        sentry.eventFiltersIntegration(),
        sentry.functionToStringIntegration(),
        sentry.globalHandlersIntegration(),
        sentry.dedupeIntegration(),
        sentry.linkedErrorsIntegration(),
        sentry.httpContextIntegration(),
      ],
      beforeSend: (event) => scrubErrorReport(event),
    });
    window.removeEventListener('error', holdEarly);
    window.removeEventListener('unhandledrejection', holdEarly);
    for (const error of early.splice(0)) sentry.captureException(error);
    return sentry;
  });
  return client;
}

/** Reports an error the app caught itself. */
export function reportError(error: unknown) {
  console.error(error);
  void startErrorReporting()?.then((sentry) => sentry.captureException(error)).catch(() => {});
}
