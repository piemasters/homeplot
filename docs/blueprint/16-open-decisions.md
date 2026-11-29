# 16. Open Decisions

Unresolved choices in one place. When a decision is made:
1. Update its row (status ✅, the decision and the date).
2. Update the blueprint file it affects.
3. Delete the row once it no longer matters.

The coding agent must not make these decisions itself. If work is blocked on one, it asks.

| # | Decision | Options | Blocks | Needed by | Status |
|---|---|---|---|---|---|
| D1 | **Final product name & domain** | WhereRoost (working name since 2026-11-29), or another | Domain, email, branding | Before buying a domain or filing a trademark, ideally before the demo. Service accounts can use the working name (§17) | Open. UK IPO trademark search (classes 9, 36, 42) still to do; other businesses use "Roost" |
| D2 | **Business structure** | Sole trader / limited company | Stripe account type, Apple/Google developer enrolment (organisations need a D-U-N-S number), ICO registration, bank account | Before Stage 1 accounts; ideally before investor talks | Open |
| D3 | **Prototype coverage area** | ~5–8 boroughs/districts around Croydon/Sutton, or another area of your choice. **If experiment E4 shows it won't fit in 400 MB:** a smaller, more densely populated area (e.g. 2–3 inner boroughs) | ETL loading, coverage bbox, demo script | Phase 2 (after E4) | Open |
| D4 | **Stage 0 hosting** | Netlify free / Cloudflare Workers free (OpenNext) | Deployment setup | Phase 1a (after E7) | Open (Netlify suggested) |
| D5 | **Stage 1 hosting** | Netlify paid / Vercel Pro | Scale-up runbook step 2 | Scale-up | Open |
| D6 | **Ofsted scoring method** | Report-card areas weighted / legacy grades fallback / proximity only | Schools score | Phase 5 | ✅ Decided 2026-11-29: report card, then legacy overall grade, legacy area grades, the grade named in an ungraded outcome, and distance only (§2). Outcome-to-weight values are set in phase 5 |
| D7 | **Default weights & grade bands** | Values in `metrics.yaml` | Overall score, grades | Phase 5, then review with tester feedback | Draft in §6.1 |
| D8 | **Prices** (Find, My Home and the bundle; §9.1) | Placeholders: Find Starter £4.99/mo · £39/yr, Premium £9.99/mo · £79/yr; My Home Starter £2.99/mo · £24/yr, Premium £5.99/mo · £49/yr; bundle about 20% off both: Starter £6.49/mo · £49/yr, Premium £12.99/mo · £99/yr | Pricing page, Stripe products | Display in phase 6a; final before phase 7, informed by the willingness-to-pay results (§14) | Placeholder |
| D9 | **Final tier feature split** (both plans) | `plans.yaml` | Phase 7 (Find), phase 10 (My Home) | Before phase 7; My Home's split reviewed before phase 10 | Draft in §9.1 |
| D10 | **INSPIRE licence check** | Confirm the planned uses (display, plot area, reports) are allowed | Plots in a public product | Before Stage 1 launch; ideally before demos | Open |
| D11 | **iOS purchases** | Apple in-app purchase (RevenueCat) / web-only purchases | Capacitor apps | Phase 11 | Open |
| D12 | **Domain email provider** | Cloudflare Email Routing (free forwarding) / Google Workspace / Fastmail | Support and ops addresses | Before creating service accounts | Open |
| D13 | **When to add Wales** | After launch / later | Data roadmap | Post-launch | Deferred |
| D14 | **Plain-English search** | Build / don't build | §3.2 | Post-launch | Deferred |
| D15 | **Code licence** (public repo, §11.9) | **All rights reserved** (a `LICENSE` stating no reuse permitted; recommended for now) / source-available (e.g. PolyForm Noncommercial) / open source (e.g. MIT) | `LICENSE` file, what others may do with the code | Phase 0a | ✅ Decided 2026-11-28: all rights reserved |
| D16 | **Target investor demo date** | A date that fits the milestone estimates (§12.2) and your available time | Scope cuts, milestone planning | Phase 0 | ✅ Decided 2026-11-28: 1 February 2027, at about 15 hours a week. Below the §12.2 estimate, so scope needs review |
| D17 | **When to make the repo private** | Funding secured / runbook start / first commercial details (§11.9) | Runbook step 0, GitHub plan cost | Scale-up | ✅ Decided 2026-11-28: after the investor demo, or earlier after significant progress |
| D18 | **Names for the two parts and the bundle** | Working names "Find" and "My Home", bundle "Find + My Home"; or names chosen alongside D1 | Pricing page, Stripe product names, UI copy | Before the pricing page in phase 6a (working names are fine for Stage 0) | Open |
| D19 | **My Home alert defaults** | Default watch radius (e.g. 500 m), which event kinds can trigger an instant alert, Premium radius limits, digest day of month | `metrics.yaml` `home` section, alerts worker | Phase 10 | Open (draft values in §6.5) |
| D20 | **Value-tracker wording and rules** | Range width, maximum age of the last sale, wording ("index-based estimate, not a valuation"), whether to show it at all for new builds | Value tracker, terms of service | Before phase 10 | Open |
| D21 | **My Home: scope and packaging** | Decided 2026-11-28 | §1.2, §3.1, §9.1, §11.7, §12.3 | n/a | ✅ Decided 2026-11-28: My Home is a second plan with the same Free / Starter / Premium tiers as Find, plus a discounted bundle of both at the same tier (no mixed tiers). Data priority is the v1 datasets plus the UK HPI; the other easy datasets are v1.5 (phase 10b); harder ones are later. Planning applications stay in v3. Companies House is left out. A barebones preview is in Stage 0 (phase 6b) and the bulk is in Stage 1 (phase 10). |
| D22 | **"Homes for sale here" links** | Link out from an area or street to the property portals' search for it / don't link | Area panel, reports; answers "where are the houses?" without listings (§1 non-goal) | Before Stage 1 launch | Open. Check each portal's linking and branding terms first |
| D23 | **Sharing with a household** | Share a saved search, saved home, home trackers or moving plan with another account (e.g. a partner) / later / never. Moving plans are the strongest case: couples move together | Data model (shared ownership of `saved_searches`, `saved_homes`, `moving_plans`), row-level security, plan limits | Before phase 10 (so the tables can allow it later) | Open |
| D24 | **Referral revenue** | Referrals to mortgage brokers, conveyancers, surveyors or insurers / none | Business model; mortgage and insurance referrals bring FCA financial-promotion rules into play | After launch, with legal advice | Open. Until decided, no product offers or referral links anywhere, including tracker reminders and moving-plan templates, which are the most obvious places for them (§1.3, §6.5) |
| D25 | **Moving-plan content review** | Who checks the buying, selling and renting templates are accurate for England (e.g. a paid one-off review by a conveyancer and a lettings professional), and how often they're re-reviewed | `moving.yaml`, phase 10c launch | Before 10c ships | Open |
| D26 | **"Near places" distance method** | **A:** MapLibre `distance` (any part of the area in range; some areas partly coloured) / **B:** arithmetic on the area's centroid in the expression (recommended by E1) / **C:** Web Worker + `feature-state` | Match engine, map file attributes | Phase 4 (centroid attributes are needed from phase 3) | ✅ Decided 2026-11-29: B, arithmetic on the population-weighted centroid in the expression (§6.2) |
