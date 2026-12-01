// Request limits for every /api route (§4). The counting is done by a limiter passed in, so the rules are testable.

export interface RateRule {
  name: string;
  requests: number;
  windowSeconds: number;
}

/** Stricter limits where data could be scraped (§4). DRAFT values: review before limits are switched on. */
export const RATE_RULES = {
  standard: { name: 'standard', requests: 120, windowSeconds: 60 },
  strict: { name: 'strict', requests: 20, windowSeconds: 60 },
} as const satisfies Record<string, RateRule>;

/** Report, polygon-search and data-issue routes (§4, §7). */
const STRICT_PATHS = ['/api/reports', '/api/search/polygon', '/api/data-issues'];

/** Not limited by address: Stripe's signed webhook (§7). */
const EXEMPT_PATHS = ['/api/webhooks'];

const within = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

export function ruleFor(path: string): RateRule | null {
  if (EXEMPT_PATHS.some((p) => within(path, p))) return null;
  return STRICT_PATHS.some((p) => within(path, p)) ? RATE_RULES.strict : RATE_RULES.standard;
}

/** The visitor's address as the host reports it. Netlify's header comes first because visitors can't set it. */
export function clientAddress(headers: { get(name: string): string | null }): string {
  return (
    headers.get('x-nf-client-connection-ip') ||
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    'unknown'
  );
}

export interface Limiter {
  /** Counts one request. `reset` is when the limit next frees up, in milliseconds since 1970. */
  limit(rule: RateRule, key: string): Promise<{ success: boolean; reset: number }>;
}

/**
 * How many seconds to wait if the request is over its limit, otherwise null.
 * If the limiter can't be reached the request is allowed: the site stays up, and the error is reported.
 */
export async function secondsToWait(
  path: string,
  key: string,
  limiter: Limiter,
  { now = Date.now(), onError = (error: unknown) => console.error(error) } = {},
): Promise<number | null> {
  const rule = ruleFor(path);
  if (!rule) return null;
  try {
    const { success, reset } = await limiter.limit(rule, key);
    return success ? null : Math.max(1, Math.ceil((reset - now) / 1000));
  } catch (error) {
    onError(error);
    return null;
  }
}
