import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import type { Limiter, RateRule } from '@app/shared';

/** Counts requests in Upstash Redis. Server only. */
export function upstashLimiter(): Limiter {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) throw new Error('RATE_LIMIT_ENABLED is true, but the Upstash settings are missing');
  const redis = new Redis({ url, token });
  const byRule = new Map<string, Ratelimit>();
  return {
    async limit(rule: RateRule, key: string) {
      let limiter = byRule.get(rule.name);
      if (!limiter) {
        limiter = new Ratelimit({
          redis,
          prefix: `rate:${rule.name}`,
          limiter: Ratelimit.slidingWindow(rule.requests, `${rule.windowSeconds} s`),
          analytics: false,
        });
        byRule.set(rule.name, limiter);
      }
      const { success, reset } = await limiter.limit(key);
      return { success, reset };
    },
  };
}
