# 9. Accounts, Pricing & Entitlements

## 9.1 Plans & tiers

The product has two parts (§1), each sold as its own **plan**. Both plans have the **same three tiers**, and a **bundle** combines both at the same tier for a discount.

| | **Free** | **Starter** | **Premium** |
|---|---|---|---|
| Account | Not required | Required | Required |
| Who it's for | Browsing, shortlisting, a quick look at your home | An active move / keeping an eye on your home | A serious search across several areas / several homes |

**Prices (placeholders, validate before launch; D8):**

| Plan | Free | Starter | Premium |
|---|---|---|---|
| **Find** | £0 | £4.99/mo or £39/yr | £9.99/mo or £79/yr |
| **My Home** | £0 | £2.99/mo or £24/yr | £5.99/mo or £49/yr |
| **Bundle: Find + My Home** (about 20% off buying both) | £0 | £6.49/mo or £49/yr | £12.99/mo or £99/yr |

**One-off passes** (placeholders, D8). House hunting is temporary, so Find and the bundle can also be bought as a pass that is paid once and doesn't renew. My Home is monthly or yearly only.

| Pass | 1 month | 3 months | 6 months |
|---|---|---|---|
| Find Starter | £6.99 | £13.99 | £24.99 |
| Find Premium | £13.99 | £27.99 | £49.99 |
| Bundle Starter | £8.99 | £17.99 | £32.99 |
| Bundle Premium | £17.99 | £35.99 | £64.99 |

A pass gives the same entitlements as the matching subscription until it ends.

**Interest while payments are off:** every paid plan and locked feature offers **Register interest** (§14.3) instead of a purchase.

**Previews:** every feature on the pricing page has a plain one-line description and a detailed preview with example data. Previews show only what exists or is on the roadmap.

**How the plans combine:**
- **Free is shared.** Everyone, signed in or not, gets the Free features of both parts.
- **A user has one paid plan at a time:** Find, My Home or the bundle, at Starter or Premium. That's six paid plans in total.
- **Bundles only combine the same tier** (Starter + Starter, Premium + Premium). Mixed tiers, such as Find Premium with My Home Starter, aren't sold. This keeps one subscription, one tier and one set of entitlements per user.
- **Switching** between plans and tiers is a plan change in the Stripe Customer Portal, with proration (§9.6). Nothing about access is decided by the plan's name (§9.4).
- **The life cycle:** when a Find subscriber saves a home, offer them My Home or the bundle. When they've moved, offer a switch from Find to My Home instead of cancelling. Both prompts read their copy from the registry.

**Free tier rule: Free features must not cost money per use.**
- Each one runs in the browser (match engine, map layers, a browser-saved home), comes from static tiles on R2/CDN, or uses an API response cached at the CDN and keyed by data version (or, for live data such as flood warnings, by a short time window).
- Nothing in Free may call the PDF worker, send email, store per-user data, or make an uncached database query that grows with traffic.
- CI enforces this rule (§9.3).

**Starting feature assignment.** These tables are generated from the registry and shown here for reference; the YAML files are the source of truth.

**Find:**

| Feature | Free | Starter | Premium | Cost class |
|---|---|---|---|---|
| Map, search and core layers (recorded-crime shading, schools, transport, flooding, green space, conservation areas, amenities) | ✓ | ✓ | ✓ | none |
| Starting profiles (§6.2) | ✓ | ✓ | ✓ | none (browser) |
| Shortlist of areas and plots, with notes, in this browser | ✓ | ✓ | ✓ | none (browser) |
| Sold prices on the map: the last 3 months (a static file, D28) | ✓ | ✓ | ✓ | none |
| House-price shading, and sold prices on the map older than 3 months (app-only lock; sold prices in their own file so a server check can be added, D28) | | ✓ | ✓ | low |
| Planning applications layer _(planned, §3)_ | | | ✓ | varies |
| Match engine (criteria → colour map), share via URL | ✓ | ✓ | ✓ | none |
| Ranked results list (top 20 matching areas) | ✓ | ✓ | ✓ | none |
| "Near places I care about" pins (up to 3) | ✓ | ✓ | ✓ | none |
| Compare within England / my region | ✓ | ✓ | ✓ | none |
| Property boundaries (z16+) and plot area | ✓ | ✓ | ✓ | none |
| Area panel with "why this colour?" | ✓ | ✓ | ✓ | none (CDN-cached) |
| Area & street summaries: report overview and the key figures in each tab (§6.7) | ✓ | ✓ | ✓ | none (CDN-cached) |
| Full street & property report: detailed charts and full data (§6.7) | | ✓ | ✓ | low |
| PDF report downloads | | 5 / month | 30 / month | metered |
| Saved searches | | 5 | 25 | low |
| Saved-search alerts (email; push in apps) | | | ✓ | metered |
| Draw-an-area (polygon) search | | ✓ | ✓ | low |
| Compare areas side by side | | 2 areas | 4 areas | low |
| Export polygon-search results (CSV) | | | ✓ | low |
| Early access to new datasets (e.g. commute times) | | | ✓ | varies |
| Plain-English search _(planned, §3.2)_ | | e.g. 30 / month | e.g. 100 / month | metered |
| Moving plan in this browser: checklist and timeline from a template, custom tasks, no reminders (§1.3) | 1 plan | ✓ | ✓ | none (browser) |
| Moving plans on your account, with email reminders for due tasks and a calendar export | | 1 plan | 3 plans (e.g. linked selling + buying) | metered |

**My Home** (§1.2). Cards marked _(v1.5)_ arrive with the datasets in §3.1.

| Feature | Free | Starter | Premium | Cost class |
|---|---|---|---|---|
| Save a home **in this browser only** (1 home; nothing stored on our side) | ✓ | ✓ | ✓ | none |
| Dashboard fits how you relate to the home (own / rent / landlord / watching) | ✓ | ✓ | ✓ | none |
| "New since your last visit" highlights | ✓ | ✓ | ✓ | none (browser) |
| Link to the council's planning site | ✓ | ✓ | ✓ | none (static) |
| "Areas like mine": open Find with criteria based on the home's area | ✓ | ✓ | ✓ | none (browser) |
| Home dashboard on screen: recent sales nearby, local price trend (UK HPI), recorded-crime trend, school inspections, designations at the home | ✓ | ✓ | ✓ | none (CDN-cached per area) |
| Dashboard cards _(v1.5)_: live flood warnings, new food businesses, road collisions, brownfield sites and local restrictions, neighbourhood policing, rent trend | ✓ | ✓ | ✓ | none (CDN-cached) |
| Homes saved to your account (any device) | | 1 | 5 | low |
| Value tracker: index-based estimate, never a valuation (§6.5) | | ✓ | ✓ | low |
| "Since you moved in" timeline | | ✓ | ✓ | low |
| Monthly email digest | | ✓ | ✓ | metered |
| In-app notification list (digest items and alerts) | | ✓ | ✓ | low |
| The home's own EPC: rating, recommended improvements, expiry _(v1.5)_ | | ✓ | ✓ | low |
| Home trackers in this browser (predefined and custom; no reminders) | ✓ | ✓ | ✓ | none (browser) |
| Home trackers on your account, with email reminders: mortgage, insurance, boiler, gas safety and other predefined types, plus custom ones. EPC expiry added automatically _(v1.5)_ | | 10 per home | 50 per home | metered |
| Instant alerts (email; push in apps): new sale nearby, new school inspection; flood warnings _(v1.5)_ | | | ✓ | metered |
| Custom watch radius and alert types | | | ✓ | low |
| Annual home report (PDF) | | | 5 / year (one per saved home) | metered |
| Export home data (CSV) | | | ✓ | low |

**Bundles** get every feature of both plans at their tier. Where both plans have the same feature, the higher value wins (§9.4).

**Possible later add-ons**, built on the same system with no code changes to gating:
- One-off "report packs" (e.g. 3 PDFs for £4.99) for any signed-in user.
- A Premium free trial (`trial_days` in `plans.yaml`).

## 9.2 Feature registry (single source of truth)

Like `metrics.yaml`, features and plans live in YAML in `packages/shared/`, and everything else is generated from them.

**`features.yaml`: every feature, documented once.**

```yaml
pdf_reports:
  name: PDF report downloads
  description: Download a street or property report as an A4 PDF.
  product: find                # find | home | shared
  category: reports            # map | search | reports | saved | alerts | data | home
  type: quota                  # boolean | quota | limit
  unit: report
  period: month                # quota only: month | year, calendar, Europe/London
  cost: metered                # none | low | metered — see free-tier rule
  status: live                 # planned | beta | live | retired
  upgrade_copy: Download this report as a PDF to keep or share.
saved_searches:
  name: Saved searches
  description: Save criteria and return to them later.
  product: find
  category: saved
  type: limit                  # max number held at once
  unit: search
  cost: low
  status: live
match_engine:
  name: Match map
  description: Colour the map by how well each area matches your criteria.
  product: find
  category: map
  type: boolean
  cost: none
  status: live
home_dashboard:
  name: Home dashboard
  description: See what's changed around a saved home.
  product: home
  category: home
  type: boolean
  cost: none
  status: live
saved_homes:
  name: Saved homes
  description: Save homes to your account and see them on any device.
  product: home
  category: home
  type: limit
  unit: home
  cost: low
  status: live
home_reports:
  name: Annual home report
  description: Download a yearly PDF summary of what's changed around a saved home.
  product: home
  category: reports
  type: quota
  unit: report
  period: year                 # keyed {homeId}:{year}, so one per home per year
  cost: metered
  status: planned
```

**`plans.yaml`: which features each plan and tier gets.**

```yaml
free:
  name: Free
  tier: free
  requires_account: false
  features: { match_engine: true, map_layers: true, plot_boundaries: true, area_panel: true,
              home_local_save: true, home_dashboard: true }
find_starter:
  name: Find Starter
  product: find
  tier: starter
  requires_account: true
  inherits: [free]
  stripe_lookup_keys: [find_starter_monthly, find_starter_yearly]
  features: { full_reports: true, pdf_reports: 5, saved_searches: 5, polygon_search: true, compare_areas: 2 }
find_premium:
  name: Find Premium
  product: find
  tier: premium
  requires_account: true
  inherits: [find_starter]
  stripe_lookup_keys: [find_premium_monthly, find_premium_yearly]
  trial_days: 0
  features: { pdf_reports: 30, saved_searches: 25, search_alerts: true, compare_areas: 4, export_csv: true, early_access: true }
home_starter:
  name: My Home Starter
  product: home
  tier: starter
  requires_account: true
  inherits: [free]
  stripe_lookup_keys: [home_starter_monthly, home_starter_yearly]
  features: { saved_homes: 1, home_value_tracker: true, home_timeline: true, home_digest: true }
home_premium:
  name: My Home Premium
  product: home
  tier: premium
  requires_account: true
  inherits: [home_starter]
  stripe_lookup_keys: [home_premium_monthly, home_premium_yearly]
  features: { saved_homes: 5, home_alerts: true, home_watch_settings: true, home_reports: 5, home_export_csv: true }
bundle_starter:
  name: Find + My Home Starter
  product: bundle
  tier: starter
  requires_account: true
  inherits: [find_starter, home_starter]   # bundles may only inherit plans of their own tier
  stripe_lookup_keys: [bundle_starter_monthly, bundle_starter_yearly]
  features: {}
bundle_premium:
  name: Find + My Home Premium
  product: bundle
  tier: premium
  requires_account: true
  inherits: [find_premium, home_premium]
  stripe_lookup_keys: [bundle_premium_monthly, bundle_premium_yearly]
  features: {}
```

**To add, move or remove a feature:**
- Edit the two YAML files and wrap the feature's code in a gate (§9.4).
- To change which tier or plan gets an existing feature, edit `plans.yaml` only: no code change, no Stripe change.

**Generated from the YAML on build:**
- TypeScript types: a `FeatureId` union, a `PlanId` union and a typed `PLANS` constant. A gate that names a feature which doesn't exist is a compile error.
- `docs/features.md`: every feature with its description, product, category, status, cost class, and value per plan and tier.
- Pricing page and comparison table data, plus upgrade-prompt copy.

## 9.3 CI checks on the registry
- Every feature has a name, description, product, type, cost and status.
- `plans.yaml` only references features that exist, and values match the feature type (boolean, or a number for quota/limit).
- Every paid plan has a `product` and a `tier`. A `find` or `home` plan only sets features of its own product (or `shared`).
- Both products offer exactly the same tiers, and each bundle inherits exactly one plan of each product, both at the bundle's own tier.
- **Every Free feature has `cost: none`.** This enforces the free-tier rule.
- Every `status: live` feature is assigned to at least one tier.
- Every feature ID used in code exists in `features.yaml`, and no live feature is defined but never used in code.
- The generated `docs/features.md` and types are up to date.

**Site functions outside the registry.** These are always available to everyone and never sold as features, so they aren't in `features.yaml` and the free-tier cost rule doesn't apply to them:

- sign-in
- account export and deletion
- "report a data issue"
- the methodology and legal pages
- help and FAQ (`/help`)
- one-click unsubscribe from home digests and alerts (§7)

They're still rate-limited. Their running cost is negligible.

## 9.4 Entitlements: how gating works
- **Gate by feature, never by tier name.** Code asks "can this user use `pdf_reports`?", never `if (plan === 'premium')`. Moving a feature between tiers then needs no code change.
- **How a user's entitlements are worked out**, in order:
  1. Their plan, from `subscriptions`, or `free` if they're not signed in or have no active subscription.
  2. That plan's features, including everything it inherits. A plan can inherit more than one plan (bundles do). When two inherited plans set the same feature, the higher value wins: `true` over `false`, the larger number for limits and quotas.
  3. Their `entitlement_overrides`, if any (beta testers, complimentary accounts, promotions, grandfathering), each with an optional expiry.
- **Server (authoritative):**
  - `getEntitlements(userId)`, cached for about 60 s per user.
  - `requireFeature(user, id)` returns 403 with an `upgrade` payload.
  - `consumeQuota(user, id, key)` calls a Postgres function that checks and increments the counter atomically. Re-downloading the same report (same `key`) in the same period doesn't use quota again.
- **Client (UX only):**
  - A `useEntitlement(id)` hook.
  - A `<FeatureGate feature="..." fallback={<UpgradePrompt feature="..." />}>` component.
  - Upgrade prompts read their copy from the registry.
  - The client never decides access on its own; the server always re-checks.
- **Limits vs quotas:**
  - `limit` features (saved searches, compared areas) are checked when something is created.
  - `quota` features (PDFs) are counted per period, in `usage_counters`.
- **Downgrades** (including switching from the bundle to one plan, or from Find to My Home):
  - Saved searches, saved homes, home trackers and moving plans over the new limit stay but become read-only.
  - Saved-search alerts, home alerts, digests, tracker reminders and moving-task reminders pause when their feature is lost.
  - Unused quota doesn't carry over.
  - Nothing is deleted.
- **Store-agnostic:** `subscriptions.source` records where a subscription came from (`stripe` | `app_store` | `play_store`), so app-store subscriptions (§8) map onto the same plans and entitlements later.

## 9.5 Authentication
- **Supabase Auth**, with three sign-in methods:
  - **email one-time code** (6 digits). This works better than magic links inside the PWA and the Capacitor apps.
  - **Google**
  - **Sign in with Apple**: offered everywhere, and required on iOS if Google is offered.
  - No passwords in v1.
- **Signing up is optional on Free.** Hitting a paid feature shows the upgrade prompt, then sign-in, then checkout. Map position and criteria are kept in the URL so the user comes back to exactly where they were.
- A `profiles` row is created by trigger on sign-up; `subscriptions` defaults to `free`.
- **JWT claim:** a Supabase *custom access token hook* adds `plan` to the session token so the client can render instantly. Paid actions are still checked on the server against the database.
- **Security:**
  - Row-level security on every user table: users read only their own rows.
  - Only the server and the Stripe webhook write to `subscriptions`, `usage_counters` and `entitlement_overrides`, using the service role.
  - The Supabase secret key is never sent to the client.
- **Account management:** an in-app account page with:
  - plan and usage
  - Stripe Customer Portal link
  - **data export**
  - **account deletion**, which cancels the Stripe subscription, then deletes saved searches, saved homes, home trackers, moving plans, notification history, usage and profile. Both UK GDPR and Apple require deletion to be in the app.
- **Capacitor:** OAuth opens the system browser and returns via a deep link (Capacitor `App` + `Browser` plugins). Email-code sign-in works inside the WebView.

## 9.6 Payments (Stripe)
- **One-off passes** (§9.1) are one-time Stripe Prices on the same products, with an end date and no renewal. Design the subscription record for them in phase 7.
- **Stripe owns prices.**
  - Each paid plan (`find_starter`, `find_premium`, `home_starter`, `home_premium`, `bundle_starter`, `bundle_premium`) is a Stripe Product with monthly and yearly Prices, identified by **lookup keys** (`find_starter_monthly`, ...), never hard-coded price IDs.
  - The bundle discount is simply the bundle's own price in Stripe. There are no coupons to manage.
  - The pricing page fetches current prices from Stripe (cached), so changing a price needs no deploy.
- **Checkout:** Stripe Checkout (hosted).
  - Upgrades, downgrades, switching between Find, My Home and the bundle, cancellation, payment methods and invoices go through the Stripe Customer Portal. Its plan-switching options list all six paid plans.
  - Prices are in GBP; Stripe Tax handles UK VAT.
- **Webhooks:** `/api/webhooks/stripe` handles `checkout.session.completed` and `customer.subscription.created|updated|deleted`, plus `invoice.payment_failed`. It:
  - verifies the signature,
  - is idempotent (a `stripe_events` table records processed IDs),
  - updates `subscriptions` and clears that user's entitlement cache.
- **Failed payments:** Stripe retries automatically; the account keeps access until the subscription is cancelled, then drops to Free.
- **Cancellation rights for digital content:**
  - At checkout, and before any PDF downloads immediately after purchase, the user must tick a box agreeing to immediate supply and acknowledging they lose the 14-day cancellation right for that content (Consumer Contracts Regulations 2013).
  - Store the consent with a timestamp.
  - The subscription itself can still be cancelled at any time in the Customer Portal.

## 9.7 Trust: methodology & data issues
- **Methodology page (`/methodology`)**, generated from `metrics.yaml` and so always in step with the scoring. It shows:
  - every metric: what it measures, its source and refresh date, how it's calculated, its thresholds and sample-size rules
  - the national vs regional comparison
  - the known limitations, written plainly: crime location snapping, INSPIRE plots being indicative, straight-line distances, the state of Ofsted report-card data
  - links to each dataset's licence
- **A My Home section:**
  - how each card is worked out: radius, crime-trend rules, UK HPI geography and provisional months (§6.5)
  - how the value-tracker estimate is made, and its limits
  - how "areas like mine" turns a home into criteria
  - which sources update how often
- "Why this colour?", reports, the ranked list and each home-dashboard card link to the relevant section of the page.
- **"Report a data issue" button:**
  - It appears in the area panel, in reports and on each home-dashboard card, and opens a short form (metric or card, message, optional email). Anonymous reports are allowed. Home cards report their card ID and OA, never the home's address.
  - Submissions are stored in `data_issue_reports` with the OA, location and data version, so they can be reproduced.
  - It's protected by Cloudflare Turnstile and rate-limited.
  - New reports send a notification (email or Slack webhook).
  - Confirmed issues become ETL fixes or regression test fixtures.

## 9.8 Growth: SEO, rolled out gradually
- **Stage 1 (launch):** index **place pages only** (about 20k towns, suburbs and villages, `/area/[slug]`). Each must have substantial unique content:
  - scores and tags
  - price table with sample sizes
  - schools and stations
  - flood summary
  - nearby places
  - links to criteria-match searches ("family-friendly areas near Croydon")
- **Stage 2:** index street pages (`/street/[slug]`) **only where there's enough data** to say something distinct: at least N sales in 24 months, a named street of real length, and not a duplicate of its neighbours. All other streets render for users but are `noindex`.
  - Ship in batches through the sitemap.
  - Watch Search Console coverage and indexing before expanding.
- **Engineering:**
  - Pages are statically generated or cached with ISR, keyed to the data version, so bots don't cause server rendering on every request.
  - Sitemaps are split by type and region.
  - Canonical URLs throughout.
  - Known bad bots are blocked at the edge.
- **Never** auto-generate pages for every Output Area.

## 9.9 Legal & compliance checklist (UK)
Every item must be done before taking payments.

- **ICO data protection fee:** register and pay it. It's almost certainly required once the service holds user accounts.
- **UK GDPR:**
  - Privacy notice, record of processing, and a data processing agreement with each processor (Supabase, Vercel, Stripe, Sentry, PostHog, Upstash, Cloudflare).
  - Export and deletion are already built (§9.5).
  - **Saved homes are personal data:** a home address linked to an account. The privacy notice says what's stored, why, and for how long. Collect only what a feature needs: the postcode and the house number/name only when the value tracker needs them. Never send a home's address or location to analytics (§14). Carry out a short data protection impact assessment before alerts launch.
  - The Free browser-only saved home never leaves the device, apart from the area code that's sent to fetch the dashboard (§7). Browser-only trackers and moving plans never leave it at all.
  - **Trackers and moving plans can hold sensitive details** (lenders, insurers, dates). Their tables deliberately have no fields for amounts, policy numbers or account numbers. Next to the note field, the UI asks users not to enter those, or passwords. Free text is never sent to analytics or included in alert emails beyond the tracker's label.
  - Keep data in the UK/EU where possible.
- **PECR:** cookie banner. Analytics and session replay only after consent; marketing email is opt-in only.
  - Home digests and alerts are service emails the user has switched on, not marketing. Every one has a one-click unsubscribe link, and they never include promotions.
- **Consumer Contracts Regulations 2013:** waiver consent for immediate digital content (§9.6), plus clear pre-contract information: price, renewal and how to cancel.
- **Digital Markets, Competition and Consumers Act 2024, subscription contract rules:**
  - Check whether they're in force at launch.
  - If they are: pre-contract information, reminder notices before renewal and after a free trial, and cancellation as easy as sign-up.
  - Build reminder emails so they can be switched on.
- **Terms of service:**
  - Disclaimer: "for information only, not property, financial, legal or investment advice". Moving-plan templates are general guidance (§1.3). The value tracker states that it's an index-based estimate, not a valuation (§6.5).
  - Limitation of liability for data accuracy.
  - Acceptable use, including a ban on scraping.
- **Data attribution page:** OGL, ODbL / © OpenStreetMap contributors, Crown copyright, Royal Mail & ONS for postcode data, and the HM Land Registry / Ordnance Survey wording the INSPIRE licence requires.
- **Accessibility statement:** target WCAG 2.2 AA.
- **Business basics:** company or sole-trader setup, VAT registration once over the threshold (Stripe Tax already handles collection), and a trademark/name check for the final name.
