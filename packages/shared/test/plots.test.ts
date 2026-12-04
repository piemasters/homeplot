import { describe, expect, it } from 'vitest';
import { acres, areaBand, plotFigures, plotSizeText } from '../src';

describe('plots', () => {
  it('turns square metres into acres', () => {
    expect(acres(4046.8564224)).toBeCloseTo(1, 6);
    expect(plotSizeText(420)).toBe('420 m² (0.10 acres)');
    expect(plotSizeText(8094)).toBe('8,094 m² (2.0 acres)');
    expect(plotSizeText(60_000)).toBe('60,000 m² (15 acres)');
  });
  it('puts a size in a band, never the exact figure', () => {
    expect(areaBand(150)).toBe('<200');
    expect(areaBand(200)).toBe('200–500');
    expect(areaBand(999)).toBe('500–1,000');
    expect(areaBand(1000)).toBe('1,000–2,000');
    expect(areaBand(90_000)).toBe('5,000+');
  });
  it('reads a plot from its tile, and refuses anything else', () => {
    expect(plotFigures({ inspire_id: 12345, area_m2: 420 })).toEqual({ id: 12345, areaM2: 420 });
    expect(plotFigures({ area_m2: 420 })).toBeNull();
    expect(plotFigures({ inspire_id: 1, area_m2: 0 })).toBeNull();
    expect(plotFigures({})).toBeNull();
  });
});
