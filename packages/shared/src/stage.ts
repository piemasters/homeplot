// The stage switches (§11.3): what differs between the prototype and launch is set here, never forked in code.

export interface Stage {
  appStage: 'prototype' | 'launch';
  /** west, south, east, north. Undefined means all of England. */
  coverageBbox: [number, number, number, number] | undefined;
  /** Where map files are read from, without a trailing slash. Empty if not set. */
  tilesBaseUrl: string;
  pdfMode: 'browser' | 'worker';
  paymentsEnabled: boolean;
  signupMode: 'invite' | 'open';
  rateLimitEnabled: boolean;
  alertsEnabled: boolean;
}

type Env = Readonly<Record<string, string | undefined>>;

function choice<T extends string>(env: Env, name: string, options: readonly [T, ...T[]]): T {
  const value = env[name]?.trim();
  if (!value) return options[0]; // The first option is the cautious, prototype value.
  if (!(options as readonly string[]).includes(value)) throw new Error(`${name} must be ${options.join(' or ')}, not "${value}"`);
  return value as T;
}

const flag = (env: Env, name: string) => choice(env, name, ['false', 'true']) === 'true';

function bbox(env: Env, name: string): Stage['coverageBbox'] {
  const value = env[name]?.trim();
  if (!value) return undefined;
  const parts = value.split(',').map((part) => (part.trim() === '' ? Number.NaN : Number(part)));
  const [west, south, east, north] = parts as [number, number, number, number];
  const valid = parts.length === 4 && parts.every(Number.isFinite) && west < east && south < north &&
    west >= -180 && east <= 180 && south >= -90 && north <= 90;
  if (!valid) throw new Error(`${name} must be west,south,east,north, not "${value}"`);
  return [west, south, east, north];
}

/** Reads and checks the switches. A wrong value stops the build or start, rather than being guessed. */
export function parseStage(env: Env): Stage {
  return {
    appStage: choice(env, 'NEXT_PUBLIC_APP_STAGE', ['prototype', 'launch']),
    coverageBbox: bbox(env, 'NEXT_PUBLIC_COVERAGE_BBOX'),
    tilesBaseUrl: (env.NEXT_PUBLIC_TILES_BASE_URL ?? '').trim().replace(/\/+$/, ''),
    pdfMode: choice(env, 'PDF_MODE', ['browser', 'worker']),
    paymentsEnabled: flag(env, 'PAYMENTS_ENABLED'),
    signupMode: choice(env, 'SIGNUP_MODE', ['invite', 'open']),
    rateLimitEnabled: flag(env, 'RATE_LIMIT_ENABLED'),
    alertsEnabled: flag(env, 'ALERTS_ENABLED'),
  };
}
