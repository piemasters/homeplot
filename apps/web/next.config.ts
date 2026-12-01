import fs from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';

const root = path.resolve(__dirname, '../..');

// Local settings live in one git-ignored file at the repo root. Only the public values are read here.
const local = path.join(root, '.env.local');
if (fs.existsSync(local)) {
  for (const line of fs.readFileSync(local, 'utf8').split('\n')) {
    const match = /^(NEXT_PUBLIC_\w+)=(.*)$/.exec(line.trim());
    if (match) process.env[match[1]!] ??= match[2]!.replace(/^["']|["']$/g, '');
  }
}

const config: NextConfig = {
  transpilePackages: ['@app/shared'],
  turbopack: { root },
  outputFileTracingRoot: root,
};

export default config;
