// The parts of Sentry the browser uses. Naming them keeps the download small: no recording of the
// screen, no timing traces and no trail of clicks.
export { captureException, init, dedupeIntegration, eventFiltersIntegration, functionToStringIntegration, globalHandlersIntegration, httpContextIntegration, linkedErrorsIntegration } from '@sentry/browser';
