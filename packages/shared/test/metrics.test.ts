import { describe, expect, it } from 'vitest';
import { metrics } from '../src';

const ids: string[] = Object.keys(metrics.metrics);

describe('metrics', () => {
  it('has the six sub-scores of §6.1', () => {
    expect([...ids].sort()).toEqual(['amenities', 'deprivation', 'greenspace', 'safety', 'schools', 'transport']);
  });

  it('describes each one and names its database column', () => {
    for (const [id, m] of Object.entries(metrics.metrics)) {
      expect(Boolean(m.label && m.description), id).toBe(true);
      expect(m.column).toBe(`${id}_pct`);
      expect(m.sources.length, id).toBeGreaterThan(0);
    }
  });

  it('gives every starting profile a weight for every metric', () => {
    const max = metrics.criteria.levels.length - 1;
    for (const [name, profile] of Object.entries(metrics.profiles)) {
      expect(Object.keys(profile.weights).sort(), name).toEqual([...ids].sort());
      const weights: number[] = Object.values(profile.weights);
      expect(weights.every((w) => w >= 0 && w <= max), name).toBe(true);
      expect(weights.some((w) => w > 0), name).toBe(true);
    }
  });

  it('only builds tags from metrics and measures that exist', () => {
    for (const [tag, rule] of Object.entries(metrics.tags)) {
      for (const condition of rule.all) {
        if ('metric' in condition) expect(ids, tag).toContain(condition.metric);
        if ('measure' in condition) expect(Object.keys(metrics.measures), tag).toContain(condition.measure);
      }
    }
  });

  it('never uses a protected characteristic (§6.4)', () => {
    // "Religious Grounds" is a kind of green space in the map data, so the pattern looks for the word "religion".
    expect(JSON.stringify(metrics).toLowerCase()).not.toMatch(/ethnic|religion|country[ _]of[ _]birth|ts021|ts030|ts012/);
  });

  it('orders grades from best to worst, and offers each home relationship the same cards', () => {
    const grades: number[] = Object.values(metrics.overall.grades);
    expect(grades).toEqual([...grades].sort((a, b) => b - a));
    const cards = Object.values(metrics.home.cards).map((list) => [...list].sort().join());
    expect(new Set(cards).size).toBe(1);
  });
});
