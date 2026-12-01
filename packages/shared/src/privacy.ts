// Page addresses can carry a visitor's search criteria and saved places (§6.2), so nothing after
// "?" or "#" is ever sent to error reporting or analytics (§14.2).

const URL_WITH_EXTRAS = /((?:https?:\/\/|\/)[^\s"'?#]*)[?#][^\s"')]*/g;

export const stripUrlExtras = (text: string): string => text.replace(URL_WITH_EXTRAS, '$1');

/** A copy of any value with every address in every string cut back to its path. */
export function scrubUrls<T>(value: T): T {
  if (typeof value === 'string') return stripUrlExtras(value) as T;
  if (Array.isArray(value)) return value.map((item) => scrubUrls(item)) as T;
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, scrubUrls(item)])) as T;
  }
  return value;
}

/** Sentry collects visitor details, cookies, headers and more unless each is switched off. */
export const NO_PERSONAL_DATA = {
  userInfo: false,
  cookies: false,
  httpHeaders: { request: { allow: ['user-agent'] }, response: false },
  httpBodies: [] as never[],
  urlQueryParams: false,
  databaseQueryData: false,
  stackFrameVariables: false,
};

interface ErrorReport {
  user?: unknown;
  server_name?: unknown;
  breadcrumbs?: unknown;
  request?: { url?: string; headers?: Record<string, string> };
}

/**
 * Removes who sent a request and what they sent (keeping only the path and browser type), the machine's name
 * and the trail of earlier messages and requests, then cleans every address.
 */
export function scrubErrorReport<T extends ErrorReport>(report: T): T {
  const copy: ErrorReport = { ...report };
  delete copy.user;
  delete copy.server_name;
  delete copy.breadcrumbs;
  if (copy.request) {
    const { url, headers = {} } = copy.request;
    const browser = Object.entries(headers).find(([name]) => name.toLowerCase() === 'user-agent');
    copy.request = { ...(url && { url }), ...(browser && { headers: { 'User-Agent': browser[1] } }) };
  }
  // Only plain data is rewritten; the report object itself keeps its own shape.
  return Object.fromEntries(Object.entries(copy).map(([key, item]) => [key, scrubUrls(item)])) as T;
}
