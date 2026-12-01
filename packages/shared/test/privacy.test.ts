import { describe, expect, it } from 'vitest';
import { cleanProperties, EVENT_PROPERTIES, scrubErrorReport, scrubUrls, stripUrlExtras } from '../src';

const SECRET = 'near=51.3755,-0.0925';

describe('addresses are cut back to the path', () => {
  it.each([
    [`https://site.test/map?${SECRET}`, 'https://site.test/map'],
    [`https://site.test/map#${SECRET}`, 'https://site.test/map'],
    [`/map?${SECRET}&b=1`, '/map'],
    [`Failed to fetch https://site.test/a?${SECRET} while drawing`, 'Failed to fetch https://site.test/a while drawing'],
    [`at load (https://site.test/chunk.js?v=1)`, 'at load (https://site.test/chunk.js)'],
  ])('%s', (input, output) => expect(stripUrlExtras(input)).toBe(output));

  it('leaves ordinary text alone', () => {
    for (const text of ['Is it loaded? Yes #1', 'E00005600', 'map', '']) expect(stripUrlExtras(text)).toBe(text);
  });

  it('reaches every nested value', () => {
    const cleaned = scrubUrls({ a: [{ $current_url: `https://x.test/?${SECRET}` }], n: 5, b: true, empty: null });
    expect(JSON.stringify(cleaned)).not.toContain('51.3755');
    expect(cleaned).toMatchObject({ n: 5, b: true, empty: null });
  });
});

describe('error reports', () => {
  it('drop the visitor and what they sent', () => {
    const report = scrubErrorReport({
      message: `boom at /map?${SECRET}`,
      user: { ip_address: '203.0.113.9' },
      request: { url: `https://x.test/api/health?${SECRET}`, headers: { cookie: 'c=1', 'user-agent': 'test-browser', referer: 'https://other.test/private-page' }, query_string: SECRET, data: 'typed' },
      server_name: 'someones-laptop',
      breadcrumbs: [{ message: 'earlier log line' }],
      exception: { values: [{ value: `failed at /map?${SECRET}` }] },
    });
    expect(report).not.toHaveProperty('user');
    expect(report.request).toEqual({ url: 'https://x.test/api/health', headers: { 'User-Agent': 'test-browser' } });
    const text = JSON.stringify(report);
    for (const secret of ['51.3755', '203.0.113.9', 'c=1', 'typed', 'someones-laptop', 'earlier log line', 'private-page']) expect(text).not.toContain(secret);
  });
});

describe('analytics events', () => {
  it('send only the listed properties', () => {
    const extra = { source: 'map', oa_code: 'E00000001', email: 'a@b.test', lat: 51 };
    expect(cleanProperties('area_opened', extra as never)).toEqual({ source: 'map', oa_code: 'E00000001' });
  });

  it('never list a personal or location detail', () => {
    const names = Object.values(EVENT_PROPERTIES).flatMap((p) => Object.keys(p));
    for (const name of names) expect(name).not.toMatch(/email|name$|address|postcode|^lat$|^lng$|note|label|text/);
  });

  it('give My Home events no location at all', () => {
    for (const [event, properties] of Object.entries(EVENT_PROPERTIES)) {
      if (!/^(home|areas_like|tracker|moving|council)/.test(event)) continue;
      expect(Object.keys(properties).filter((p) => /oa_code|district|location|date/.test(p)), event).toEqual([]);
    }
  });
});
