# 14. Metrics & Analytics Events

Decide up front what to show investors and what drives product decisions, and define the tracking events now so the data exists from the first tester session. PostHog, EU cloud, loaded only after consent (§4).

## 14.1 Pitch metrics (Stage 0, about 5 testers)

| Metric | Definition | Why investors care |
|---|---|---|
| **Activation** | % of testers who, in their first session, change at least one criterion **and** open an area (`criteria_changed` + `area_opened`) | People understand and use the core idea |
| **Return visits** | % of testers active in 2+ separate weeks | It's useful beyond novelty |
| **Depth** | Median areas opened and reports viewed per tester per week | It supports a real decision |
| **Feature pull** | Share of sessions using pins, the region toggle, the ranked list and plots | What to build next |
| **My Home pull** | % of testers who save a home and come back to its dashboard in a later week (`home_saved`, then `home_dashboard_viewed` in a later week) | Evidence for retention after the move, the reason for the second plan |
| **Loop back** | % of testers who saved a home and then used "areas like mine" | The two parts feed each other |
| **Hand-over** _(Stage 1)_ | % of completed moving plans that become a saved home | Find users turning into My Home users |
| **Willingness to pay** | Answers to the willingness-to-pay prompt (§14.3), plus interview answers | It validates the tiers and prices |
| **Qualitative** | Quotes from tester interviews | Story for the deck |

With 5 testers, these numbers are directional. Present them next to the qualitative evidence, never as statistically meaningful.

## 14.2 Event taxonomy
- **Event naming:** `object_action`, snake_case, past tense.
- **Definitions:** in `packages/shared/analytics/events.ts` as a typed map: event name → property types. The app can only send events defined there, and adding an event means adding it to the map.
- **Privacy:** no personal data in properties. Never send emails, full postcodes, exact coordinates or free text. Locations are reduced to the **postcode district** (e.g. `CR8`) or OA code.
  - **My Home events never include any location at all**, not even the OA code or postcode district. Tied to a person's ID, the area of their home is personal data.
  - They also never include the home's relationship (own / rent / landlord), any dates, custom labels, task titles, notes, providers or EPC ratings.

| Event | Key properties |
|---|---|
| `search_performed` | `result_type` (postcode, place, street), `result_count` |
| `criteria_changed` | `changed` (list of criteria IDs), `weights` (id → 0–3), `filters_active` (list), `compare_within`, `pins_count` |
| `results_list_opened` | `scope` (view, near_place), `result_count` |
| `area_opened` | `source` (map, list, search), `oa_code`, `match_pct`, `rank` (if from list) |
| `why_colour_opened` | `oa_code` |
| `compare_within_toggled` | `to` (england, region) |
| `pin_added` | `pins_count`, `max_km` |
| `plot_selected` | `area_m2_band` (e.g. `<200`, `200–500`, ...) |
| `report_viewed` | `kind` (street, property), `entry` (panel, list, search) |
| `pdf_downloaded` | `kind`, `mode` (browser, worker) |
| `methodology_viewed` | `section` |
| `pricing_viewed` | `source` |
| `upgrade_prompt_shown` | `feature_id`, `reason` (not_signed_in, plan, quota) |
| `wtp_answered` | `price_shown`, `answer` (yes, maybe, no), `tier` |
| `data_issue_reported` | `metric_id` |
| `home_saved` | `storage` (browser, account), `entry` (plot, report, search) |
| `home_dashboard_viewed` | `card_count`, `storage` (browser, account) |
| `home_card_opened` | `card` (sales, price_trend, crime_trend, schools, designations, ...) |
| `home_value_viewed` | `shown` (true, false), `reason` (if not shown) _(Stage 1)_ |
| `home_watch_changed` | `digest` (on, off), `alert_types` (list), `radius_band` (e.g. `≤500`, `500–1000`) _(Stage 1)_ |
| `home_report_downloaded` | `mode` (browser, worker) _(Stage 1)_ |
| `areas_like_mine_opened` | `weights_set` (count of criteria filled in), `price_filter` (true, false) |
| `council_planning_link_clicked` | none |
| `home_whats_new_seen` | `new_count` _(Stage 1)_ |
| `notification_opened` | `channel` (in_app, email, push), `kind` (event kind) _(Stage 1)_ |
| `tracker_added` | `type` (tracker type ID, or `custom`, never the custom label), `source` (user, epc, move), `storage` (browser, account) _(Stage 1)_ |
| `tracker_done` | `type`, `repeat` (none, monthly, yearly) _(Stage 1)_ |
| `moving_plan_created` | `template` (buying, selling, renting), `linked` (true, false), `entry` (report, area_panel, menu), `storage` _(Stage 1)_ |
| `moving_task_done` | `stage`, `custom` (true, false) _(Stage 1)_ |
| `moving_plan_completed` | `template`, `handed_over` (true, false) _(Stage 1)_ |
| `home_epc_viewed` | `found` (true, false) _(Stage 1)_ |
| `signed_in` | `method` (email_code, google, apple) |
| `checkout_started` / `subscription_started` | `plan_id`, `interval` _(Stage 1)_ |

**Identity:**
- Anonymous visitors have a PostHog anonymous ID; after sign-in it's linked to the Supabase user ID (`posthog.identify`).
- Person properties: `plan_id` and `stage` only.

**Dashboards:** one PostHog dashboard, "Pitch", showing:
- the §14.1 metrics
- a funnel: `search_performed` → `criteria_changed` → `area_opened` → `report_viewed`
- feature usage

## 14.3 Willingness-to-pay prompt (Stage 0)
- **When:** shown once per tester, after their second `report_viewed`.
- **Question:** "Would you pay **£4.99/month** for full reports, PDFs and saved searches?" Answers: Yes / Maybe / No, plus optional free text, which is stored in Supabase rather than sent to PostHog.
- **My Home variant:** shown once per tester after their second `home_dashboard_viewed`: "Would you pay **£2.99/month** for alerts and a value tracker for your home?" The same answers and storage are used, and `wtp_answered.tier` records the plan (e.g. `home_starter`).
- **Testing prices:** the price shown comes from the relevant Starter price in `plans.yaml` (placeholder). To test other prices, show different testers different prices through a PostHog feature flag.
- **Scope:** Stage 0 only. It's switched off with `NEXT_PUBLIC_APP_STAGE=launch`.

## 14.4 Tester feedback loop
- **Invite email:** what to try, the privacy note, and how to give feedback.
- **After about a week:** a 5-question form (what you used it for, what was confusing, what's missing, would you recommend it, would you pay), then a 20-minute call.
- Keep notes in a single `docs/research/` file per tester, anonymised (Tester A, B, ...).
