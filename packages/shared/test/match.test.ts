import { describe, expect, it } from 'vitest';
import {
  areaFigures, bandFor, criteriaFromParams, criteriaToParams, DEFAULT_CRITERIA, distanceKm, FAIL_STATE, matchArea, matchColourExpression, metrics,
  profileCriteria, qualifies, rank, SCORE_IDS, stateOf, strengths, type AreaFigures, type Criteria, type ScoreId,
} from '../src';

const pair = (england: number | null, region: number | null = england) => ({ england, region });
type Pair = [number | null] | [number | null, number | null];

function area(scores: Partial<Record<ScoreId, Pair>> = {}, change: Partial<AreaFigures> = {}): AreaFigures {
  return {
    code: 'E00000001', level: 'oa', name: 'Somewhere', street: null, residents: 300, lat: 51.4, lng: -0.1, stationM: 600, inConservationArea: false,
    greenspace: null, greenspaceRegion: null, floodZone: 1, surfaceWaterRisk: 0, best: null,
    scores: Object.fromEntries(SCORE_IDS.map((id) => [id, pair(...((scores[id] ?? [50]) as [number | null, number | null]))])) as AreaFigures['scores'],
    prices: { dstf: { median: 450_000, sales: 20, level: 'oa' }, ds: { median: 600_000, sales: 12, level: 'lsoa' }, f: null },
    ...change,
  };
}

const criteria = (change: Partial<Criteria> = {}): Criteria => ({ ...profileCriteria('balanced'), ...change });
const weights = (w: Partial<Record<ScoreId, 0 | 1 | 2 | 3>>) => ({ schools: 0, safety: 0, transport: 0, amenities: 0, greenspace: 0, deprivation: 0, ...w }) as Criteria['weights'];

describe('the match', () => {
  it('is the weighted mean of the scores, over the weights', () => {
    const result = matchArea(area({ schools: [90], safety: [30] }), criteria({ weights: weights({ schools: 3, safety: 1 }) }));
    expect(result.status).toBe('match');
    expect(result.match).toBe(75); // (3 × 90 + 1 × 30) / 4
  });

  it('ignores scores whose weight is off, and uses the region when asked', () => {
    const a = area({ schools: [90, 20], safety: [10, 10] });
    expect(matchArea(a, criteria({ weights: weights({ schools: 2 }) })).match).toBe(90);
    expect(matchArea(a, criteria({ compare: 'region', weights: weights({ schools: 2 }) })).match).toBe(20);
  });

  it('leaves out a score the area has no figure for, and says there is no match when nothing is left', () => {
    const missing = area({ safety: [null], schools: [80] });
    expect(matchArea(missing, criteria({ weights: weights({ schools: 1, safety: 3 }) })).match).toBe(80);
    expect(matchArea(area({ safety: [null] }), criteria({ weights: weights({ safety: 3 }) })).status).toBe('none');
    expect(matchArea(area(), criteria({ weights: weights({}) })).status).toBe('none');
  });

  it('puts each match in the same band the legend uses', () => {
    for (const score of [0, 34, 35, 49, 50, 64, 65, 79, 80, 100]) {
      const result = matchArea(area({ schools: [score] }), criteria({ weights: weights({ schools: 1 }) }));
      expect(stateOf(result)).toBe(result.band! + 1);
      expect(bandFor(result.match)!.min).toBe(metrics.legend.bands[result.band!]);
    }
  });
});

describe('filters', () => {
  const base = criteria({ weights: weights({ schools: 1 }) });
  const withFilters = (filters: Partial<Criteria['filters']>): Criteria => ({ ...base, filters: { pins: [], ...filters } });

  it('fails an area in a flood zone above the one allowed', () => {
    const flooded = area({}, { floodZone: 3 });
    expect(matchArea(flooded, withFilters({ maxFloodZone: 1 })).failures[0]?.kind).toBe('flood');
    expect(matchArea(flooded, withFilters({ maxFloodZone: 3 })).status).toBe('match');
    expect(stateOf(matchArea(flooded, withFilters({ maxFloodZone: 2 })))).toBe(FAIL_STATE);
  });

  it('says "somewhere inside" for a larger area with no best-case figures', () => {
    const result = matchArea(area({}, { floodZone: 2, level: 'lsoa' }), withFilters({ maxFloodZone: 1 }));
    expect(result.failures[0]?.text).toContain('somewhere inside');
  });

  it('reads the best-case figures from the map file for larger areas only', () => {
    const lsoa = areaFigures({ code: 'E01000001', fz: 3, fzb: 1, sw: 2, swb: 0, st: 4000, stb: 300, cv: 1, cvb: 0 });
    expect(lsoa.best).toEqual({ floodZone: 1, surfaceWaterRisk: 0, stationM: 300, inConservationArea: false });
    expect(areaFigures({ code: 'E00000001', fz: 3 }).best).toBeNull();
  });

  it('only greys out a larger area when no part of it could pass', () => {
    // Somewhere inside is in flood zone 3, but another part is in zone 1: it stays coloured, with a note.
    const mixed = area({}, { level: 'lsoa', floodZone: 3, best: { floodZone: 1, surfaceWaterRisk: 0, stationM: 600, inConservationArea: false } });
    const result = matchArea(mixed, withFilters({ maxFloodZone: 1 }));
    expect(result.status).toBe('match');
    expect(result.partial[0]?.text).toContain('somewhere inside');
    // Every part is in zone 3: it fails, and says so.
    const wholly = area({}, { level: 'lsoa', floodZone: 3, best: { floodZone: 3, surfaceWaterRisk: 0, stationM: 600, inConservationArea: false } });
    const failed = matchArea(wholly, withFilters({ maxFloodZone: 1 }));
    expect(failed.status).toBe('fails');
    expect(failed.failures[0]?.text).toContain('everywhere inside');
    // The same for the station and conservation filters.
    const far = area({}, { level: 'msoa', stationM: 5000, inConservationArea: true, best: { floodZone: 1, surfaceWaterRisk: 0, stationM: 400, inConservationArea: false } });
    const near = matchArea(far, withFilters({ maxStationDistanceM: 800, excludeConservationAreas: true }));
    expect(near.status).toBe('match');
    expect(near.partial.map((p) => p.kind)).toEqual(['station', 'conservation']);
    // An Output Area has one figure, so it never has a partial note.
    expect(matchArea(area({}, { floodZone: 3 }), withFilters({ maxFloodZone: 3 })).partial).toEqual([]);
  });

  it('checks surface water, stations and conservation areas', () => {
    expect(matchArea(area({}, { surfaceWaterRisk: 2 }), withFilters({ maxSurfaceWaterRisk: 1 })).failures[0]?.kind).toBe('surface_water');
    expect(matchArea(area({}, { surfaceWaterRisk: 1 }), withFilters({ maxSurfaceWaterRisk: 1 })).status).toBe('match');
    expect(matchArea(area({}, { stationM: 1200 }), withFilters({ maxStationDistanceM: 800 })).failures[0]?.kind).toBe('station');
    expect(matchArea(area({}, { stationM: 800 }), withFilters({ maxStationDistanceM: 800 })).status).toBe('match');
    expect(matchArea(area({}, { inConservationArea: true }), withFilters({ excludeConservationAreas: true })).failures[0]?.kind).toBe('conservation');
    expect(matchArea(area({}, { inConservationArea: true }), withFilters({})).status).toBe('match');
  });

  it('judges the price for the chosen types, and never treats a missing price as passing or as zero', () => {
    const a = area();
    expect(matchArea(a, withFilters({ price: { types: ['D', 'S', 'T', 'F'], max: 500_000 } })).status).toBe('match');
    expect(matchArea(a, withFilters({ price: { types: ['D', 'S'], max: 500_000 } })).failures[0]?.kind).toBe('price');
    expect(matchArea(a, withFilters({ price: { types: ['F'], max: 500_000 } })).failures[0]?.kind).toBe('price_unknown');
    expect(matchArea(a, withFilters({ price: { types: ['D', 'S'], max: 600_000 } })).status).toBe('match');
  });

  it('keeps the middle price inside a range, with either end left open', () => {
    const a = area(); // all types £450,000
    const range = (min?: number, max?: number) => withFilters({ price: { types: ['D', 'S', 'T', 'F'], ...(min !== undefined && { min }), ...(max !== undefined && { max }) } });
    expect(matchArea(a, range(400_000, 500_000)).status).toBe('match');
    expect(matchArea(a, range(500_000, 600_000)).failures[0]?.text).toContain('under your £500,000');
    expect(matchArea(a, range(undefined, 400_000)).failures[0]?.text).toContain('over your £400,000');
    expect(matchArea(a, range(450_000)).status).toBe('match');
    expect(matchArea(a, range(450_001)).status).toBe('fails');
  });

  it('describes flood risk in plain words, with the zone in brackets', () => {
    const result = matchArea(area({}, { floodZone: 3 }), withFilters({ maxFloodZone: 2 }));
    expect(result.failures[0]?.text).toBe('High river or sea flood risk (flood zone 3; you asked for no high risk)');
  });

  it('applies places you care about to Output Areas only, by straight-line distance from the centre', () => {
    const pin = { label: 'Work', lat: 51.4, lng: -0.1, maxKm: 2 };
    expect(matchArea(area({}, { lat: 51.405 }), withFilters({ pins: [pin] })).pins[0]?.within).toBe(true);
    const far = matchArea(area({}, { lat: 51.45 }), withFilters({ pins: [pin] }));
    expect(far.status).toBe('fails');
    expect(far.failures[0]?.kind).toBe('pin');
    expect(matchArea(area({}, { lat: 51.45, level: 'lsoa' }), withFilters({ pins: [pin] })).status).toBe('match');
  });

  it('reports every failure, not just the first', () => {
    const result = matchArea(area({}, { floodZone: 3, stationM: 5000 }), withFilters({ maxFloodZone: 1, maxStationDistanceM: 800 }));
    expect(result.failures.map((f) => f.kind)).toEqual(['flood', 'station']);
  });
});

describe('strongest and weakest', () => {
  it('names up to two of each among the scores that matter, never one in both lists', () => {
    const result = matchArea(area({ schools: [95], safety: [70], transport: [20], amenities: [10], greenspace: [60] }), criteria({ weights: weights({ schools: 1, safety: 1, transport: 1, amenities: 1 }) }));
    expect(strengths(result)).toEqual({ strong: ['schools', 'safety'], weak: ['amenities', 'transport'] });
  });
  it('ignores scores that are off or missing', () => {
    const result = matchArea(area({ schools: [90], safety: [null] }), criteria({ weights: weights({ schools: 1, safety: 3 }) }));
    expect(strengths(result)).toEqual({ strong: ['schools'], weak: [] });
  });
});

describe('the map colour rule', () => {
  it('maps each stored state to its band, nothing for failures (a grey wash is drawn over them), and grey for no figure', () => {
    const rule = matchColourExpression('m') as unknown[];
    expect(rule[0]).toBe('match');
    expect(rule).toContain(metrics.legend.no_data);
    expect(rule).toContain('rgba(0,0,0,0)');
    expect(rule).not.toContain(metrics.legend.fail);
    expect(rule.slice(2, 12)).toEqual([1, metrics.legend.palettes.default[0], 2, metrics.legend.palettes.default[1], 3, metrics.legend.palettes.default[2], 4, metrics.legend.palettes.default[3], 5, metrics.legend.palettes.default[4]]);
  });
});

describe('what counts as a match', () => {
  const only = criteria({ weights: weights({ schools: 1 }) });
  it('drops an area whose match is too low, however it got there', () => {
    const min = metrics.criteria.min_match;
    expect(qualifies(matchArea(area({ schools: [min] }), only))).toBe(true);
    expect(qualifies(matchArea(area({ schools: [min - 1] }), only))).toBe(false);
    // 90 for schools, but very low for the three things that matter most: (1 × 90 + 9 × 2) / 10 = 11
    expect(qualifies(matchArea(area({ schools: [90], safety: [2], transport: [2], amenities: [2] }), criteria({ weights: weights({ schools: 1, safety: 3, transport: 3, amenities: 3 }) })))).toBe(false);
  });
  it('counts every area that passes the filters when nothing is marked as mattering', () => {
    const nothing = criteria({ weights: weights({}), filters: { maxFloodZone: 2, pins: [] } });
    expect(qualifies(matchArea(area({ schools: [1] }), nothing))).toBe(true);
    expect(qualifies(matchArea(area({}, { floodZone: 3 }), nothing))).toBe(false); // still fails a filter
    const items = [3, 1, 2].map((n) => {
      const a = area({}, { code: `E0000000${n}` });
      return { area: a, result: matchArea(a, nothing) };
    });
    expect(rank(items).map((i) => i.area.code)).toEqual(['E00000001', 'E00000002', 'E00000003']);
  });

  it('leaves low matches out of the ranking', () => {
    const items = [{ code: 'E00000001', schools: 90 }, { code: 'E00000002', schools: 5 }].map(({ code, schools }) => {
      const a = area({ schools: [schools] }, { code });
      return { area: a, result: matchArea(a, only) };
    });
    expect(rank(items).map((i) => i.area.code)).toEqual(['E00000001']);
  });
});

describe('ranking', () => {
  it('lists matches best first, leaves out failures and gaps, and breaks ties by code', () => {
    const c = criteria({ weights: weights({ schools: 1 }), filters: { maxFloodZone: 1, pins: [] } });
    const items = [
      { code: 'E00000003', schools: 60 }, { code: 'E00000001', schools: 60 }, { code: 'E00000002', schools: 90 },
    ].map(({ code, schools }) => ({ area: area({ schools: [schools] }, { code }), result: undefined as never }));
    const withResults = items.map((item) => ({ ...item, result: matchArea(item.area, c) }));
    const flooded = { area: area({}, { code: 'E00000009', floodZone: 3 }) };
    const all = [...withResults, { ...flooded, result: matchArea(flooded.area, c) }];
    expect(rank(all).map((i) => i.area.code)).toEqual(['E00000002', 'E00000001', 'E00000003']);
  });
});

describe('criteria in the address bar', () => {
  const full: Criteria = {
    profile: 'custom', compare: 'region', weights: weights({ schools: 3, safety: 2, greenspace: 1 }),
    filters: {
      maxFloodZone: 1, maxSurfaceWaterRisk: 1, price: { types: ['D', 'S'], min: 450_000, max: 550_000 }, maxStationDistanceM: 800, excludeConservationAreas: true,
      pins: [{ label: 'Work, East Croydon', lat: 51.3753, lng: -0.0925, maxKm: 5 }, { label: 'Mum', lat: 51.45, lng: -0.2, maxKm: 3 }],
    },
  };

  it('leaves out anything at its default', () => expect(criteriaToParams(DEFAULT_CRITERIA).toString()).toBe(''));

  it('round-trips every setting', () => {
    const back = criteriaFromParams(criteriaToParams(full));
    expect(back).toEqual(full);
  });

  it('keeps a starting profile as its name, and marks changed weights as custom', () => {
    expect(criteriaToParams(profileCriteria('schools')).toString()).toBe('p=schools');
    expect(criteriaFromParams(new URLSearchParams('p=schools')).profile).toBe('schools');
    const changed = criteriaFromParams(new URLSearchParams('p=schools&w=003000'));
    expect(changed.profile).toBe('custom');
    expect(changed.weights.transport).toBe(3);
  });

  it.each([
    'p=nonsense&w=999999&c=mars&fz=9&sw=-1&pr=xx:abc&st=0&cv=2&pin=a~b~c',
    'w=12&fz=1.5&pr=d:0&pin=51~-0.1~99~Too+far',
    'pin=95~0~2~Off+the+map',
  ])('falls back to the default for broken parameters: %s', (query) => {
    expect(criteriaFromParams(new URLSearchParams(query))).toEqual(DEFAULT_CRITERIA);
  });

  it('reads price ranges in each form, and a single number as an upper limit', () => {
    const read = (pr: string) => criteriaFromParams(new URLSearchParams({ pr })).filters.price;
    expect(read('ds:650000-700000')).toEqual({ types: ['D', 'S'], min: 650_000, max: 700_000 });
    expect(read('t:-700000')).toEqual({ types: ['T'], max: 700_000 });
    expect(read('t:650000-')).toEqual({ types: ['T'], min: 650_000 });
    expect(read('dstf:500000')).toEqual({ types: ['D', 'S', 'T', 'F'], max: 500_000 });
    for (const bad of ['d:-', 'd:700000-650000', 'd:0-0', 'x:1-2', 'd:abc']) expect(read(bad)).toBeUndefined();
  });

  it('keeps at most three places', () => {
    const params = new URLSearchParams();
    for (let i = 0; i < 5; i++) params.append('pin', `51.${i}~-0.1~2~P${i}`);
    expect(criteriaFromParams(params).filters.pins).toHaveLength(3);
  });
});

describe('reading the new figures from the map file', () => {
  it('reads scores, centre, name, station and conservation area', () => {
    const a = areaFigures({
      code: 'E00000001', schools: 80, schools_region: 70, safety: 60, safety_region: 55, transport: 90, transport_region: 85, amenities: 40, amenities_region: 35,
      greenspace: 72, greenspace_region: 40, deprivation: 30, deprivation_region: 20, st: 650, cv: 1, lat: 51.3753, lng: -0.0925, nm: 'Addiscombe', sn: 'Clyde Road',
    });
    expect(a.scores.schools).toEqual({ england: 80, region: 70 });
    expect(a.scores.deprivation.region).toBe(20);
    expect(a).toMatchObject({ stationM: 650, inConservationArea: true, lat: 51.3753, lng: -0.0925, name: 'Addiscombe', street: 'Clyde Road' });
    const none = areaFigures({ code: 'E00000001' });
    expect(none.scores.safety).toEqual({ england: null, region: null });
    expect(none.inConservationArea).toBeNull();
    expect(none.name).toBeNull();
  });
});

describe('distance', () => {
  it('is about 111 km for a degree of latitude, and zero for the same point', () => {
    expect(distanceKm(51, 0, 52, 0)).toBeCloseTo(111.2, 0);
    expect(distanceKm(51.4, -0.1, 51.4, -0.1)).toBe(0);
  });
});

describe('speed (§15.2)', () => {
  // About 10,000 areas are loaded when the map shows the whole preview: Output Areas, neighbourhoods and wider neighbourhoods.
  const loaded = Array.from({ length: 10_000 }, (_, i) =>
    area({ schools: [i % 101], safety: [(i * 7) % 101], transport: [(i * 13) % 101], amenities: [(i * 3) % 101], greenspace: [(i * 11) % 101] }, { code: `E00${String(i).padStart(6, '0')}`, lat: 51.2 + (i % 100) / 500, lng: -0.3 + (i % 70) / 200 }));
  const c: Criteria = { ...profileCriteria('schools'), filters: { maxFloodZone: 2, maxStationDistanceM: 800, pins: [{ label: 'Work', lat: 51.3, lng: -0.1, maxKm: 15 }] } };

  // A shared CI machine can stall for a moment (a cold start, a neighbour's job). The timing that matters is how fast the code can go,
  // so each check warms up once and takes the best of five runs; a real slowdown still shows in every run.
  const best = (work: () => unknown, runs = 5) => {
    work();
    let fastest = Infinity;
    for (let i = 0; i < runs; i++) {
      const start = performance.now();
      work();
      fastest = Math.min(fastest, performance.now() - start);
    }
    return fastest;
  };

  it('scores every loaded area in under 100 ms (criteria change → map recoloured)', () => {
    expect(best(() => loaded.map((a) => stateOf(matchArea(a, c))))).toBeLessThan(100);
    expect(loaded.map((a) => stateOf(matchArea(a, c))).length).toBe(10_000);
  });

  it('scores and ranks the loaded areas in under 200 ms (criteria change → ranked list updated)', () => {
    const work = () => rank(loaded.map((a) => ({ area: a, result: matchArea(a, c) }))).slice(0, 20);
    expect(best(work)).toBeLessThan(200);
    expect(work()).toHaveLength(20);
  });
});
