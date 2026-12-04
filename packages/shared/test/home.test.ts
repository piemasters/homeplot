import { describe, expect, it } from 'vitest';
import { isOutputAreaCode, parseHome } from '../src';

const good = { oa: 'E00012345', lat: 51.5, lng: -0.1, name: 'Camden', areaM2: 420, plotId: 7 };

describe('saved home', () => {
  it('reads a valid home', () => {
    expect(parseHome(JSON.stringify(good))).toEqual(good);
  });
  it('accepts a home without a plot size or name', () => {
    expect(parseHome(JSON.stringify({ oa: 'E00012345', lat: 1, lng: 2 }))).toEqual({ oa: 'E00012345', lat: 1, lng: 2, name: null, areaM2: null, plotId: null });
  });
  it('rejects anything that is not a home', () => {
    for (const text of [null, '', 'nope', '[]', '"x"', JSON.stringify({ ...good, oa: 'E01000001' }), JSON.stringify({ ...good, oa: '../x' }), JSON.stringify({ ...good, lat: 'a' })]) {
      expect(parseHome(text)).toBeNull();
    }
  });
  it('only accepts Output Area codes', () => {
    expect(isOutputAreaCode('E00012345')).toBe(true);
    expect(isOutputAreaCode('E01012345')).toBe(false);
  });
});
