import fs from 'node:fs';
import path from 'node:path';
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
  turbopack: { root },
  outputFileTracingRoot: root,
};

export default config;
