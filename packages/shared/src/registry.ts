// Rules for the feature and plan registry (§9.2-9.4). Pure code with no imports, so the generator
// script and the app share it.

export type FeatureType = 'boolean' | 'quota' | 'limit';
export type Tier = 'free' | 'starter' | 'premium';
export type Value = boolean | number;

export interface Feature {
  name: string;
  description: string;
  product: 'find' | 'home' | 'shared';
  category: string;
  type: FeatureType;
  unit?: string;
  period?: 'month' | 'year';
  cost: 'none' | 'low' | 'metered';
  status: 'planned' | 'beta' | 'live' | 'retired';
  upgrade_copy?: string;
}

export interface Plan {
  name: string;
  product?: 'find' | 'home' | 'bundle';
  tier: Tier;
  requires_account: boolean;
  inherits?: readonly string[];
  price?: { readonly monthly: number; readonly yearly: number };
  passes?: Readonly<Record<string, number>>;
  stripe_lookup_keys?: readonly string[];
  trial_days?: number;
  features: Readonly<Record<string, Value>>;
}

export type Features = Readonly<Record<string, Feature>>;
export type Plans = Readonly<Record<string, Plan>>;

/** Where two plans set the same feature, the higher value wins: true over false, the larger number (§9.4). */
export function higher(a: Value | undefined, b: Value): Value {
  if (a === undefined) return b;
  if (typeof a === 'number' && typeof b === 'number') return Math.max(a, b);
  return a || b;
}

/** A plan's own features plus everything it inherits. */
export function planValues(plans: Plans, planId: string, seen: readonly string[] = []): Record<string, Value> {
  const plan = plans[planId];
  if (!plan) throw new Error(`unknown plan: ${planId}`);
  if (seen.includes(planId)) throw new Error(`plans inherit in a circle: ${[...seen, planId].join(' > ')}`);
  const values: Record<string, Value> = {};
  for (const parent of plan.inherits ?? []) {
    for (const [id, value] of Object.entries(planValues(plans, parent, [...seen, planId]))) values[id] = higher(values[id], value);
  }
  for (const [id, value] of Object.entries(plan.features)) values[id] = higher(values[id], value);
  return values;
}

const PRODUCTS = ['find', 'home', 'shared'];
const COSTS = ['none', 'low', 'metered'];
const STATUSES = ['planned', 'beta', 'live', 'retired'];
const TYPES = ['boolean', 'quota', 'limit'];

/** The registry checks of §9.3. Returns a list of problems; empty means the registry is sound. */
export function validate(features: Features, plans: Plans): string[] {
  const problems: string[] = [];
  const say = (message: string) => problems.push(message);

  for (const [id, f] of Object.entries(features)) {
    for (const field of ['name', 'description', 'category'] as const) if (!f[field]) say(`${id}: missing ${field}`);
    if (!PRODUCTS.includes(f.product)) say(`${id}: product must be one of ${PRODUCTS.join(', ')}`);
    if (!TYPES.includes(f.type)) say(`${id}: type must be one of ${TYPES.join(', ')}`);
    if (!COSTS.includes(f.cost)) say(`${id}: cost must be one of ${COSTS.join(', ')}`);
    if (!STATUSES.includes(f.status)) say(`${id}: status must be one of ${STATUSES.join(', ')}`);
    if (f.type !== 'boolean' && !f.unit) say(`${id}: a ${f.type} needs a unit`);
    if (f.type === 'quota' && f.period !== 'month' && f.period !== 'year') say(`${id}: a quota needs a period of month or year`);
  }

  const assigned = new Set<string>();
  for (const [planId, plan] of Object.entries(plans)) {
    for (const parent of plan.inherits ?? []) if (!plans[parent]) say(`${planId}: inherits unknown plan ${parent}`);
    for (const [id, value] of Object.entries(plan.features)) {
      assigned.add(id);
      const f = features[id];
      if (!f) {
        say(`${planId}: unknown feature ${id}`);
        continue;
      }
      const ok = f.type === 'boolean' ? typeof value === 'boolean' : Number.isInteger(value) && (value as number) >= 0;
      if (!ok) say(`${planId}: ${id} is a ${f.type}, so its value can't be ${JSON.stringify(value)}`);
      if ((plan.product === 'find' || plan.product === 'home') && f.product !== plan.product && f.product !== 'shared') {
        say(`${planId}: a ${plan.product} plan can't set the ${f.product} feature ${id}`);
      }
    }
    if (plan.tier === 'free') continue;
    if (!plan.product) say(`${planId}: a paid plan needs a product`);
    if (plan.tier !== 'starter' && plan.tier !== 'premium') say(`${planId}: a paid plan needs a tier`);
    if (!plan.requires_account) say(`${planId}: a paid plan needs an account`);
    if (!plan.price) say(`${planId}: a paid plan needs a price`);
    if (plan.passes && plan.product === 'home') say(`${planId}: My Home isn't sold as a pass (§9.1)`);
  }
  for (const planId of Object.keys(plans)) {
    // Resolving every plan finds inheritance that goes in a circle or to a plan that doesn't exist.
    try {
      planValues(plans, planId);
    } catch (error) {
      say((error as Error).message);
      return problems;
    }
  }

  const tiers = (product: string) => Object.values(plans).filter((p) => p.product === product).map((p) => p.tier).sort();
  if (tiers('find').join() !== tiers('home').join()) say('Find and My Home must offer the same tiers');
  for (const [planId, plan] of Object.entries(plans)) {
    if (plan.product !== 'bundle') continue;
    const parents = (plan.inherits ?? []).map((id) => plans[id]!);
    const products = parents.map((p) => p.product).sort().join();
    if (parents.length !== 2 || products !== 'find,home' || parents.some((p) => p.tier !== plan.tier)) {
      say(`${planId}: a bundle must inherit one Find and one My Home plan of its own tier`);
    }
  }

  for (const [planId, plan] of Object.entries(plans)) {
    if (plan.tier !== 'free') continue;
    for (const [id, value] of Object.entries(planValues(plans, planId))) {
      if (value && features[id] && features[id].cost !== 'none') say(`${id}: free features must have cost none (§9.1)`);
    }
  }
  for (const [id, f] of Object.entries(features)) if (f.status === 'live' && !assigned.has(id)) say(`${id}: live but in no plan`);
  return problems;
}

/** `docs/features.md`: every feature with its value in each plan. */
export function featuresDocument(features: Features, plans: Plans): string {
  const ids = Object.keys(plans);
  const values = Object.fromEntries(ids.map((id) => [id, planValues(plans, id)]));
  const cell = (f: Feature, v: Value | undefined) => {
    if (!v) return '';
    if (v === true) return '✓';
    return f.type === 'quota' ? `${v} / ${f.period}` : String(v);
  };
  const table = (product: Feature['product']) =>
    [
      `| Feature | Description | Status | Cost | ${ids.map((id) => plans[id]!.name).join(' | ')} |`,
      `|---|---|---|---|${ids.map(() => '---|').join('')}`,
      ...Object.entries(features)
        .filter(([, f]) => f.product === product)
        .map(([id, f]) => `| **${f.name}** \`${id}\` | ${f.description} | ${f.status} | ${f.cost} | ${ids.map((p) => cell(f, values[p]![id])).join(' | ')} |`),
    ].join('\n');
  const sections = ([['find', 'Find'], ['home', 'My Home'], ['shared', 'Shared']] as const)
    .filter(([product]) => Object.values(features).some((f) => f.product === product))
    .map(([product, title]) => `## ${title}\n\n${table(product)}`);
  return `# Features\n\nGenerated from \`packages/shared/features.yaml\` and \`plans.yaml\`. Do not edit: run \`pnpm generate\`.\n\n${sections.join('\n\n')}\n`;
}
