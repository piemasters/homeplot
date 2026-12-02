import { describe, expect, it } from 'vitest';
import { areaFigures, levelOf, metrics, parseManifest, priceBands, priceBasis, priceColourExpression, priceProperty, TILE_PROPERTY } from '../src';

describe('reading an area from the map file', () => {
  const properties = {
    code: 'E00000001', pop: 312, greenspace: 72, greenspace_region: 40, fz: 3, sw: 1,
    pt: 450, pt_n: 12, pt_l: 'l', pf: 250, pf_n: 99, pf_l: 'o',
  };

  it('uses the property names declared in metrics.yaml', () => {
    expect(TILE_PROPERTY.code).toBe(metrics.tiles.id_property);
    expect(priceProperty('T')).toEqual({ median: 'pt', sales: 'pt_n', level: 'pt_l' });
  });

  it('turns the short properties into figures', () => {
    const figures = areaFigures(properties);
    expect(figures).toMatchObject({ code: 'E00000001', level: 'oa', residents: 312, greenspace: 72, greenspaceRegion: 40, floodZone: 3, surfaceWaterRisk: 1 });
    expect(figures.prices.T).toEqual({ median: 450000, sales: 12, level: 'lsoa' });
    expect(figures.prices.D).toBeNull();
  });

  it('treats anything missing or odd as no figure, never as zero', () => {
    const figures = areaFigures({ code: 'x', greenspace: 'high', fz: 7, sw: null, pt: 450, pt_n: 12, pt_l: '?' });
    expect(figures.level).toBeNull();
    expect(figures.greenspace).toBeNull();
    expect(figures.floodZone).toBeNull();
    expect(figures.surfaceWaterRisk).toBeNull();
    expect(figures.prices.T).toBeNull();
  });

  it('tells the three kinds of area apart by their codes', () => {
    expect([levelOf('E00123456'), levelOf('E01123456'), levelOf('E02123456'), levelOf('E03123456'), levelOf('W00000001')]).toEqual(['oa', 'lsoa', 'msoa', null, null]);
  });

  it('shows the basis of every price, capped at 99', () => {
    expect(priceBasis({ median: 1, sales: 14, level: 'lsoa' })).toBe('based on 14 sales in the neighbourhood');
    expect(priceBasis({ median: 1, sales: 99, level: 'msoa' })).toBe('based on 99+ sales in the wider neighbourhood');
    expect(priceBasis({ median: 1, sales: 1, level: 'oa' })).toBe('based on 1 sale in this area');
  });
});

describe('house-price shading', () => {
  it('has five bands for each type, from cheaper to dearer, on the blue ramp', () => {
    for (const type of ['D', 'S', 'T', 'F'] as const) {
      const bands = priceBands(type);
      expect(bands).toHaveLength(5);
      expect(bands.map((b) => b.colour)).toEqual(metrics.legend.palettes.blue);
      const edges = bands.map((b) => b.min);
      expect(edges).toEqual([...edges].sort((a, b) => a - b));
    }
  });

  it('labels the bands in pounds', () => {
    expect(priceBands('T').map((b) => b.label)).toEqual(['under £450k', '£450k–£650k', '£650k–£900k', '£900k–£1.4m', '£1.4m+']);
  });

  it('colours by the median of its own type, and greys areas with none', () => {
    const [, has, step, noData] = priceColourExpression('T') as [string, unknown, unknown[], string];
    expect(has).toEqual(['has', 'pt']);
    expect(noData).toBe(metrics.legend.no_data);
    expect(step[1]).toEqual(['get', 'pt']);
  });
});

describe('tiles manifest', () => {
  const good = {
    dataVersion: 1,
    areas: { file: 'areas-v1.pmtiles', layers: [{ id: 'msoa', minZoom: 9, maxZoom: 10 }, { id: 'oa', minZoom: 11, maxZoom: 14 }], bounds: [-0.3, 51.2, 0.1, 51.5] },
    basemap: { file: 'basemap-20261201.pmtiles', maxZoom: 15 },
    attribution: ['Source'],
  };

  it('accepts the expected shape', () => expect(parseManifest(good).areas.layers).toHaveLength(2));

  it('rejects a file name that points elsewhere', () => {
    expect(() => parseManifest({ ...good, areas: { ...good.areas, file: 'https://example.org/x.pmtiles' } })).toThrow();
    expect(() => parseManifest({ ...good, basemap: { ...good.basemap, file: '../x.pmtiles' } })).toThrow();
  });

  it('rejects missing or broken parts', () => {
    expect(() => parseManifest(null)).toThrow();
    expect(() => parseManifest({ ...good, attribution: undefined })).toThrow();
    expect(() => parseManifest({ ...good, basemap: undefined })).toThrow();
    expect(() => parseManifest({ ...good, areas: { ...good.areas, layers: [] } })).toThrow();
    expect(() => parseManifest({ ...good, areas: { ...good.areas, layers: [{ id: 'oa', minZoom: 14, maxZoom: 9 }] } })).toThrow();
  });
});
