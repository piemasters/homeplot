import { describe, expect, it } from 'vitest';
import { isCovered, parseSearchResponse, searchKind, tidyPostcode } from '../src';

describe('what was typed', () => {
  it.each([
    ['CR0 1AA', 'postcode'], ['cr01aa', 'postcode'], ['  SW1A  2AA ', 'postcode'], ['M1 1AE', 'postcode'], ['EC2R 8AH', 'postcode'],
    ['CR0', 'outcode'], ['sw1a', 'outcode'], ['M1', 'outcode'],
    ['Croydon', 'place'], ['East Croydon station', 'place'], ['', 'place'], ['1234', 'place'],
  ] as const)('%s is a %s', (text, kind) => expect(searchKind(text)).toBe(kind));

  it('tidies postcodes', () => {
    expect(tidyPostcode('cr01aa')).toBe('CR0 1AA');
    expect(tidyPostcode(' sw1a   2aa')).toBe('SW1A 2AA');
  });
});

describe('postcode service answers', () => {
  it('reads a postcode', () => {
    const body = { status: 200, result: { postcode: 'CR0 1AA', latitude: 51.37, longitude: -0.1, admin_district: 'Croydon' } };
    expect(parseSearchResponse('postcode', body)).toEqual([{ label: 'CR0 1AA, Croydon', lng: -0.1, lat: 51.37 }]);
  });

  it('reads the first district of an outcode', () => {
    const body = { result: { outcode: 'CR0', latitude: 51.37, longitude: -0.1, admin_district: ['Croydon', 'Sutton'] } };
    expect(parseSearchResponse('outcode', body)).toEqual([{ label: 'CR0, Croydon', lng: -0.1, lat: 51.37 }]);
  });

  it('reads up to five places', () => {
    const item = (i: number) => ({ name_1: `Place ${i}`, county_unitary: 'Surrey', latitude: 51 + i / 100, longitude: -0.1 });
    const found = parseSearchResponse('place', { result: [0, 1, 2, 3, 4, 5, 6].map(item) });
    expect(found).toHaveLength(5);
    expect(found[0]).toEqual({ label: 'Place 0, Surrey', lng: -0.1, lat: 51 });
  });

  it('gives nothing for a missing, empty or odd answer', () => {
    for (const body of [null, {}, { result: null }, { result: [] }, { result: { postcode: 'X', latitude: 'north', longitude: 1 } }, { result: { postcode: 'X', latitude: 95, longitude: 1 } }]) {
      expect(parseSearchResponse('postcode', body)).toEqual([]);
      expect(parseSearchResponse('place', body)).toEqual([]);
    }
  });
});

describe('the covered box', () => {
  const bounds = [-0.33, 51.13, 0.16, 51.5] as const;
  it('includes places inside it, edges included', () => {
    expect(isCovered({ lng: -0.1, lat: 51.37 }, bounds)).toBe(true);
    expect(isCovered({ lng: -0.33, lat: 51.13 }, bounds)).toBe(true);
  });
  it('leaves out places beyond it', () => {
    expect(isCovered({ lng: -1.9, lat: 52.5 }, bounds)).toBe(false);
    expect(isCovered({ lng: -0.1, lat: 51.6 }, bounds)).toBe(false);
  });
});
