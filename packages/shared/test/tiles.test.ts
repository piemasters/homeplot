import { describe, expect, it } from 'vitest';
import {
  areaFigures, levelOf, metrics, normaliseTypes, parseManifest, PRICE_KEYS, priceBands, priceBasis, priceColourExpression, priceFor, priceProperty,
  TILE_PROPERTY, typesKey, typesName,
} from '../src';

describe('choices of house types', () => {
  it('has fifteen, one to four types each, named in a fixed order', () => {
    expect(PRICE_KEYS).toHaveLength(15);
    expect(new Set(PRICE_KEYS).size).toBe(15);
    expect(PRICE_KEYS.slice(0, 4)).toEqual(['d', 'f', 's', 't']);
    expect(PRICE_KEYS).toContain('dstf');
    expect(PRICE_KEYS).toContain('ds');
  });

  it('names a choice the same whatever order it was picked in', () => {
    expect(typesKey(['T', 'D'])).toBe('dt');
    expect(typesKey(['F', 'T', 'S', 'D'])).toBe('dstf');
    expect(typesKey(['D', 'D', 'S'])).toBe('ds');
  });

  it('treats nothing chosen as everything', () => {
    expect(normaliseTypes([])).toEqual(['D', 'S', 'T', 'F']);
    expect(normaliseTypes(['F', 'D'])).toEqual(['D', 'F']);
  });

  it('describes a choice in words', () => {
    expect(typesName(['D', 'S', 'T', 'F'])).toBe('all types of home');
    expect(typesName([])).toBe('all types of home');
    expect(typesName(['F'])).toBe('flats');
    expect(typesName(['S', 'D'])).toBe('detached and semi-detached');
    expect(typesName(['T', 'D', 'S'])).toBe('detached, semi-detached and terraced');
  });
});

describe('reading an area from the map file', () => {
  const properties = {
    code: 'E00000001', pop: 312, greenspace: 72, greenspace_region: 40, fz: 3, sw: 1,
    pt: 450, pt_n: 12, pt_l: 'l', pf: 250, pf_n: 99, pf_l: 'o', pdstf: 380, pdstf_n: 60, pdstf_l: 'o',
  };

  it('uses the property names declared in metrics.yaml', () => {
    expect(TILE_PROPERTY.code).toBe(metrics.tiles.id_property);
    expect(priceProperty(['T'])).toEqual({ median: 'pt', sales: 'pt_n', level: 'pt_l' });
    expect(priceProperty(['S', 'D'])).toEqual({ median: 'pds', sales: 'pds_n', level: 'pds_l' });
    expect(priceProperty(['D', 'S', 'T', 'F']).median).toBe('pdstf');
  });

  it('turns the short properties into figures, for any choice of types', () => {
    const figures = areaFigures(properties);
    expect(figures).toMatchObject({ code: 'E00000001', level: 'oa', residents: 312, greenspace: 72, greenspaceRegion: 40, floodZone: 3, surfaceWaterRisk: 1 });
    expect(priceFor(figures, ['T'])).toEqual({ median: 450000, sales: 12, level: 'lsoa' });
    expect(priceFor(figures, ['D', 'S', 'T', 'F'])).toEqual({ median: 380000, sales: 60, level: 'oa' });
    expect(priceFor(figures, ['D'])).toBeNull();
    expect(priceFor(figures, ['D', 'S'])).toBeNull();
  });

  it('treats anything missing or odd as no figure, never as zero', () => {
    const figures = areaFigures({ code: 'x', greenspace: 'high', fz: 7, sw: null, pt: 450, pt_n: 12, pt_l: '?' });
    expect(figures.level).toBeNull();
    expect(figures.greenspace).toBeNull();
    expect(figures.floodZone).toBeNull();
    expect(figures.surfaceWaterRisk).toBeNull();
    expect(priceFor(figures, ['T'])).toBeNull();
  });

  it('tells the three kinds of area apart by their codes', () => {
    expect([levelOf('E00123456'), levelOf('E01123456'), levelOf('E02123456'), levelOf('E03123456'), levelOf('W00000001')]).toEqual(['oa', 'lsoa', 'msoa', null, null]);
  });

  it('shows the basis of every price, capped at 99', () => {
    expect(priceBasis({ median: 1, sales: 14, level: 'lsoa' })).toBe('based on 14 sales in the neighbourhood');
    expect(priceBasis({ median: 1, sales: 99, level: 'msoa' })).toBe('based on 99+ sales in the wider neighbourhood');
    expect(priceBasis({ median: 1, sales: 1, level: 'oa' })).toBe('based on 1 sale in this area');
    expect(priceBasis({ median: 1, sales: 14, level: 'lsoa' }, { place: false })).toBe('based on 14 sales');
  });
});

describe('house-price shading', () => {
  const edges = [0, 450, 650, 900, 1400];

  it('has five bands on the blue ramp, from cheaper to dearer', () => {
    const bands = priceBands(edges);
    expect(bands).toHaveLength(5);
    expect(bands.map((b) => b.colour)).toEqual(metrics.legend.palettes.blue);
  });

  it('labels the bands in pounds', () => {
    expect(priceBands(edges).map((b) => b.label)).toEqual(['under £450k', '£450k–£650k', '£650k–£900k', '£900k–£1.4m', '£1.4m+']);
  });

  it('colours by the median of the chosen types, and greys areas with none', () => {
    const [, has, step, noData] = priceColourExpression(['D', 'S'], edges) as [string, unknown, unknown[], string];
    expect(has).toEqual(['has', 'pds']);
    expect(noData).toBe(metrics.legend.no_data);
    expect(step[1]).toEqual(['get', 'pds']);
  });
});

describe('tiles manifest', () => {
  const good = {
    dataVersion: 1,
    areas: { file: 'areas-v1.pmtiles', layers: [{ id: 'msoa', minZoom: 9, maxZoom: 10 }, { id: 'oa', minZoom: 11, maxZoom: 14 }], bounds: [-0.3, 51.2, 0.1, 51.5] },
    basemap: { file: 'basemap-20261201.pmtiles', maxZoom: 15 },
    shading: { prices: { dstf: [0, 300, 400, 550, 800], t: [0, 250, 350, 500, 750] } },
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

  it('accepts the property outlines when present and rejects them when broken', () => {
    const plots = { file: 'plots-202612.pmtiles', minZoom: 16, maxZoom: 16, attribution: ['Crown copyright'] };
    expect(parseManifest({ ...good, plots }).plots?.file).toBe('plots-202612.pmtiles');
    expect(parseManifest(good).plots).toBeUndefined();
    expect(() => parseManifest({ ...good, plots: { ...plots, file: 'https://example.org/p.pmtiles' } })).toThrow();
    expect(() => parseManifest({ ...good, plots: { ...plots, minZoom: 17 } })).toThrow();
    expect(() => parseManifest({ ...good, plots: { ...plots, attribution: 'x' } })).toThrow();
  });

  it('rejects price bands that are missing, the wrong length, not rising, or for an unknown choice', () => {
    expect(() => parseManifest({ ...good, shading: undefined })).toThrow();
    expect(() => parseManifest({ ...good, shading: { prices: {} } })).toThrow();
    expect(() => parseManifest({ ...good, shading: { prices: { t: [0, 250, 350, 500] } } })).toThrow();
    expect(() => parseManifest({ ...good, shading: { prices: { t: [0, 250, 250, 500, 750] } } })).toThrow();
    expect(() => parseManifest({ ...good, shading: { prices: { t: [100, 250, 350, 500, 750] } } })).toThrow();
    expect(() => parseManifest({ ...good, shading: { prices: { x: [0, 250, 350, 500, 750] } } })).toThrow();
  });
});
