import { gunzipSync } from 'node:zlib';
import type { Page } from '@playwright/test';

export interface Sent {
  host: 'analytics' | 'errors';
  url: string;
  body: string;
}

const decode = (raw: Buffer): string => {
  const text = (raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw).toString('utf8');
  if (!text.startsWith('data=')) return text;
  return Buffer.from(decodeURIComponent(text.slice(5)), 'base64').toString('utf8');
};

/** Catches everything the app tries to send to analytics or error reporting, and answers it locally. */
export async function catchOutside(page: Page): Promise<Sent[]> {
  const sent: Sent[] = [];
  await page.context().route(/https:\/\/(analytics|errors)\.test\//, async (route) => {
    const request = route.request();
    const raw = request.postDataBuffer();
    sent.push({ host: request.url().includes('analytics.test') ? 'analytics' : 'errors', url: request.url(), body: raw ? decode(raw) : '' });
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"status":1}', headers: { 'Access-Control-Allow-Origin': '*' } });
  });
  return sent;
}
