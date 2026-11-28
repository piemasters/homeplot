# 7. API Endpoints

All responses use real JSON types (numbers as numbers), empty arrays rather than `null`, and flat structures. Every response includes `dataVersion`.

## `GET /api/search?q=`

Search postcodes (postcodes.io / ONSPD), places and streets. Returns up to 10 results, each with `type`, `label`, `lat`, `lng`, `bbox` and `slug`.

## `GET /api/areas/nearby?lat=&lng=&limit=20`

Nearby places with the population-weighted average of their area scores:

```json
{
  "dataVersion": 12,
  "origin": { "lat": 51.3444, "lng": -0.1098 },
  "places": [
    {
      "id": 10648,
      "name": "Purley",
      "slug": "purley",
      "type": "suburb",
      "lat": 51.3388,
      "lng": -0.1159,
      "distanceKm": 0.75,
      "overallScore": 59.3,
      "grade": "C",
      "scores": {
        "schools": 79.4,
        "safety": 61.2,
        "transport": 84.0,
        "amenities": 84.2,
        "greenspace": 70.1
      },
      "tags": ["great-high-street", "green-and-leafy"]
    }
  ]
}
```

## `GET /api/areas/[oaCode]`

Full panel data for one OA:

- scores
- the explanation inputs used by "why this colour?"
- flood and conservation status
- median prices
- the latest 5 sales
- nearest schools and stations

## `POST /api/search/polygon`

- **Body:** `{ "geometry": GeoJSON Polygon, "criteria"?: Criteria }`, where the polygon comes from terra-draw (circle, polygon or freehand).
- **Returns:**
  - population-weighted averages for the drawn area
  - its best-matching OAs
  - the streets and places inside it
  - its sales summary

## `GET /api/reports/street/[slug]` and `GET /api/reports/property?postcode=&paon=&saon=` or `?lat=&lng=&inspireId=&areaM2=`

The property report can be opened from an address search or from a tapped plot. For a tapped plot:

- The location comes from the tap.
- Plot area is included.
- Sales are matched from the nearest postcode. Exact address matching waits for EPC/UPRN in v1.5.

Report data:

- grade and summary
- match against criteria (if passed)
- sales table (previous vs latest 12 months, by type)
- recent sales
- crime summary
- nearby schools
- flood status at the point
- demographics (non-protected)
- price vs quality

The property report adds that address's own sale history from Price Paid. EPC data is added in v1.5.

## `GET /api/reports/[kind]/[id]/pdf`

Checks Supabase Storage for `reports/{kind}/{id}-{dataVersion}.pdf`. If it's missing:

1. Ask the PDF worker to render `/reports/print/[kind]/[id]`.
2. Store the result.
3. Return a signed URL.

Requires the `pdf_reports` entitlement:
- `consumeQuota` runs before rendering, keyed on `{kind}:{id}:{dataVersion}`, so re-downloading uses no extra quota.
- When the quota is used up, the route returns 403 with an `upgrade` payload.

## My Home (§1.2)

**Free (public, CDN-cached).** These routes are called with an **area code, never an address**, so a browser-saved home's address never leaves the device and the responses cache well.

- `GET /api/home/summary?oa=`: the home dashboard for an OA. Cached by OA × data version. Returns:
  - recent sales within the default radius of the OA's population-weighted centroid
  - the recorded-crime trend (§6.5)
  - the local authority's UK HPI series for each property type
  - nearby schools with their latest inspection and its date
  - designations: conservation area, flood zone, surface-water risk
  - the council's planning-site link (from `council_links.yaml`)
  - each item's date, so the browser can highlight what's new since the last visit
  - _(v1.5)_ the further cards in §3.1
- `GET /api/home/live?oa=` _(v1.5)_: live flood warnings and alerts covering the OA (EA Real-Time Flood Monitoring API), cached at the CDN for about 15 minutes. It returns an empty list, never an error, if the EA API is down, and the dashboard labels it with "last checked" and the time.

**Paid (session required, never publicly cached).**

| Route | Feature | Notes |
|---|---|---|
| `GET` / `POST /api/me/homes`, `PATCH` / `DELETE /api/me/homes/[id]` | `saved_homes` (limit) | `POST` takes an address search result or a tapped plot; the server resolves the postcode, OA and location. The limit is checked on create. A browser-saved home can be moved to the account on sign-in. |
| `GET /api/me/homes/[id]/value` | `home_value_tracker` | The estimate range, the sale and index it's based on, or the reason it can't be shown (§6.5) |
| `GET /api/me/homes/[id]/timeline` | `home_timeline` | `home_events` near the home since `moved_in_on` (or the last 24 months), newest first |
| `PATCH /api/me/homes/[id]/watch` | `home_digest`, `home_alerts`, `home_watch_settings` | Digest on/off (Starter+); alert types and radius (Premium; radius within the `metrics.yaml` limits) |
| `GET /api/me/homes/[id]/report/pdf` | `home_reports` (quota) | `consumeQuota` keyed on `{homeId}:{year}`, so each home's annual report uses one unit per year, however often it's downloaded. Same rendering and caching as report PDFs. |
| `GET /api/me/homes/[id]/export.csv` | `home_export_csv` | The home's timeline and figures |
| `GET /api/me/notifications`, `PATCH /api/me/notifications/read` | `home_inbox` | The in-app list of digest items and alerts (`in_app` rows in `home_notifications`), newest first; mark as read |
| `GET /api/me/homes/[id]/epc` _(v1.5)_ | `home_epc` | The home's own EPC (rating, recommended improvements, expiry), matched by address through the EPC register |
| `GET` / `POST /api/me/homes/[id]/trackers`, `PATCH` / `DELETE /api/me/homes/[id]/trackers/[tid]` | `home_trackers` (limit per home) | Predefined types from `trackers.yaml`, or `custom` with the user's own label; the limit is checked on create. `POST /api/me/homes/[id]/trackers/[tid]/done` ticks one off and rolls a repeating tracker forward. From v1.5 the EPC expiry tracker is added automatically when an EPC is found and doesn't count towards the limit |

**Digests and alerts** aren't API routes. They're sent by the alerts worker (§4), which:
- matches new `home_events` to `saved_homes` by radius and alert type
- re-checks each user's entitlements before sending
- records every send in `home_notifications`, plus an `in_app` row for the notification list
- sends tracker and moving-task reminders daily, on their notify days.

## Moving plan (§1.3)

The Free moving plan is kept in the browser and needs no API; templates ship in the app bundle from `moving.yaml`. Account plans (session required, never publicly cached):

| Route | Feature | Notes |
|---|---|---|
| `GET` / `POST /api/me/moves`, `PATCH` / `DELETE /api/me/moves/[id]` | `moving_plans` (limit) | `POST` takes a template, and optionally the property and a plan to link to. It creates the tasks from the template. `PATCH` updates key dates, and the server recalculates due dates that aren't overridden, on both linked plans. A browser plan can be moved to the account on sign-in |
| `POST` / `PATCH` / `DELETE /api/me/moves/[id]/tasks[/tid]` | `moving_plans` | Add custom tasks; edit, reorder, tick off or remove any task |
| `POST /api/me/moves/[id]/complete` | `moving_plans` | Hand-over to My Home: creates the saved home (if the user has `saved_homes` and is within the limit), sets `moved_in_on` and the relationship, and returns suggested trackers. Otherwise it returns the upgrade prompt for My Home or the bundle |
| `GET /api/me/moves/[id]/calendar.ics` | `moving_plans` | The plan's dated tasks as a calendar file the user can import |

"Areas like mine" has no route: the browser builds the criteria from the home's area (§6.5).

`POST /api/email/unsubscribe` takes a signed token from the email footer and turns off that home's digest or alerts in one click. It's a site function (§9.3), so it needs no sign-in, and it's rate-limited.

## Gating & public caching (all routes)
- Free routes (`/api/search`, `/api/areas/*`, `/api/home/*`) are public and CDN-cached with `s-maxage` keyed to the data version (or a short time window for `/api/home/live`).
- Paid routes require a session and call `requireFeature` / `consumeQuota`.
- Paid responses are never publicly cached.

## Account & billing
- `GET /api/me/entitlements`: plan, resolved features, quota used/remaining, and the reason a feature is unavailable (`not_signed_in` | `plan` | `quota`).
- `POST /api/billing/checkout`: `{ lookupKey }` → Stripe Checkout URL. Requires sign-in.
- `POST /api/billing/portal`: Stripe Customer Portal URL.
- `POST /api/webhooks/stripe`: signature-verified, idempotent; updates `subscriptions`. Not rate-limited by IP.
- `GET /api/me/export`: a JSON export of the user's data.
- `DELETE /api/me`: cancels the subscription and deletes the account and its data.
- `GET /api/plans`: plan names, features and current Stripe prices for the pricing page. Public, cached.

## Trust
- `POST /api/data-issues`: `{ oaCode?, lat?, lng?, metricId, message, contactEmail?, turnstileToken }`.
  - Verifies the Turnstile token, then stores the report and sends a notification.
  - Anonymous allowed; strictly rate-limited.
