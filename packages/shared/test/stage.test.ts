import { describe, expect, it } from 'vitest';
import { parseStage } from '../src';

describe('stage switches', () => {
  it('defaults to the cautious prototype values', () => {
    expect(parseStage({})).toEqual({
      appStage: 'prototype', coverageBbox: undefined, tilesBaseUrl: '', pdfMode: 'browser',
      paymentsEnabled: false, signupMode: 'invite', rateLimitEnabled: false, alertsEnabled: false,
    });
  });

  it('reads the launch values', () => {
    const stage = parseStage({
      NEXT_PUBLIC_APP_STAGE: 'launch', PDF_MODE: 'worker', PAYMENTS_ENABLED: 'true', SIGNUP_MODE: 'open',
      RATE_LIMIT_ENABLED: 'true', ALERTS_ENABLED: 'true', NEXT_PUBLIC_TILES_BASE_URL: 'https://tiles.example.org//',
      NEXT_PUBLIC_COVERAGE_BBOX: '-0.35, 51.13, 0.17, 51.51',
    });
    expect(stage).toMatchObject({ appStage: 'launch', pdfMode: 'worker', paymentsEnabled: true, signupMode: 'open' });
    expect(stage.tilesBaseUrl).toBe('https://tiles.example.org');
    expect(stage.coverageBbox).toEqual([-0.35, 51.13, 0.17, 51.51]);
  });

  it.each([
    ['PAYMENTS_ENABLED', 'yes'],
    ['PAYMENTS_ENABLED', 'TRUE'],
    ['NEXT_PUBLIC_APP_STAGE', 'production'],
    ['SIGNUP_MODE', 'closed'],
    ['NEXT_PUBLIC_COVERAGE_BBOX', '1,2,3'],
    ['NEXT_PUBLIC_COVERAGE_BBOX', '0.2,51.1,-0.3,51.5'],
    ['NEXT_PUBLIC_COVERAGE_BBOX', '-0.3,,0.2,51.5'],
    ['NEXT_PUBLIC_COVERAGE_BBOX', 'a,b,c,d'],
  ])('refuses %s=%s rather than guessing', (name, value) => {
    expect(() => parseStage({ [name]: value })).toThrow(name);
  });
});
