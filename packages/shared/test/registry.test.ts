import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { allows, entitlementsFor, FEATURES, limitOf, PLANS, upgradePrompt, type FeatureId, type PlanId } from '../src';
import { planValues, validate, type Feature, type Plan } from '../src/registry';

const PAID: PlanId[] = ['find_starter', 'find_premium', 'home_starter', 'home_premium', 'bundle_starter', 'bundle_premium'];

describe('the real registry', () => {
  it('follows every rule', () => expect(validate(FEATURES, PLANS)).toEqual([]));

  // The tables in §9.1, written out: [free, Find Starter, Find Premium, My Home Starter, My Home Premium].
  const O = false;
  const X = true;
  const expected: Record<FeatureId, (boolean | number)[]> = {
    area_map: [X, X, X, X, X],
    match_engine: [X, X, X, X, X],
    map_layers: [X, X, X, X, X],
    ranked_list: [X, X, X, X, X],
    near_places: [3, 3, 3, 3, 3],
    compare_within: [X, X, X, X, X],
    starting_profiles: [X, X, X, X, X],
    shortlist: [X, X, X, X, X],
    plot_boundaries: [X, X, X, X, X],
    area_panel: [X, X, X, X, X],
    summary_reports: [X, X, X, X, X],
    price_layers: [O, X, X, O, O],
    planning_layer: [O, O, X, O, O],
    full_reports: [O, X, X, O, O],
    pdf_reports: [0, 5, 30, 0, 0],
    saved_searches: [0, 5, 25, 0, 0],
    search_alerts: [O, O, X, O, O],
    polygon_search: [O, X, X, O, O],
    compare_areas: [0, 2, 4, 0, 0],
    export_csv: [O, O, X, O, O],
    early_access: [O, O, X, O, O],
    plain_english_search: [0, 30, 100, 0, 0],
    moving_plan_local: [1, 1, 1, 1, 1],
    moving_plans: [0, 1, 3, 0, 0],
    home_local_save: [1, 1, 1, 1, 1],
    home_dashboard: [X, X, X, X, X],
    home_relationship: [X, X, X, X, X],
    home_whats_new: [X, X, X, X, X],
    home_council_link: [X, X, X, X, X],
    areas_like_mine: [X, X, X, X, X],
    home_extra_cards: [X, X, X, X, X],
    home_trackers_local: [X, X, X, X, X],
    saved_homes: [0, 0, 0, 1, 5],
    home_value_tracker: [O, O, O, X, X],
    home_timeline: [O, O, O, X, X],
    home_digest: [O, O, O, X, X],
    home_inbox: [O, O, O, X, X],
    home_epc: [O, O, O, X, X],
    home_trackers: [0, 0, 0, 10, 50],
    home_alerts: [O, O, O, O, X],
    home_watch_settings: [O, O, O, O, X],
    home_reports: [0, 0, 0, 0, 5],
    home_export_csv: [O, O, O, O, X],
  };
  const columns: PlanId[] = ['free', 'find_starter', 'find_premium', 'home_starter', 'home_premium'];

  it('has a row here for every feature', () => expect(Object.keys(expected).sort()).toEqual(Object.keys(FEATURES).sort()));

  it.each(Object.entries(expected))('gives %s the access in §9.1', (id, row) => {
    const feature = id as FeatureId;
    const empty = FEATURES[feature].type === 'boolean' ? false : 0;
    columns.forEach((plan, i) => expect(planValues(PLANS, plan)[feature] ?? empty, `${id} on ${plan}`).toBe(row[i]));
    // A bundle gets the better of its two plans, at its own tier.
    for (const [bundle, find, home] of [['bundle_starter', 1, 3], ['bundle_premium', 2, 4]] as const) {
      const a = row[find]!;
      const b = row[home]!;
      const better = typeof a === 'number' ? Math.max(a, b as number) : a || b;
      expect(planValues(PLANS, bundle)[feature] ?? empty, `${id} on ${bundle}`).toBe(better);
    }
  });

  it('prices every paid plan, and sells passes only for Find and the bundle', () => {
    for (const id of PAID) {
      const plan = PLANS[id];
      expect(plan.price!.yearly).toBeLessThan(plan.price!.monthly * 12);
      if (plan.product === 'home') expect(plan.passes).toBeUndefined();
      else expect(Object.keys(plan.passes!)).toEqual(['1', '3', '6']);
      for (const key of plan.stripe_lookup_keys!) expect(key.startsWith(`${id}_`)).toBe(true);
    }
  });

  it('gives every paid feature something to say when it is locked', () => {
    const free = planValues(PLANS, 'free');
    for (const [id, f] of Object.entries(FEATURES)) if (!free[id]) expect(f.upgrade_copy, id).toBeTruthy();
  });

  it('uses every live feature, and gates only features that exist', () => {
    const web = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../apps/web');
    const files = ['app', 'components', 'lib'].flatMap((dir) =>
      fs
        .readdirSync(path.join(web, dir), { recursive: true, encoding: 'utf8' })
        .filter((f) => /\.tsx?$/.test(f))
        .map((f) => path.join(web, dir, f)),
    );
    const gate = /(?:feature=|useEntitlement\(|requireFeature\()\s*["']([a-z_]+)["']/g;
    const used = new Set(files.flatMap((file) => [...fs.readFileSync(file, 'utf8').matchAll(gate)].map((m) => m[1]!)));
    for (const id of used) expect(Object.keys(FEATURES), `unknown feature ${id}`).toContain(id);
    for (const [id, f] of Object.entries(FEATURES)) {
      if (f.status === 'live' || f.status === 'beta') expect([...used], `${id} is ${f.status} but never gated`).toContain(id);
    }
  });
});

describe('entitlements', () => {
  const now = new Date('2027-01-15T12:00:00Z');
  const past = new Date('2027-01-01T00:00:00Z');
  const future = new Date('2027-02-01T00:00:00Z');

  it('is the free plan without a subscription', () => {
    const e = entitlementsFor({}, now);
    expect(allows(e, 'match_engine')).toBe(true);
    expect(allows(e, 'full_reports')).toBe(false);
    expect(limitOf(e, 'pdf_reports')).toBe(0);
  });

  it.each([
    ['active', null, 5],
    ['trialing', null, 5],
    ['active', future, 5],
    ['active', past, 0],
    ['past_due', null, 0],
    ['canceled', null, 0],
  ] as const)('a %s subscription ending %s allows %i PDFs', (status, endsAt, pdfs) => {
    const e = entitlementsFor({ subscription: { planId: 'find_starter', status, endsAt } }, now);
    expect(limitOf(e, 'pdf_reports')).toBe(pdfs);
  });

  it('applies overrides until they expire', () => {
    const e = entitlementsFor(
      {
        overrides: [
          { featureId: 'full_reports', value: true, expiresAt: future },
          { featureId: 'pdf_reports', value: 9, expiresAt: past },
          { featureId: 'match_engine', value: false },
        ],
      },
      now,
    );
    expect(allows(e, 'full_reports')).toBe(true);
    expect(limitOf(e, 'pdf_reports')).toBe(0);
    expect(allows(e, 'match_engine')).toBe(false);
  });

  it('describes a locked feature', () => expect(upgradePrompt('pdf_reports').copy).toContain('PDF'));
});

describe('the rules catch mistakes', () => {
  const feature = (change: Partial<Feature> = {}): Feature => ({
    name: 'N', description: 'D', product: 'find', category: 'map', type: 'boolean', cost: 'none', status: 'planned', ...change,
  });
  const paid = (product: Plan['product'], tier: Plan['tier'], change: Partial<Plan> = {}): Plan => ({
    name: 'P', product, tier, requires_account: true, price: { monthly: 1, yearly: 10 }, features: {}, ...change,
  });
  const base = () => ({
    features: { a: feature() } as Record<string, Feature>,
    plans: {
      free: { name: 'Free', tier: 'free', requires_account: false, features: { a: true } },
      fs: paid('find', 'starter'),
      hs: paid('home', 'starter'),
      bs: paid('bundle', 'starter', { inherits: ['fs', 'hs'] }),
    } as Record<string, Plan>,
  });
  type Registry = ReturnType<typeof base>;
  const check = (change: (r: Registry) => void) => {
    const r = base();
    change(r);
    return validate(r.features, r.plans).join('; ');
  };

  it('accepts the small example', () => expect(check(() => {})).toBe(''));

  const mistakes: [string, (r: Registry) => void, RegExp][] = [
    ['a paid-for free feature', (r) => { r.features.a = feature({ cost: 'low' }); }, /cost none/],
    ['an unknown feature', (r) => { r.plans.fs = paid('find', 'starter', { features: { missing: true } }); }, /unknown feature/],
    ['a wrong value type', (r) => { r.plans.fs = paid('find', 'starter', { features: { a: 3 } }); }, /is a boolean/],
    ['a quota without a period', (r) => { r.features.b = feature({ type: 'quota', unit: 'x' }); }, /period/],
    ['a plan setting the other product’s feature', (r) => { r.plans.hs = paid('home', 'starter', { features: { a: true } }); }, /can't set/],
    ['unmatched tiers', (r) => { r.plans.fp = paid('find', 'premium'); }, /same tiers/],
    [
      'a mixed-tier bundle',
      (r) => {
        r.plans.fp = paid('find', 'premium');
        r.plans.hp = paid('home', 'premium');
        r.plans.bs = paid('bundle', 'starter', { inherits: ['fp', 'hs'] });
      },
      /own tier/,
    ],
    ['a live feature in no plan', (r) => { r.features.b = feature({ status: 'live' }); }, /in no plan/],
    ['a My Home pass', (r) => { r.plans.hs = paid('home', 'starter', { passes: { 1: 2 } }); }, /isn't sold as a pass/],
    [
      'circular inheritance',
      (r) => {
        r.plans.fs = paid('find', 'starter', { inherits: ['hs'] });
        r.plans.hs = paid('home', 'starter', { inherits: ['fs'] });
      },
      /circle/,
    ],
  ];

  it.each(mistakes)('rejects %s', (_, change, message) => {
    let result: string;
    try {
      result = check(change);
    } catch (error) {
      result = String(error);
    }
    expect(result).toMatch(message);
  });
});
