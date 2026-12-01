import fs from 'node:fs';
import path from 'node:path';
import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';

const root = path.resolve(__dirname, '../..');

// Local settings live in one git-ignored file at the repo root. Only the names allowed here are read,
// so the database, storage and payment secrets in that file never reach the app by accident.
const allowed = /^(NEXT_PUBLIC_\w+|PDF_MODE|PAYMENTS_ENABLED|SIGNUP_MODE|RATE_LIMIT_ENABLED|ALERTS_ENABLED|UPSTASH_REDIS_REST_(URL|TOKEN))$/;
const local = path.join(root, '.env.local');
if (fs.existsSync(local)) {
  for (const line of fs.readFileSync(local, 'utf8').split('\n')) {
    const match = /^(\w+)=(.*)$/.exec(line.trim());
    if (match && allowed.test(match[1]!)) process.env[match[1]!] ??= match[2]!.replace(/^["']|["']$/g, '');
  }
}

const config: NextConfig = {
  transpilePackages: ['@app/shared'],
  // Netlify says whether a build is the live site or a preview.
  env: { NEXT_PUBLIC_DEPLOY_CONTEXT: process.env.CONTEXT || 'local' },
  turbopack: { root },
  outputFileTracingRoot: root,
};

// On Netlify, source maps are sent to Sentry so error reports are readable, then removed from the site.
const uploadSourceMaps = process.env.NETLIFY === 'true' && Boolean(process.env.SENTRY_AUTH_TOKEN);

export default uploadSourceMaps
  ? withSentryConfig(config, {
      org: process.env.SENTRY_ORG,
      project: process.env.SENTRY_PROJECT,
      authToken: process.env.SENTRY_AUTH_TOKEN,
      sourcemaps: { deleteSourcemapsAfterUpload: true },
      telemetry: false,
      silent: false,
    })
  : config;
