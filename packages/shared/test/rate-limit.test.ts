import { describe, expect, it, vi } from 'vitest';
import { clientAddress, RATE_RULES, ruleFor, secondsToWait, type Limiter, type RateRule } from '../src';

/** Allows a rule's number of requests for each key, then refuses until `reset`. */
function counting(reset: number): Limiter {
  const used = new Map<string, number>();
  return {
    async limit(rule: RateRule, key: string) {
      const n = (used.get(`${rule.name}:${key}`) ?? 0) + 1;
      used.set(`${rule.name}:${key}`, n);
      return { success: n <= rule.requests, reset };
    },
  };
}

describe('which limit applies', () => {
  it('is standard for ordinary routes and strict for scrapable ones', () => {
    expect(ruleFor('/api/health')).toBe(RATE_RULES.standard);
    expect(ruleFor('/api/search')).toBe(RATE_RULES.standard);
    expect(ruleFor('/api/search/polygon')).toBe(RATE_RULES.strict);
    expect(ruleFor('/api/reports/street/high-street')).toBe(RATE_RULES.strict);
    expect(ruleFor('/api/data-issues')).toBe(RATE_RULES.strict);
    expect(RATE_RULES.strict.requests).toBeLessThan(RATE_RULES.standard.requests);
  });

  it('doesn’t treat a look-alike path as the same route', () => {
    expect(ruleFor('/api/reportsx')).toBe(RATE_RULES.standard);
    expect(ruleFor('/api/webhooksx')).toBe(RATE_RULES.standard);
  });

  it('leaves the payment webhook alone', () => expect(ruleFor('/api/webhooks/stripe')).toBeNull());
});

describe('counting requests', () => {
  it('allows up to the limit, then says how long to wait', async () => {
    const limiter = counting(31_000);
    const send = () => secondsToWait('/api/reports/x', '203.0.113.5', limiter, { now: 1_000 });
    for (let i = 0; i < RATE_RULES.strict.requests; i++) expect(await send()).toBeNull();
    expect(await send()).toBe(30);
  });

  it('counts each visitor separately', async () => {
    const limiter = counting(0);
    for (let i = 0; i <= RATE_RULES.strict.requests; i++) await secondsToWait('/api/reports/x', 'a', limiter);
    expect(await secondsToWait('/api/reports/x', 'b', limiter)).toBeNull();
  });

  it('always asks for at least a second', async () => {
    const refuse: Limiter = { limit: async () => ({ success: false, reset: 0 }) };
    expect(await secondsToWait('/api/health', 'a', refuse, { now: 5_000 })).toBe(1);
  });

  it('allows the request and reports the fault if the limiter is down', async () => {
    const onError = vi.fn();
    const broken: Limiter = { limit: async () => Promise.reject(new Error('down')) };
    expect(await secondsToWait('/api/health', 'a', broken, { onError })).toBeNull();
    expect(onError).toHaveBeenCalledOnce();
  });
});

describe('the visitor’s address', () => {
  const headers = (values: Record<string, string>) => new Headers(values);

  it('prefers the host’s header, which a visitor can’t forge', () => {
    expect(clientAddress(headers({ 'x-nf-client-connection-ip': '198.51.100.1', 'x-forwarded-for': '203.0.113.9' }))).toBe('198.51.100.1');
  });

  it('falls back to the first forwarded address', () => {
    expect(clientAddress(headers({ 'x-forwarded-for': '203.0.113.9, 10.0.0.1' }))).toBe('203.0.113.9');
    expect(clientAddress(headers({}))).toBe('unknown');
  });
});
