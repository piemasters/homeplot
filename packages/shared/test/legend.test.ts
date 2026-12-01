import { describe, expect, it } from 'vitest';
import { bandFor, bands, metrics, parseManifest, scoreColourExpression } from '../src';

describe('legend', () => {
  it('covers 0 to 100 without gaps', () => {
    const all = bands();
    expect(all).toHaveLength(5);
    expect(all[0]!.min).toBe(0);
    expect(all.at(-1)!.max).toBe(100);
    all.slice(1).forEach((band, i) => expect(band.min).toBe(all[i]!.max + 1));
  });

  it('puts boundary scores in the higher band', () => {
    expect(bandFor(34)!.label).toBe('0–34');
    expect(bandFor(35)!.label).toBe('35–49');
    expect(bandFor(80)!.label).toBe('80+');
    expect(bandFor(100)!.label).toBe('80+');
  });

  it('returns nothing for a missing or impossible score', () => {
    for (const score of [null, undefined, -1, 101, Number.NaN]) expect(bandFor(score)).toBeNull();
  });

  it('colours the map with the same bands the labels use', () => {
    const [, has, step, noData] = scoreColourExpression('greenspace') as [string, unknown, unknown[], string];
    expect(has).toEqual(['has', 'greenspace']);
    expect(noData).toBe(metrics.legend.no_data);
    const stops = step.slice(3) as (number | string)[];
    for (let i = 0; i < stops.length; i += 2) expect(bandFor(stops[i] as number)!.colour).toBe(stops[i + 1]);
    expect(step[2]).toBe(bandFor(0)!.colour);
  });

  it('keeps both palettes the same length as the bands', () => {
    for (const colours of Object.values(metrics.legend.palettes)) expect(colours).toHaveLength(metrics.legend.bands.length);
  });
});

describe('tiles manifest', () => {
  const good = {
    dataVersion: 1,
    areas: { file: 'areas-v1.pmtiles', layer: 'areas', minZoom: 10, maxZoom: 14, bounds: [-0.3, 51.2, 0.1, 51.5] },
    attribution: ['Source'],
  };

  it('accepts the expected shape', () => expect(parseManifest(good).dataVersion).toBe(1));

  it('rejects a file name that points elsewhere', () => {
    expect(() => parseManifest({ ...good, areas: { ...good.areas, file: 'https://example.org/x.pmtiles' } })).toThrow();
  });

  it('rejects missing parts', () => {
    expect(() => parseManifest(null)).toThrow();
    expect(() => parseManifest({ ...good, attribution: undefined })).toThrow();
  });
});
