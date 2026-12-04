import fs from 'node:fs';
import path from 'node:path';
import { withSentryConfig } from '@sentry/nextjs/config';
import type { NextConfig } from 'next';

const root = path.resolve(__dirname, '../..');

// Local settings live in one git-ignored file at the repo root. Only the names allowed here are read,
// so the storage and payment secrets in that file never reach the app by accident. `DATABASE_URL` (the pooled connection, read
// on the server only by `lib/db.ts`) is the one database setting the app needs; the direct one and the secret key stay out.
const allowed = /^(NEXT_PUBLIC_\w+|PDF_MODE|PAYMENTS_ENABLED|SIGNUP_MODE|RATE_LIMIT_ENABLED|ALERTS_ENABLED|UPSTASH_REDIS_REST_(URL|TOKEN)|DATABASE_URL)$/;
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
