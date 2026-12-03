import { describe, expect, it } from 'vitest';
import { formatArea, formatDistanceKm, formatDistanceM, NEAR_CHOICES, nearestChoice, RADIUS_CHOICES, STATION_CHOICES } from '../src';

describe('distances in metric', () => {
  it.each([[400, '400 m'], [405, '410 m'], [800, '800 m'], [1000, '1 km'], [1600, '1.6 km'], [3200, '3.2 km'], [3219, '3.2 km']] as const)('%s m is %s', (m, text) => expect(formatDistanceM(m, 'metric')).toBe(text));
  it('shows kilometres', () => expect(formatDistanceKm(5, 'metric')).toBe('5 km'));
});

describe('distances in imperial', () => {
  it.each([
    [1600, '1 mile'], [1609, '1 mile'], [800, '0.5 miles'], [805, '0.5 miles'], [400, '0.25 miles'], [3200, '2 miles'], [4830, '3 miles'], [8050, '5 miles'],
    [5000, '3.1 miles'], [3000, '1.9 miles'], [60, '200 ft'],
  ] as const)('%s m is %s', (m, text) => expect(formatDistanceM(m, 'imperial')).toBe(text));
  it('never shows a long decimal', () => {
    for (let m = 50; m <= 40_000; m += 137) expect(formatDistanceM(m, 'imperial')).toMatch(/^(\d+(\.\d{1,2})?) (miles?|ft)$/);
  });
  it('1.6 km is 1 mile, not 0.994', () => expect(formatDistanceKm(1.6, 'imperial')).toBe('1 mile'));
});

describe('plot sizes', () => {
  it('shows square metres or square feet, and acres', () => {
    expect(formatArea(420, 'metric')).toBe('420 m² (0.10 acres)');
    expect(formatArea(420, 'imperial')).toBe('4,520 sq ft (0.10 acres)');
    expect(formatArea(60, 'imperial')).toBe('646 sq ft (0.01 acres)');
  });
});

describe('the choices offered', () => {
  it('are whole quarter-mile steps in imperial', () => {
    expect(STATION_CHOICES.imperial.map((m) => formatDistanceM(m, 'imperial'))).toEqual(['0.25 miles', '0.5 miles', '1 mile']);
    expect(NEAR_CHOICES.imperial.map((km) => formatDistanceKm(km, 'imperial'))).toEqual(['0.5 miles', '1 mile', '2 miles', '3 miles', '5 miles', '10 miles', '15 miles']);
    expect(RADIUS_CHOICES.imperial.map((km) => formatDistanceKm(km, 'imperial'))).toEqual(['1 mile', '2 miles', '3 miles', '5 miles', '10 miles']);
  });
  it('treat a stored value as the nearest choice when it is close, so toggling picks a sensible value', () => {
    expect(nearestChoice(STATION_CHOICES.imperial, 1600)).toBe(1609);
    expect(nearestChoice(NEAR_CHOICES.imperial, 5)).toBe(4.83);
    expect(nearestChoice(NEAR_CHOICES.metric, 4.83)).toBe(5);
    expect(nearestChoice(STATION_CHOICES.imperial, 3200)).toBe(3200); // nothing close: kept as it is
  });
});
