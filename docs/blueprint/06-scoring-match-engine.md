# 6. Scoring, Match Engine & Tags

## 6.1 Sub-scores (ETL, `etl/scoring.py`)

Each sub-score is computed **twice**, as a percentile (0–100, higher is better):

- **national**: ranked against all England OAs
- **regional**: ranked against OAs in the same ONS region (London, South East, North West, ...)

National percentiles squash cities: nearly all of London ranks above 90 for transport, so the colours stop telling areas apart. Regional percentiles restore the contrast. Users choose with a toggle (§6.2).

Distances are measured from the OA's **population-weighted centroid**.

| Score       | Method                                                                                                                |
| ----------- | --------------------------------------------------------------------------------------------------------------------- |
| Schools     | Sum of state schools within 2 km (primary) / 3 km (secondary), each weighted by inspection outcome (fallback order in §2) and distance decay |
| Safety      | Inverse of recorded crimes per 1,000 residents over 24 months, smoothed over neighbouring OAs                         |
| Transport   | Distance to nearest rail/tube/tram stop combined with bus-stop count within 400 m                                     |
| Amenities   | Count of everyday POIs within 800 m, by category with diminishing returns                                             |
| Green space | Green-space area within 500 m plus distance to the nearest park                                                       |
| Deprivation | Inverse IMD 2025 rank of the OA's LSOA                                                                                |

**Minimum sample sizes (small-numbers rule).** An OA has only about 125 households, so raw medians and rates are noisy. The thresholds live in `metrics.yaml`.

- **House prices:**
  - Use the OA median for a property type only if it has at least **8 sales** in the last 24 months.
  - Otherwise roll up to the LSOA, then the MSOA.
  - If the MSOA still has too few, store `null` and show "not enough sales".
  - Always store `n` and `level` with the median.
- **Crime:**
  - Compute the rate at OA level only if the 24-month count is at least **20**.
  - Otherwise use the LSOA's rate, then the MSOA's.
  - Record `crime_level` and the count.
- **Display:**
  - Every number shown to users that comes from a sample carries its basis, e.g. "Median £725k · based on 14 sales in the wider neighbourhood".
  - Values that come from a rolled-up area are labelled as such.
  - The price filter and "price vs quality" ignore `null` medians and never treat them as zero.
- **Testing:** the publish gate (§4) checks that no displayed median uses fewer than the minimum sample.

**Overall score:** weighted mean of the sub-scores using default weights. Grades: `A` 80–100, `B` 65–79, `C` 50–64, `D` 35–49, `E` 0–34.

**Price vs quality indicator:** compare an area's overall-score percentile with its median-price percentile (same property type, last 24 months).

- Shown as "more / similar / less for your money".
- Never presented as investment advice.

## 6.2 Match engine (headline feature, runs in the browser)

- **Tiles carry the numbers.** Each OA feature in the PMTiles includes:
  - the national **and** regional sub-score percentiles
  - `flood_zone`, `surface_water_risk` and `nearest_station_m`
  - median prices by type, with their sample size (`n`)
  - the population-weighted centroid (latitude and longitude), for the "near places" filter (added in phase 4, once low zooms use larger areas; with it the widest Output Area tiles exceed the budget)
- At low zoom, LSOA/MSOA layers carry population-weighted averages; OA polygons appear from zoom 13 (MSOA at zoom 9 and 10, LSOA at 11 and 12).
- **Criteria model** (TypeScript, also serialised into the URL):
  ```ts
  type Criteria = {
    compareWithin: "england" | "region"; // which percentile set to score with
    filters: {
      maxFloodZone?: 1 | 2 | 3; // e.g. 1 = exclude zones 2 & 3
      maxSurfaceWaterRisk?: 0 | 1 | 2 | 3;
      maxPrice?: { type: "D" | "S" | "T" | "F"; price: number };
      maxStationDistanceM?: number;
      excludeConservationAreas?: boolean;
      // "Near places I care about": each is a hard filter, max 3 pins
      nearPlaces?: { label: string; lat: number; lng: number; maxKm: number }[];
    };
    weights: Partial<
      Record<
        | "schools"
        | "safety"
        | "transport"
        | "amenities"
        | "greenspace"
        | "deprivation",
        0 | 1 | 2 | 3 // not important .. essential
      >
    >;
  };
  ```
- **Scoring:**
  - `match = Σ(weight × percentile) / Σ(weight)`.
  - Areas that fail a hard filter are greyed out.
  - Changing criteria recolours the map in the browser, with no API call.
- **Colouring (D27):**
  - The shared scoring function in `packages/shared` works out each area's match and colour in JavaScript.
  - The result is set on the area as MapLibre `feature-state`, using the area code as the feature ID (`promoteId`). The fill layer has one fixed paint rule that reads that state.
  - Areas in newly loaded tiles are coloured as they arrive. The same applies to the LSOA/MSOA layers.
  - A data-driven paint expression that changes with the criteria isn't used: MapLibre rebuilds every tile each time (experiment E2, `PROGRESS.md`: 1.2 s for the demo coverage on a recent iPhone).
  - **Larger areas and hard filters (phase 3 working rule, to confirm in phase 4):** the neighbourhood (LSOA) and wider neighbourhood (MSOA) shapes carry population-weighted scores, but the *worst* flood-zone and surface-water value among the areas inside them, and prices from their own sales. So a flood filter greys a larger area if any part of it fails, which is the cautious reading. "Near places" is applied to the Output Areas only, so it takes effect from the zoom where those appear.
- **"Compare within" toggle (England / my region):**
  - It switches which percentile properties the scoring function reads.
  - "Region" uses each OA's own region, so areas near a regional border are each ranked within their own region.
  - The legend and "why this colour?" panel state which comparison is in use.
- **"Near places I care about":**
  - Users drop up to 3 pins (work, family, a school) by search or tap, each with a maximum straight-line distance.
  - It's a cheap stand-in for commute time until isochrones arrive (§3), and runs entirely in the browser (`cost: none`).
  - **Rule:** an area passes a pin if its population-weighted centroid is within the distance.
  - **Implementation:** plain arithmetic on the centroid latitude and longitude carried as tile attributes, in the same function in `packages/shared` that colours the map and feeds the ranked list and "why this colour?".
  - MapLibre's `distance` expression isn't used: it judges each tile's piece of an area separately, so some areas are only partly coloured (experiment E1, `PROGRESS.md`; D26).
  - Pins appear on the map with labelled distance rings. "Why this colour?" shows the distance to each pin.
- **Display:**
  - A sequential palette in 5 bands, light to dark, so **darker always means a closer match** (§18.2), with a one-row legend that includes "Fails".
  - A **high-contrast colours** setting for users who find the default hard to tell apart (§18.2).
  - Tapping an area opens a "why this colour?" panel showing each criterion's contribution.
- **Ranked results list (map + list):**
  - A list view, the **Matches** tab on mobile and a side panel on desktop, shows the **top 20 matching areas** sorted by match %.
  - Scope is either "in the current view" or "within X km of a searched place / pin".
  - Each row shows:
    - area name (nearest place + street)
    - match %
    - the 2–3 strongest and weakest criteria
    - median price for the user's property type, with its sample size
  - Tapping a row flies the map to that area and opens its panel.
  - It's computed in the browser from the loaded tile features (`queryRenderedFeatures` / `querySourceFeatures`) using the same scoring function as the map, so it's free (`cost: none`).
  - The list updates when criteria or the view change.
  - It's also the **accessible alternative to the map**: keyboard-navigable, screen-reader-labelled, and meeting WCAG 2.2 AA alongside the rest of the app.
- **One scoring function:** the map colouring, the ranked list and "why this colour?" all use the same scoring logic in `packages/shared`. Tests assert they agree for the same criteria and feature.
- **Sharing:** criteria live in the URL query string. Saving searches and alerts are paid features (§9).

- **Starting profiles** (Free, `cost: none`):
  - On first open the user picks a starting point: Balanced, Schools first, Easy to get around, Green and calm, Shops and cafés, or their own. An optional budget can be added.
  - A profile is only a preset of criteria weights, defined in `metrics.yaml`. Every setting stays adjustable.
  - Profiles are named after priorities, never after kinds of people.
- **Shortlist** (Free, `cost: none`): users save areas and plots, with their own notes, in the browser. Comparing saved areas side by side is the paid compare feature (§9.1). Notes are never sent anywhere.

## 6.3 Area tags (rule-based, our own wording)

Tags are computed in the ETL and stored in `oa_metrics.tags`. Each tag's rule lives in `packages/shared/metrics.yaml` (§4). Examples:

- `great-high-street`: amenities ≥ 75
- `green-and-leafy`: green space ≥ 70
- `car-free-friendly`: transport ≥ 80, and Census households without a car above the national median
- `family-area`: households with dependent children in the top 30%
- `mostly-owner-occupied`: owned outright + mortgage ≥ 65%
- `flood-zone-3`: a warning tag, not a lifestyle tag

**Avoid stigmatising labels** such as "high unemployment". Present that kind of context neutrally in reports instead.

## 6.4 Protected characteristics

- Ethnicity (`TS021`), religion (`TS030`) and country of birth (`TS012`) are **never** stored in tiles, used as criteria or tags, or used in scoring.
- They are excluded from v1 entirely. If added later, they are neutral, report-only context, and that decision needs a deliberate review.

## 6.5 My Home figures

My Home (§1.2) shows change over time around a saved home. It doesn't score homes or areas; Find's scores are reused unchanged. All thresholds, windows, radii and event kinds below live in `packages/shared/metrics.yaml` (a `home` section), not in code.

**Cards by relationship.** Each home's `relationship` (owner, renter, landlord, watching) chooses which cards the dashboard shows and in what order. The mapping lives in `metrics.yaml`. For example:
- renters don't see the value tracker, and see the rent trend first (v1.5);
- landlords see the rent trend, the EPC card and landlord tracker types (e.g. gas safety);
- "watching" (a relative's home) leaves out trackers.

No card's figures change with the relationship; only which cards appear.

**New since your last visit.** Items dated after the last visit are highlighted. Free users get this from the data version and date stored in the browser. Account-saved homes use `saved_homes.last_viewed_at`.

**Recent sales nearby (Price Paid):**
- Individual sales are public records and are shown as they are in the area panel: date, price, type, street.
- The default radius is 500 m from the home's postcode centroid; Premium users can change it within limits set in `metrics.yaml`.
- Summary figures ("median semi sold nearby this year") follow the §6.1 minimum-sample and roll-up rules and show their basis.

**Recorded-crime trend (data.police.uk):**
- Compares the latest 12 months with the 12 months before, at the geography `crime_level` already uses for the home's OA (§6.1).
- Shown only if **both** periods meet the minimum count. Otherwise roll up (LSOA, then MSOA), or say "not enough recorded crime to show a trend".
- Shown as a rate per 1,000 residents and a direction ("about the same", "higher", "lower"), with a threshold for "about the same" so that noise isn't presented as change. Always labelled "recorded crime", with the force coverage warning where it applies (§2).
- Categories are shown only as their totals for the area, never as points on the home's street.

**Local price trend (UK HPI):** the local authority's index for the home's property type, labelled with its geography and source; the latest months are marked "provisional" (§2).

**Value tracker (index-based estimate):**
- **Method:** the home's last recorded sale price (Price Paid, matched on postcode + PAON + SAON) × (UK HPI now ÷ UK HPI in the month of that sale), using the local authority's index for the property type.
- **Shown only when:**
  - the address matches a category A sale, and
  - that sale is within the maximum age set in `metrics.yaml` (e.g. 20 years).
  Otherwise the tracker says why it can't estimate ("no recorded sale for this address" or "last sale too long ago").
- **Shown as a rounded range, not a single figure.** The width is set in `metrics.yaml`.
- **Always labelled:** "Index-based estimate from your last recorded sale and the local house price index. Not a valuation." It links to the methodology page. Never "your home is worth".
- **Known limits, stated on the methodology page:**
  - New-build premiums.
  - Extensions and renovations since the sale.
  - Local variation within a council area.
- The exact wording and range rules are open decision D20 (§16).

**Areas like mine (the bridge back into Find).**
- From the dashboard, "Thinking of moving? Find areas like mine" turns the home's OA into ordinary Find `Criteria` (§6.2). It doesn't add a new scoring method.
  - Each sub-score where the home's area does well becomes a weight: for example ≥ 80th percentile → essential (3), ≥ 70 → important (2), ≥ 60 → nice to have (1). The bands live in `metrics.yaml`.
  - The home area's median price for its property type becomes an optional price filter, and its flood status becomes an optional flood filter.
  - It uses the user's current "compare within" setting.
- The user sees the criteria filled in and adjusts them before the map recolours, the same as any other criteria change. It then uses the one shared scoring function, so the map, ranked list and "why this colour?" all agree.
- It runs in the browser (`cost: none`), so it's Free.

**Home trackers and moving plans** aren't figures. They're defined in §1.2 and §1.3, with their types and templates in `trackers.yaml` and `moving.yaml` (§4). Tracker and task reminders are plain date reminders. They never include financial advice, product offers or referral links (see D24, §16).

**Home events:** each kind (sale nearby, school inspection, crime-trend update, HPI release and, from v1.5, flood warning, new food business and so on) is defined in `metrics.yaml` with:
- its source dataset
- its default radius
- whether it can trigger an instant alert (Premium) or only appear in the digest and timeline

Events are derived once per data version (or per poll, for live sources) and stored in `home_events` (§5). They're never computed per user.

**Protected characteristics:** §6.4 applies unchanged. The dashboard, digests and alerts never show ethnicity, religion or country of birth. Census context on the dashboard is the same non-protected set as in reports.

## 6.6 Map layers

Many layers will be added over time, so they're switched on and off rather than all shown.

- **One shading** at a time (match, house prices, recorded crime or none), plus **up to 3 layers on top**. The limit protects readability and speed. It can be raised only if each combination still meets the §15 budgets on a phone.
- Layers are grouped by theme in a picker. If the list of shadings grows long, it becomes a list.
- Markers are told apart by **icon**, not colour. Non-match shading uses its own single-hue ramp, never the match palette (§18.2).
- Layers that aren't built yet are listed as **Coming soon** (near) or **Planned** (distant). They show no made-up data.
- Plan access per layer is in §9.1. A locked layer opens a preview with example data and "Register interest".
- **Data limits:** recorded crime is only ever shading by area, never points (§6.5). Sold prices are placed by postcode: dots from street level, each at its postcode, with several sales at one postcode stacked and listed when tapped (date, price, type and address, as public records). The last 3 months are free; older sales are Starter and above (D28). They live in their own map files (§4). Planning applications wait for the data (§3).

## 6.7 Reports and data views

- Area, street and property reports and the My Home dashboard use **tabs**. The first tab is the default: **Overview** for reports, **Summary** ("what's changed") for My Home.
- The report overview shows the match, **"At a glance"** items and a key figure for each tab. Each item jumps to its tab, with a way back.
  - "At a glance" labels are **Worth a look**, **Strength** and **Typical**. Their rules live in `metrics.yaml`, wording stays neutral (§6.3), and each comes with an icon and words, not colour alone.
- Tabs lead with figures and charts; every chart or card that has more behind it links to the **full data**. Nothing is trimmed to keep screens short. On mobile, full data is a list with expandable rows; side-by-side tables are for larger screens.
- Tabs can be added, combined or reordered as data arrives.
- **Free and paid (D9):** key figures are free; detailed charts and full data are paid. Locked content is drawn from fixed placeholder shapes, so **paid data is never sent to someone without access**. Examples shown to them come from a fixed sample and are labelled as example data.

