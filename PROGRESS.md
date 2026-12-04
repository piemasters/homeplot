# Progress

Phases and their checks are in [§12](docs/blueprint/12-build-plan.md). Open decisions are in [§16](docs/blueprint/16-open-decisions.md).

## Phase 0: prepare and de-risk

### 0a. Repo hygiene
- [x] `.gitignore` covers secrets, data, reference material and build output
- [x] `LICENSE` (all rights reserved, D15)
- [x] `README.md`
- [x] Secret scanning with push protection
- [x] Dependabot alerts and security updates
- [x] Branch protection on `main`: pull request required, no force-push, no deletion
- [x] Squash merge only; branches deleted after merge
- [ ] Require CI to pass on `main` (once CI exists, phase 1b)

### 0b. Experiments
- [x] E1: distance filter on area shapes (centroid method chosen, D26)
- [ ] E2: colouring speed on a phone (`feature-state` chosen, D27; whole-coverage view and mid-range Android still to test)
- [x] E3: `.pmtiles` read from R2
- [x] E4: coverage area fits in 400 MB (12 boroughs measured at 156 MB, D3)
- [x] E5: INSPIRE plot tile size
- [x] E6: Ofsted report-card data (fallback order chosen, D6)
- [x] E7: Next.js on Netlify free (Netlify free chosen, D4)

### Experiment results

#### E1: distance filter on area shapes (2026-11-29)
**Result: the pass test is met, but the built-in filter has a drawing flaw.** MapLibre GL JS 6.20.0, 7,168 real Output Areas, 3 pins at 1, 3 and 5 km, headless Chromium.

| | A: `distance` expression | B: arithmetic on a centre point |
|---|---|---|
| Rule | any part of the area is within range | the area's centre is within range |
| Matches independent distances | yes (1 boundary case missed) | yes (4 boundary cases differ, within 5 m) |
| Re-filters when the pin moves | yes | yes |
| Works in a paint expression | yes | yes |
| Areas only partly coloured (tile pieces judged separately) | 313 to 545 per zoom tested, about 0.6–2% of area checks | none |
| Median time to redraw, desktop at 4x CPU slowdown, two runs | 32–56 ms | 32 ms |

- A measures each tile's clipped piece of an area, so an area crossing both a tile edge and the range edge can be half coloured. The ranked list and "why this colour?" would need extra work to agree with the map.
- B needs only the centre point as two tile attributes. It is a third option, alongside the two in §6.2 (it needs no Web Worker or `feature-state`).
- This run used the boundary file's centre points; the product would use population-weighted centroids (§6.1).
- Timings are not from a phone. E2 covers that.
- **Decision:** B (D26).

#### E2: colouring speed on a phone (2026-11-29)
**Result: the planned method is too slow. The fallback is fast enough up to district zoom. Not yet a pass.** The 8,915 Output Areas of the demo coverage with made-up values for every map attribute, and the heaviest criteria (six weights, three pins, four filters). iPhone 13 Pro Max, Chrome for iOS (WebKit). Median of 20 criteria changes.

| View | Areas | A: paint expression (§6.2) | B: `feature-state` | Target |
|---|---|---|---|---|
| Whole coverage (zoom 9.6) | 8,634 | 1,204 ms | 201 ms | 100 ms |
| District (zoom 12) | 610 | 163 ms | 24 ms | 100 ms |
| Streets (zoom 14) | 74 | 50 ms | 17 ms | 100 ms |

- A is slow because MapLibre rebuilds every tile when a data-driven paint expression changes. A first run gave 1,130, 151 and 50 ms.
- B works out each area's colour in JavaScript and sets it as feature state, so tiles aren't rebuilt. On desktop it drew pixels identical to A for three sets of criteria.
- Panning ran at about 60 frames a second with both. B had two frames over 50 ms in one district pan.
- B first reads the areas' attributes from the loaded tiles (88 ms once for the whole coverage). Colouring areas in newly loaded tiles during a pan was not measured.
- The whole-coverage view should use LSOA shapes in the product (§6.2), about a fifth as many. From these figures that is likely to be under 100 ms with B, but it was not measured.
- At zoom 9, one tile of Output Areas reached 703 KB, over the 200 KB budget (§15). This confirms that low zooms need the LSOA/MSOA layers.
- The desktop runs with a slowed processor were far faster than the phone (A whole coverage: 134 ms), so don't rely on them.
- **Still to do:** a mid-range Android phone, the §15.1 reference device, which is likely to be slower than this one.
- **Decision:** B, `feature-state` (D27).

#### E5: INSPIRE plot tiles (2026-11-29)
**Result: pass, with plenty of room.** Croydon and Sutton files dated 1 November 2026, tiled at zoom 16 with no size limits or polygon reduction, no simplification added.

| Measure | Value |
|---|---|
| Plots | 176,839 (486 are the same plot in both councils' files) |
| Largest tile | **29 KB** compressed, 43 KB uncompressed (limit 500 KB) |
| Median tile | 6 KB |
| File size | 7.9 MB for both councils |
| Plots missing from the tiles | none |

- Outlines were checked by eye at zooms 17 and 19 (over-zoomed): shapes are crisp and roads show as gaps.
- Scaling by plot count, 24 million plots would be about 1 GB (an estimate).
- For the ETL: remove repeated IDs; stop GDAL fetching the remote schema (`GML_DOWNLOAD_SCHEMA NO`), which otherwise hangs; 37 plots round to under 1 m².
- The required attribution is two long statements, so the map needs a compact way to show it on phones.
- The conditions file inside the download says the polygons are under the Open Government Licence with those statements (§2). The check of the planned uses is still D10.

#### E3: map files read from R2 (2026-11-29)
**Result: pass.** A 3.3 MB `.pmtiles` file in the public bucket, read through its `r2.dev` address.

- Range requests return `206` with `Content-Range`. MapLibre in headless Chromium on `http://localhost:3000` loaded and drew it (17 requests, all `206`, first tiles in under 1 s).
- CORS works as set up: `localhost:3000` is allowed and the preflight permits `range` and `if-match`. Origins not on the list, including `127.0.0.1:3000`, are blocked.
- No `Cache-Control` header is returned, so the ETL upload should set one on versioned map files.
- Cloudflare rate-limits `r2.dev` addresses and doesn't intend them for production. That suits Stage 0; Stage 1 uses the Worker.
- From the deployed site (`whereroost.netlify.app`, added to the bucket's CORS list), the map page drew the file with 7 requests, all `206`.

#### E4: database size (2026-11-29)
**Result: pass, with plenty of room.** Real data for 12 boroughs loaded into the Supabase Free project in a temporary schema shaped like §5, with indexes, then removed.

| Boroughs loaded (cumulative) | Output Areas | Database size |
|---|---|---|
| Empty project with PostGIS and empty tables | 0 | 20 MB |
| Croydon | 1,175 | 38 MB |
| + Sutton, Merton, Lambeth | 3,466 | 73 MB |
| + Bromley, Wandsworth, Reigate and Banstead, Kingston upon Thames | 6,514 | 119 MB |
| + Tandridge, Epsom and Ewell, Southwark, Lewisham | 8,915 | **156 MB** |

| Table | Rows | Size with indexes |
|---|---|---|
| `crime_oa_month` (24 months) | 350,687 | 51 MB (half is the primary key) |
| `property_sales` (category A, Nov 2021 to Oct 2026) | 165,011 | 48 MB |
| `oa_metrics` | 8,915 | 15 MB |
| `streets` | 21,601 | 13 MB |
| `street_output_areas` | 49,522 | 5 MB |
| `output_areas` | 8,915 | 5 MB |

- About 15 MB per 1,000 Output Areas. All of Greater London (26,358 areas) would be about 420 MB, over budget.
- **Not measured:** flood areas (possibly large), schools, transport stops, places, the house price index and account tables. Refreshing data also needs temporary room, and each extra data version kept adds another `oa_metrics` copy.
- Approximations: scores are placeholder values; streets are grouped by name and MSOA, as OS Open Roads gives no town.
- **Decision:** cover all 12 (D3). Recheck the size once flood areas are loaded.

#### E6: Ofsted report-card data (2026-11-29)
**Result: pass.** The management information file (latest inspections as at 31 October 2026) has dated report-card fields. Coverage of 20,087 open state-funded primary, secondary, middle and all-through schools in England, joined to Get Information About Schools on URN:

| Best available outcome | Schools | Share |
|---|---|---|
| Report card | 3,388 | 16.9% |
| Legacy overall grade | 7,379 | 36.7% |
| Legacy area grades only (no overall grade) | 3,040 | 15.1% |
| Ungraded outcome naming Good or Outstanding | 4,596 | 22.9% |
| Ungraded outcome naming neither | 1,546 | 7.7% |
| No outcome, or not in the Ofsted file | 138 | 0.7% |

- About 92% have a usable grade of some kind. Croydon and Sutton: 20 of 166 schools (12%) have a report card.
- Report cards grade six core areas on five levels, plus safeguarding, early years and post-16. All 3,637 report cards in the file have all six core areas. Inspections run from November 2025 to October 2026.
- A score based on report cards alone would cover too few schools, so legacy grades are needed as a fallback.
- For the ETL: dates are `dd/mm/yyyy`; blanks appear as `NULL` and `9`; the school register is `cp1252`, not UTF-8; 1,110 legacy results in the file belong to a predecessor school.
- **Decision:** report card where there is one, then legacy overall grade, legacy area grades, the grade named in an ungraded outcome, and distance only (D6).

### 0c. Design
- [x] Mobile and desktop designs and brand basics agreed ([design decisions](docs/design/design-decisions.md))
- [ ] Home trackers and moving plan screens (before phase 10)

#### E7: Next.js on Netlify free (2026-11-29)
**Result: pass.** Next.js 16.4.6 (App Router, Turbopack), Node 24, `@netlify/plugin-nextjs` 5.16.9.

| Check on the deployed site | Result |
|---|---|
| Server route runs on every request (`no-store`) | pass |
| Route and page with a 30-second revalidate are cached, then refresh | pass |
| Route cached by Netlify's network from an `s-maxage` header | pass |
| `proxy.ts` (Next 16 middleware) runs and can return `429` | pass |
| MapLibre and a `.pmtiles` file from R2 | pass |

Setting it up needed three fixes, to repeat in phase 1a:
- **Visibility:** the new project was private, so every address returned `401`. Production has to be made public in the project settings.
- **Package directory:** it was set to the same folder as the base directory, so `netlify.toml` was not read. The site then served the build folder as plain files, and pages returned `404`. Leave it empty.
- **Adapter:** declare `@netlify/plugin-nextjs` in `netlify.toml` and `package.json`. The failed deploy detected Next.js but did not run it. The two changes were made together, so we don't know whether declaring it is strictly needed.
- MapLibre 6 needs its worker and shared files served from `public/` (`setWorkerUrl`).

Limits:
- **Function region:** the server route ran in `us-east-2` (Ohio), far from the London database. The free plan can't choose a region (checked in the project settings), so pages that query the database will load more slowly until the plan or host changes.
- **Credits:** the free plan has 300 a month, each production deploy costs 15, and sites pause when they run out. Phase 1a should skip builds that don't change the app.
- Netlify says the free plan allows commercial projects.
- **Decision:** Netlify free for now (D4). Revisit the region before real users.

## Phase 1a: working slice

- [x] Monorepo: `apps/web`, `packages/shared`, `etl/`
- [x] First migration written (`data_versions`, `output_areas`, `oa_metrics`) and rehearsed on the database, rolled back
- [x] ETL: downloads from `sources.yaml`, green-space scores for all 178,605 English areas, publish checks
- [x] Map page: coloured areas, legend, tap for the score; browser and accessibility tests
- [x] Migration applied and data version 1 published (25 MB database)
- [x] Netlify building `apps/web` from `main`
- [x] Check: the deployed address works on a phone (2026-12-01)

### Notes (2026-12-01)

- **Green-space method is a draft** (`metrics.yaml`), to review in phase 5. It counts parks, playing fields, play spaces, allotments, cemeteries and religious grounds, not golf courses or sports courts. OS Open Greenspace has no open countryside, so rural areas with fields and woods score low.
- **Median across England:** about 3.8 ha of counted green space within 500 m, and 329 m to the nearest park.
- **Map file:** 2.4 MB for 8,917 areas; largest tile 156 KB. With centre points it was 238 KB, over the 200 KB budget, so they join in phase 4, after phase 3 adds larger areas for low zooms.
- **Lookups:** area codes come from ONS's official lookup tables, as the postcode directory misses a few areas.
- **Centroids** come from ONS's newer portal (alpha in 2026); the older copy needed a sign-in.
- CI doesn't exist until phase 1b, so tests are run by hand.
- **Applying migrations:** link the CLI to the project (`supabase link`), then `supabase db push --remote`. Passing the session-pooler URL to `db push` directly failed to connect.
- **Load time:** from the public bucket, the map was ready in 2.5 s (phone view) and 3.4 s (desktop view) on a local server with no slowing. The 3 s budget (§15) is checked in phase 3, with larger areas at low zooms.

## Phase 1b: foundations

- [x] CI: lint, type-check, Vitest, pytest and browser tests on every pull request; required on `main`
- [x] Map page size check (limit 700 KB, MapLibre 6 kept)
- [x] Full `metrics.yaml` draft, `features.yaml`, `plans.yaml`, entitlement resolver, registry checks, [features.md](docs/features.md)
- [x] Stage switches in one module; rate limits on every `/api` route, switched off (not yet tried against Upstash)
- [x] Sentry and consent-gated PostHog, confirmed in both dashboards from the live site (2026-12-01); draft [privacy page](apps/web/app/privacy/page.tsx)
- [x] Invite-only sign-in: emailed-code page, account tables and daily keep-awake job. A real sign-in on the live site worked on 2026-12-01. Done:
  - [x] Apply the accounts migration (applied 2026-12-01)
  - [x] Cloudflare Email Routing for `support@`, tested, and set as `support_email` in `brand.yaml` (D12)
  - [x] Supabase sign-up, email and template settings (§17 A4, A6); real sign-in worked
  - [x] `DATABASE_URL` Actions secret; keep-awake job run once, succeeded
  - [x] whereroost.co.uk points at Netlify; allowed in the map storage's CORS rules and Supabase

## Phase 2: data core

Done as small pull requests, one source at a time.

- [x] Price Paid: sales placed in their Output Area through the postcode directory, a median per area and house type with the small-numbers rule (§6.1), `property_sales` table, publish checks. Migration applied and data version 3 published on 2026-12-02
- [x] Census 2021 tables into `demographics` and `output_areas.population`. Built and tested; to publish with the flood step
- [x] Flood zones into `flood_zone` and `flood_areas`. Migration applied and data version 7 (with census and flood) published on 2026-12-02
- [x] Surface-water risk into `surface_water_risk`. Data version 9 published on 2026-12-02. See the surface water notes
- [x] Shared percentile maths with tests, spot-check fixtures (`etl/spot_checks.yaml`), publish gate (§4)
- [x] Check: the validation passes and pytest covers the percentile and scoring maths (CI on the pull request; 90 tests)

## Phase 3: map

Built on the branch `phase-3/tiles-and-basemap`, on top of phase 2's.

- [x] Areas map file in three layers (MSOA zoom 9 and 10, LSOA 11 and 12, OA 13 and 14) with the figures the panel needs; publish gate checks tile sizes and that no area is lost in any layer
- [x] Background map: Protomaps cut to the coverage box (73 MB), fonts and icons copied into the app, styled with `@protomaps/basemaps`; areas drawn under water, roads and labels
- [x] Map page: search (postcodes.io), layers panel (one colour and up to three layers on top), legend, area panel, bottom sheet on phones and side panels on larger screens, coverage veil and message, top and bottom navigation
- [x] Browser tests on phone and desktop sizes, including accessibility; Lighthouse CI on the map and privacy pages
- [ ] Publish the new map files and deploy the app together; check the live map on a phone (waiting for the go-ahead: the old app can't read the new files)

### Phase 3 notes (2026-12-02)

- **Map file size:** 2.3 MB for the 12 boroughs, largest tile 59 KB, average 4 KB (budget 200 KB and 80 KB). With every figure the panel needs: green space (both comparisons), prices for four house types with sales and geography, flood zone, surface-water risk and residents.
- **Larger areas:** MSOA and LSOA shapes are the Output Areas joined up. Scores are averaged by residents; flood and surface-water values are the worst inside; prices are medians of their own sales, rolled up like Output Areas. How hard filters treat them is a working rule recorded in §6.2, to confirm in phase 4.
- **Basemap:** `pmtiles extract` of the 1 December 2026 Protomaps build, zoom 0 to 15. The download is slow from here (about 120 KB/s, ten minutes for 73 MB). Fonts (Noto Sans, OFL) and icons (MIT) come from `protomaps/basemaps-assets` at a pinned commit, in `apps/web/public/map-assets`.
- **No tile server yet:** in Stage 0 the browser reads the files straight from R2, as before.
- **Search** asks postcodes.io, a free service, from the browser (disclosed on the privacy page). Postcode, outcode and place name. A place outside the covered box gets a message instead of a move.
- **Layers:** the match shading needs phase 4, so the green-space score stands in, with a house-price shading by house type on the slate ramp. Overlays: flood zones 2 and 3, and surface-water risk medium or high, drawn as hatching (flood warnings use the danger and warning colours, never a shading colour). Draft price bands are in `metrics.yaml`.
- **Page size:** the map page now downloads 692 KB of JavaScript against the 700 KB budget, so phase 4 will need to split code or the budget be revisited.
- **Speed:** Lighthouse (simulated slow mobile, test map files) puts the map page's largest paint at 3.7 to 4.3 seconds and blocking time at about 7 seconds. Those two are warnings in CI, not failures. Accessibility, layout shift and the page-size test do fail the build. The 3-second target is still unmet (see the earlier speed notes).
- **Analytics:** `area_opened` carries the area's code at whatever size was tapped, and a new `level` property.

### Phone feedback, first round (2026-12-02)

After trying the live map on a phone:
- **Shading colours:** one clearer blue ramp for every non-match shading (house price and green space). The lowest band was too close to grey. Text on the middle band is now dark, so every band meets 4.5:1.
- **Green space is no longer green.** It looked too much like the match in the designs, so until the match exists it uses the blue ramp, and the match's green palette stays reserved for it (§18.2). The area panel's score tile takes the colour of whatever the map is coloured by.
- **The panel leads with what the map shows:** with house-price shading its first line is the median price for the chosen house type, with its basis; green space is then one of the figures.
- **Water overlays:** flood zones are deep-blue stripes with a white edge; surface water is a see-through teal wash; the legend names each one.
- **Descriptions** under every layer option, in plain English: what flood zones and surface-water risk are, how they differ, what "medium or high" and "zone 3" mean in chances per year, and that an area is marked when more than a tenth of it is affected.
- **More:** your account first, privacy last.
- **Show my location:** a button under the zoom buttons. Your browser asks first; the location only moves the map and draws a dot, and isn't sent anywhere (on the privacy page). Outside the covered area it says so. The map's buttons moved to the top right under the search row, and the credits button now sits above the sheet, because the sheet was covering them on phones.

### House types on and off (2026-12-02)

- **Any choice of house types:** the price shading now has switches for detached, semi-detached, terraced and flats (and "All"), at least one always on, so you can see all types together or, say, detached and semi-detached while ignoring the rest. The panel leads with your choice, then all types, then each type.
- **True medians, not averages of medians.** A median of two types together can't be worked out from their separate medians, so the map file carries a median for each of the 15 choices, each with the sales behind it and the geography it came from, under the same minimum-sales rule (§6.1). A test shows the difference.
- **Better coverage:** all types together has a price for every one of the 8,917 areas; detached alone has one for 3,271.
- **Size:** the map file went from 2.3 MB to 3.4 MB, largest tile 95 KB (budget 200 KB), average 5 KB.
- **Shading bands come from the data now:** each of the five bands holds a fifth of the areas, for each choice of types, rounded to £10,000, and they travel in `tiles.json`. They replace the draft fixed bands in `metrics.yaml`.
- **Safe to publish before deploying:** the new map files keep the single-type names the live app reads, and the old app ignores the new `shading` list, so publishing first doesn't break the live map.
- **Map page JavaScript: 698 KB of 700 KB.** The next feature has to split code or the budget has to be revisited.

### Publish gate as built (§4)

Nothing is published unless all of these pass: England has the expected number of areas, every area has a score row, no score is empty, constant or outside 0 to 100, every covered district has areas; no median uses fewer than 8 sales, all four house types per area, at most 2% of sales with an unknown postcode; census figures present for every area, each group's parts between 0 and 100% and adding up to 100%; flood zones present for every covered area, all three zones occur, shapes loaded and the districts inside the box they were requested for; known places land in their bands; no map tile over 200 KB; the database under 400 MB. In the database load, row counts must be within 10% of the last version, and no loaded median may use fewer than 8 sales. Still to come as the data arrives: the UK HPI check and a score-column check for each new score.

### Price Paid notes (2026-12-02)

- **Data used:** 4.76 million standard sales of the four house types, January 2021 to 30 October 2026; 3.82 million fall in the five-year period kept, and 3.62 million of those are in England. Only 709 (0.02%) have a postcode that isn't in the postcode directory.
- **Most areas show a neighbourhood median, not their own.** Splitting 24 months of sales by house type, an Output Area has 8 or more sales of one type only occasionally (England: detached 6%, flats 4%). In the 12 coverage boroughs, of 8,915 areas:

  | | Detached | Semi-detached | Terraced | Flats |
  |---|---|---|---|---|
  | Own sales | 97 | 149 | 328 | 1,158 |
  | Neighbourhood (LSOA) | 1,161 | 2,550 | 4,140 | 5,004 |
  | Wider neighbourhood (MSOA) | 2,013 | 3,765 | 4,102 | 2,506 |
  | Not enough sales | 5,646 | 2,453 | 347 | 249 |

  The rule is working as designed (§6.1), but a detached-house price filter will leave most inner-London areas without a price. Worth knowing when the price filter is designed in phase 4.
- **Spot checks look right:** Kensington terraced £3.1m, central Hull flats £137k, central Croydon flats £223k.
- **A few sales have odd prices** (18 under £1,000 or over £100 million, including £1 transfers). They're stored as they are, and medians aren't affected.
- **Database size: 74 MB** of the 400 MB budget after loading 165,011 sales (`property_sales` 45 MB). Flood areas, schools, stops and the HPI are still to add.
- **Rehearsals leave dead rows.** `run.py --rehearse` rolls its load back, but the space stays until the table is vacuumed (the rehearsal made the database look 24 MB bigger than it was). Run `VACUUM FULL` on the loaded tables after rehearsing. The version number also advances, so the first real publish was version 3.
- **The map file is unchanged.** Medians go into the map files in phase 3 or 4, once larger areas exist for low zooms (tile budget, §15).
- **Postcode directory credits:** ONS requires Royal Mail, OS and National Statistics lines, which are in `sources.yaml` and will appear on the attribution page. They're not on the map until prices are.

### Census notes (2026-12-02)

- **Eight tables** from Nomis, each declared in `sources.yaml`; which headings make up each figure is in `metrics.yaml` (`census`). For every area: residents, then for seven groups (household types, homes, cars, tenure, work, qualifications, occupations) the number it's based on and the percentage in each part. The parts of a group add up to 100%, and the gate checks that.
- **England adds up:** 56.49 million residents in 178,605 areas (98 to 4,502 each). Averages look right, for example 23.4% of households without a car, 32.8% owning outright, 22.9% in detached homes.
- **Kept out on purpose (§6.4):** ethnicity, religion and country of birth are never read (a test enforces it). Anything about disability or age is folded away too: "long-term sick or disabled" sits inside "other" for work, and the age-based household categories aren't used.
- **Occupation classes** (NS-SeC) are included because the blueprint lists them. They're report-only context, and worth a second look at the wording in phase 6a.
- **Downloads are slow:** Nomis took 1 to 3 minutes a file.

### Flood notes (2026-12-02)

- **Source:** Environment Agency Flood Zones 2 and 3 (rivers and sea), revision of 21 October 2026, through its map service, asked for the coverage box only. The national file is about 1 GB and downloads at around 80 KB/s, which is why. 6,584 shapes, 98 MB, took about 15 minutes. About one in eight shapes is invalid as published, so each is repaired when loaded (all 6,584 were).
- **Result for the 12 boroughs** (8,917 areas, zone = the highest zone covering more than 10% of the area): 6,845 in zone 1, 526 in zone 2, 1,546 in zone 3. Southwark is 608 of 959 in zone 3 (the tidal Thames), Lambeth 176, Wandsworth 287. Spot checks look right: Lambeth riverside and London Bridge zone 3, Wandsworth by the Wandle zone 3, Kingston centre zone 3, Sutton and Bromley centres zone 1.
- **The Environment Agency's wording matters.** The zones "are not suitable for showing whether an individual property is at risk". `flood_areas` holds the shapes for later point lookups, but reports must say "this area" and not claim anything about a single property. Decide the wording in phase 6a.
- **Credit line:** the Environment Agency's own wording, "© Environment Agency copyright and/or database right 2025. All rights reserved.", is in `sources.yaml`. It sits oddly beside the Open Government Licence it's published under; worth checking before launch.
- **Uploaded shapes are simplified** (about 5 m, `shape_tolerance_degrees` in `metrics.yaml`) and cut into small pieces in the database: 204,823 pieces, 50 MB. The full-detail shapes are used for the zone of each area. Shapes are only uploaded again when the source or the tolerance changes, as the upload takes minutes. The full-detail upload timed out the database's default statement limit, which is why the load now allows 30 minutes.
- **Eight shapes have no area** (they repair to lines) and are left out. The gate allows up to 0.5%.
- **Surface water** is in the next section.

### Surface water notes (2026-12-02)

- **Source:** Environment Agency Risk of Flooding from Surface Water, the `rofsw` extent layer (High, Medium and Low bands), revision of 10 November 2026. It can only be downloaded by hand: on its page, upload the coverage box as a shapefile, choose the layer and GeoPackage, and save the 77 MB zip as `ea_surface_water.zip` in the folder named for the version. `download.py` says so if the file is missing (`manual_download` in `sources.yaml`). The page's own steps are in the source's notes. The coverage box shapefile can be remade from `bbox` in `coverage.yaml`.
- **Shapes:** 4,713, with 33 million points (the river flood zones have 4.5 million). They aren't stored in the database; only each area's risk is. The `sw_*` kinds in `flood_areas` stay unused.
- **Method:** an area's risk is the highest level at which more than 10% of it is at that level or worse (High 3, Medium 2, Low 1, otherwise 0). The 10% is a draft, copied from flood zones (`area_share_threshold` in `metrics.yaml`). Each shape is cut to each area first, which takes 2.5 minutes; unioning the whole shapes took hours.
- **The bands are nested:** the Low extent contains the Medium and High ones (in central Croydon 99% of one area is in the Low extent and 27% in the High).
- **Result for the 12 boroughs:** 3,424 areas at risk 0, 2,779 at 1, 1,511 at 2 and 1,203 at 3. On average 4.9% of an area is High, 9.4% Medium or worse, 20.6% Low or worse. The inner boroughs are higher (Merton, Southwark and Wandsworth about 17 to 19% at risk 3, against 5 to 8% in Reigate, Tandridge and Epsom).
- **Worth reviewing:** 13% of areas at the top level is a lot. Surface water pools on roads and in small low spots, and Output Areas are small in towns, so a tenth of an area is easy to reach. A higher share for the top level, or a separate one, may suit better. Decide with the price filter and tags in phase 4.
- **Area only:** the Environment Agency says this isn't suitable for individual properties. Same wording rule as flood zones.

### Database size after phase 2's loads (2026-12-02)

**161 MB of 400 MB** after a clean-up (data version 9), with the 12 boroughs: flood shapes 50 MB, sales 45 MB, area scores and figures 23 MB (three versions), area shapes 5 MB. Schools, stops, crime, streets and the HPI are still to come (crime and streets were about 64 MB in the E4 measurement), so roughly 210 MB expected, with room to spare.

- **Old versions are pruned.** Each version keeps its own `oa_metrics` rows (about 8 MB, with census figures), so after each publish only the current version and the one before it are kept (`versions_kept` in `coverage.yaml`). Versions 1, 3 and 7 were removed by hand on 2026-12-02, taking the database from 230 MB to 157 MB.
- **Rehearsals and failed loads leave dead rows**, so the size looks larger until `VACUUM FULL`. The 270 MB seen at publish time fell to 142 MB.

## Phase 4: match engine

Built on the branch `phase-4/match-engine` (the match data came in phase 5 first).

- [x] Shared scoring function (`packages/shared/src/match.ts`): the match is the weighted mean of the scores that matter, leaving out a score an area has no figure for; filters for flood zone, surface water, budget (for the house types switched on), station distance, conservation areas and places you care about; "strongest and weakest"; address-bar form of the criteria. 170 tests, including that the colour, the list and "why this colour?" agree, and benchmarks for the §15 timings (10,000 areas scored in well under 100 ms)
- [x] Map files carry every score (England and region), the distance to a station, conservation area, the centre of each area and the nearest place's name. Largest tile 124 KB of the 200 KB budget
- [x] Match shading drawn from feature state set in the browser (D27); areas that fail a filter are pale grey with stripes; high-contrast colours; legend with "Fails"
- [x] Criteria panel (starting point, must-haves, importance of each score, England or region), first-visit question, ranked list (in view or near a place, with the filters shown as chips that can be taken off), shortlist with notes, "why this colour?", places you care about with a ring on the map
- [x] Map and Matches share one map, so moving between them doesn't reload it; criteria stay in the address
- [x] Browser tests on phone and desktop sizes (69), including accessibility of the criteria, the list and the first-visit question
- [x] New map file published (2026-12-03; the live app ignores the new properties). The app deploys when the pull request is merged
- [x] Tap-to-place pins and the plot boundaries layer with tap-to-select, in the follow-up branch `phase-4/pins-and-plots` (below)

### Phase 4 decisions and notes (2026-12-03)

- **Area names** come from the nearest named OpenStreetMap place point within 1.5 km of an area's centre, otherwise the district. Many areas in a town share its name; the design's "near [street]" needs street names, which aren't in the v1 datasets yet.
- **An area with no price figure fails a budget filter** (it can't be checked), and says so in "why this colour?".
- **Filters only grey out areas on the match shading.** The other shadings (green space, prices) ignore them.
- **Larger areas and filters:** as drafted, the worst case is used (any part in a flood zone, the furthest station, any part in a conservation area). "Places you care about" is judged on Output Areas only, so it takes effect from zoom 13.
- **What's remembered:** the criteria live in the address bar and, once changed, in the tab's session storage. Nothing is stored before the visitor chooses. Shortlist and notes use local storage on the device. The privacy page says so.
- **Surface-water threshold reviewed, left as it is.** An area is marked when more than 10% of it is at the level. In the 12 boroughs, 30% of areas reach medium or high at that threshold (13% high). At 5% it would be 52%, at 20% 12%. The filter offers "Not high" (removes 13%) and "Low or none" (removes 30%). Lower thresholds would flag most urban areas; higher ones would miss real ponding along roads.
- **Map page JavaScript budget raised from 700 KB to 730 KB** (§15.2 and the browser test): this adds the match engine, criteria panel, list and shortlist, about 15 KB. On phones the criteria, the list and the first-visit question load only when opened; on a large screen the criteria are open from the start. Measured 712 KB.
- Features `match_engine`, `map_layers`, `area_panel`, `ranked_list`, `near_places`, `compare_within`, `starting_profiles` and `shortlist` are now live and gated by feature ID.
- **Review changes (2026-12-03):** the must-haves are collapsed tiles that open to their controls; budget is a typed range (from, to, either end optional: `650k`, `£650,000`, `0.65m`); every setting has an "i" button (on hover for a mouse, a window on touch); flooding reads "No high risk" and "Lowest risk only", with the zone in brackets; choosing a type of home while "All" is on picks just that type; drop-downs have room for their arrow; the page behind a dialog no longer scrolls.
- **What counts as a match:** an area passes the must-haves and its match is at least `criteria.min_match` in `metrics.yaml` (35, the start of the second band; draft, D7). Areas below it drop off the count and the list but keep their colour on the map. This is what lets the priorities change the count.
- **Second review (2026-12-03):** the starting-point list opens downward and is drawn in the theme (browsers that can style their own list; phones keep their own picker); info text stays on screen and is drawn as a card, not black; **light and dark colours** follow the device unless pinned in More or the layers panel (Appearance), including a dark background map; a number under 1,000 typed as a price means thousands (`650` is £650,000); the "See matching areas" button has room above and below; **a larger area is only greyed out when no part of it could pass**: neighbourhoods carry the best case of each filter figure (lowest flood zone, nearest station and so on) as well as the worst, and one that passes in its best case but not its worst stays coloured with a note to zoom in. This adds four properties to the larger areas in the map files (largest tile 128 KB of 200 KB), so the map file needs publishing again.
- **Third review (2026-12-03):** the first-visit window now introduces the product and the three steps above its question (a full landing page is still an option); the "what counts as a match" note sits under "How much each matters"; with nothing marked as mattering every area that passes the must-haves counts (so the count is the maximum), listed in no particular order with a note; **Output Areas now carry the nearest named street** from OpenStreetMap ("Addiscombe, near Clyde Road"; 7,677 different place and street pairs among 8,917 areas) so repeated names can be told apart; the map credits box opens above the legend. A bug I introduced in the credits button (its icon repeated four times) is fixed.
- **Settings (2026-12-03):** light and dark colours moved to a Settings page (linked from More), the system choice is labelled "System". The map file with street names and the larger-area best-case figures is published.
- Found while testing: a screen-reader-only radio button inside a scrolling panel scrolled the whole page when its label was clicked, so each such label is now its own positioning context.

### Pins and plot boundaries (2026-12-03)

- **Tap to place a pin.** In "Places you care about", "Or tap the map to drop a pin" puts the panel away (on a phone) and shows "Tap the map to place your pin" with Cancel (Escape also cancels; Enter places it at the centre for keyboard users). The pin is named "Pin near [area]" from the area under the tap and has the usual 5 km distance, which can be changed in the panel. It counts against the same limit as searched places, and can't be placed outside the preview.
- **Property outlines** (`plot_boundaries`, now live, free): thin outlines from zoom 16, drawn above roads and under labels, from the published `plots-202612.pmtiles`. Tapping one outlines it and shows a plot card above the area's panel: size in m² and acres, "indicative boundary, not a legal boundary and doesn't show who owns the land", and "Property reports for a plot are coming soon" (reports are phase 6a). The area under it is picked as well. The two HM Land Registry / Ordnance Survey credit lines are in the map credits whenever outlines are on. `plot_selected` is sent with a size band, never the exact size.
- Not done, on purpose: saving a plot to the shortlist and "This is my home" (My Home, later); a distance ring that can be dragged.
- **Review changes (2026-12-03):** the distance ring has a solid edge under a heavier, longer-dashed line (pale on the dark map); dark-mode map labels are pale with a dark edge; high-contrast colours moved from Layers to Settings, and Settings is in the header on a large screen; the filter chips in Matches are smaller with shorter wording; a console error (`querySourceFeatures` of undefined) came from a repaint timer firing after the map had been rebuilt (a theme change) and is fixed by clearing it. Map page JavaScript 722 KB.
- **Second review round (2026-12-03):** the desktop header has More (not Privacy or Settings); an area that fails a filter is a light grey wash at 60% (`legend.fail`, `fail_opacity`) over the map instead of stripes, so the map shows through; **Units** setting (metric or imperial) in Settings. Everything stays stored in metric, and units only change how a figure is shown and which choices a list offers. Shown figures are rounded to what a person would say ("1 mile" for 1.6 km, "3.1 miles" for 5 km, "400 m", "1.6 km"), imperial lists are quarter-mile and whole-mile steps, a value set in the other unit that is within 4% of a choice reads as that choice, and plot sizes show square feet. The failure texts, ring labels, chips, near-a-place list and plot card all follow the setting.
- **Third review round (2026-12-03):** "Grey: no figure" removed from the map key; the radius ring is a single heavy dashed line (no black or white edge); station distance is a short bar (`Any`, three set distances, `Custom`) with "miles" beside it when imperial, and Custom takes a typed distance (0.1 to 50, in km or miles); result rows lose the area code and the place in "based on N sales" (the code stays in the side panel), show strong scores in green and weaker in red (words stay, so colour isn't the only signal) and centre the match score; a sun-to-moon light/dark switch in the desktop top bar, in step with the Settings choice (still, if the visitor prefers less motion).
- **Fourth review round (2026-12-03):** desktop header order is Sign in, More, light/dark switch (right-most); icons on the types of home (all, detached, semi-detached, terraced, flats); "See matching areas" uses a new `strong` button style (dark on light, light on dark) so it stands apart from the plum choices; every layer choice has its description behind an "i" button like the criteria, instead of printed text.
- Tests: plot helpers (3, shared); browser tests for placing and cancelling a pin, tapping a plot, nothing drawn when zoomed out, credits and accessibility (12 across phone and desktop). The test map files have three made-up plots. The map page JavaScript is unchanged (717 KB).

### Phase 5 data, first part (2026-12-02)

- **Done and checked on real data:** deprivation (IMD 2025, by LSOA, scored nationally and by region), transport (nearest station within 5 km weighted 0.6, bus stops within 400 m weighted 0.4), conservation areas (inside when more than 10% of the area is covered), UK House Price Index (10,575 rows for the coverage districts, their regions and England, last months marked provisional). Rehearsal load passed at 261 MB of 400 MB.
- **Station distance** is capped at the 5 km search distance, so "5000" means none nearer. Larger areas show their furthest area.
- **New table** `uk_hpi` (migration `20261202213451`), one copy per data version, removed with old versions.
- **Crime (published as version 13):** 9.0 million located crimes over the 24 months to September 2026, anti-social behaviour left out. An area uses its own rate if it has at least 20 crimes, otherwise its neighbourhood's, then the wider neighbourhood's (§6.1). **Greater Manchester Police supplies no data**, so its 8,663 areas (4.9% of England) have no safety score. Forces missing some months (Gloucestershire, Cumbria) are scaled up to a full window. The gate allows up to 6% unscored.
- **Schools:** 20,087 open state schools; best result used per D6 (report card 3,366, legacy overall 6,603, legacy areas 2,939, named ungraded grade 4,075, distance only 3,104). Draft weights in `metrics.yaml`: the best three nearby of each kind, fading in a line to the radius, primary and secondary counting equally.
- **Amenities:** 175,000 places from OpenStreetMap (cafes, pubs, restaurants, shops, surgeries and others). Counted within 800 m, up to three per category. Parks are left out because green space covers them.
- **Overall score, grades and tags (published as version 15):** the weighted mean of each area's national percentiles (deprivation has weight 0), grades A 80+, B 65, C 50, D 35, E below. Tag rules are the blueprint's; the census figures they name are in `tag_measures` in `metrics.yaml`. In the covered districts: A 649, B 4,505, C 2,687, D 764, E 312 areas.
- **Plot boundaries (published with data version 16):** INSPIRE outlines for the 12 councils, 775,424 plots in `plots-202612.pmtiles` (36.5 MB, largest tile 29 KB, limit 500 KB), zoom 16 only. The 12 council zips are saved by hand into `data/raw/inspire/2026-12/files/`; the build refuses to publish with fewer than 12. The map doesn't draw them or support tapping yet: that comes with the match engine so one Netlify deploy covers both. `tiles.json` has an optional `plots` entry carrying the required Crown copyright wording. The licence uses (D10) still need checking before launch.
- **Still to do:** the crime trend table. Weights and thresholds stay drafts until D7.

### Draft values to review
Chosen so the files are complete; each is marked DRAFT in `metrics.yaml`.

- Match score weights are equal, with deprivation not counted unless chosen (D7).
- Starting profile weights, as drawn in the design.
- "At a glance": a strength at 70 or more, worth a look at 30 or less.
- My Home: "about the same" crime means within 5%; the order of dashboard cards for each relationship (D19, D20).
- A subscription with a missed payment gets free access for now; to be settled in phase 7.
- Request limits: 120 a minute for ordinary API routes, 20 for reports, polygon search and data-issue reports. Checked before limits are switched on.
- Error reports are sent without asking (no cookies, no personal data); analytics only after consent, and only from the live site.
- Privacy page wording, including having no contact address until testers are invited.
- If the request counter can't be reached, requests are allowed. If limits are on but not set up, API requests fail.

### Map page size with error reporting (2026-12-01)
670 KB of the 700 KB budget, now measured by a browser test as downloaded on a first visit. Analytics code loads only after consent and isn't counted.

### Map page size and speed (2026-12-01)
Slow 4G and a 4x slower processor (§15.1), five cold loads each, headless Chromium, real published tiles, local server.

| Map library | Code downloaded (gzipped) | Map drawn (median) |
|---|---|---|
| MapLibre 6.20.0 (current) | 625 KB, of which the library is about 460 KB | 7.0 s |
| MapLibre 5.24.1 (trial, not kept) | 436 KB | 5.7 s |
| Budget (§15.2) | 450 KB | 3 s |

- The current library alone is over the size budget.
- Neither meets the 3 s budget. The page loads its pieces one after another, which phase 3 should address.
- **Decision:** stay on MapLibre 6, the current version, and raise the size budget to 700 KB (§15.2). The 3 s target stays.

## Decisions

| Date | Decision |
|---|---|
| 2026-11-28 | D15: code licence is all rights reserved |
| 2026-11-28 | D16: investor demo target is 1 February 2027, at about 15 hours a week |
| 2026-11-28 | D17: repo goes private after the demo or after significant progress |
| 2026-11-28 | The product name is set in one place, as it is likely to change (D1) |
| 2026-11-29 | Working name is WhereRoost; final name and domain still open (D1) |
| 2026-11-29 | D6: school scores use the report card, then older grades, then distance only |
| 2026-11-29 | D3: the demo covers 12 south London and Surrey boroughs and districts |
| 2026-12-02 | D28 decided: area medians and shading under an app-only lock; individual sold prices in their own map files so a server check can be added later; the last 3 months of sold prices are free, older ones Starter and above |
| 2026-11-29 | D4: the prototype is hosted on Netlify free for now; its server region is revisited before real users |
| 2026-12-01 | Stay on MapLibre 6; map page size budget raised to 700 KB |
| 2026-12-03 | Map page size budget raised to 730 KB for the match engine (§15.2) |
| 2026-12-01 | Domain whereroost.co.uk bought |
| 2026-12-01 | D12: support address is `support@whereroost.co.uk`, forwarded by Cloudflare Email Routing |
| 2026-11-30 | Design direction: soft rounded style, plum accent, green match colours (darker is closer) with a high-contrast option |
| 2026-11-30 | Bottom navigation on mobile, side panels on desktop, tabbed reports and My Home |
| 2026-11-30 | Map layers: one shading plus up to three on top |
| 2026-11-30 | D9 (part): key figures free; price layers in Starter; planning applications Premium; one-off passes |
| 2026-11-30 | Register interest replaces the willingness-to-pay prompt; nothing personal collected |
| 2026-11-30 | Added starting profiles and a free shortlist; noise and travel times brought forward |
| 2026-11-30 | D16: the demo date is a target, not fixed |
| 2026-11-29 | D27: map colours are worked out in JavaScript by the shared scoring function and set as `feature-state` |
| 2026-11-29 | D26: "near places" measures to the area's centre, calculated in the map expression |
| 2026-11-29 | Supabase key variables use Supabase's names: publishable key and secret key |

### My Home: saving a home (phase 6b, step 1, 2026-12-04)

- **"This is my home"** on the plot card (`home_local_save`, now live, `cost: none`). It saves one home in the browser only (key `home.v1`): its Output Area code, tap position, nearest place and plot size. It needs the area under the plot to be an Output Area (close in), because that code is the only thing the dashboard will ever send to the server. `home_saved` is sent with `storage: browser, entry: plot`.
- **My Home page** shows the saved home and "Forget this home", or says how to save one. A damaged saved value is ignored, not shown.
- **The saved home stays on the map.** Its plot outline keeps an orange highlight (orange so it isn't mistaken for the green match colours or the plum selection), and an orange house marker shows at every zoom. Tapping the marker brings the map in close and opens the home's plot card. The marker's picture is added as soon as the style loads: adding it on demand left it unplaced until the map next moved. Found on the way: clearing a selected plot while tiles were still loading left its outline behind, now fixed.
- **Tapping the marker also picks the area.** The map flies in close, then selects the area under the home, so the right-hand panel shows the home's plot card and its own area, not the wide one it was zoomed out on.
- **Home limit.** `home_local_save` is now a limit (1 on every plan, in `plans.yaml`) instead of on/off. Once the browser holds that many homes, "This is my home" is no longer offered on other plots; a home can be forgotten on the My Home page. In `next dev` everything is allowed by design (`lib/entitlements.ts`), so the limit only shows in a production build.
- **Dashboard cards are in place with no data yet.** Recent sales, local price trend, recorded crime, schools, flood risk and conservation, and council planning, in the owner's order from `metrics.yaml`. Each says what it will show, where the figures will come from, and "Coming soon". `home_dashboard` is now live (the layout); the figures follow in later steps.
- Not yet (later steps of 6b): the dashboard cards and `/api/home/summary`, "Areas like mine", council planning link, "Report a data issue", saving from a report or an address search, the first-visit explainer and `/help`.

### My Home: the summary route and first cards (phase 6b, step 2, 2026-12-04)

- **`GET /api/home/summary?oa=`** (free, public, rate-limited by the proxy): takes only an Output Area code (anything else is a 400) and returns the sales card and the price-trend card for it, with `Cache-Control: public, s-maxage=3600`. It reads the database from the server through `lib/db.ts` (`DATABASE_URL`, pooler, `prepare: false`), which meant adding `DATABASE_URL` to the allow-list in `next.config.ts`. Netlify already has it (see `docs/ops/service-setup.md`).
- **Sales near the home:** sales within `home.sales_radius_m` of the area's population-weighted centre over the last `prices.window_months`; a typical price (rounded to £1,000) only with at least `prices.min_sales` sales, with its basis; the eight most recent listed with date, price, type and street only (never a house number).
- **Local price trend:** the council area's UK HPI for all homes and each type, the latest average price rounded to £1,000, the change over the year, and a note that the latest months are provisional.
- The rules live in `packages/shared/src/home-summary.ts` (Vitest). Tried against the real database: about 1.2 s on a cold call, 77 sales and the right trend for a test area.
- Cards show "Loading…", then the figures, or "We couldn't load this just now" with "Try again". Crime, schools, designations and council planning are still "Coming soon".
- **Cache key:** the response carries the data version, but the URL doesn't, so the CDN cache is a one-hour time window rather than keyed to the version (§7). Revisit when the version can be added to the URL.

### My Home: tabs and charts (phase 6b, step 3, 2026-12-04)

- **Tabs**, from the mobile design: Summary (default), Prices, Safety, Schools, Property and "Trackers · soon". They scroll sideways on a narrow screen and move with the arrow keys. The data cards now sit in their tabs; the other tabs hold "Coming soon" cards (and "Planned" ones for live flood warnings, the energy certificate, brownfield sites and trackers).
- **Summary** has an "At a glance" grid of six key figures that open their tabs (council-area average price, typical nearby price, and Safety, Schools, Property and Trackers as coming soon), the latest three nearby sales with "See all nearby sales", and a "Thinking of moving?" card whose "Find areas like mine" button is disabled and says coming soon. Every other tab has "Back to summary".
- **Charts lead into the data.** Prices has a line chart of the council area's monthly average price (type buttons; moving over it or using the arrow keys picks a month; "See monthly figures" opens the table, which follows the pick and can pick back) and a dot chart with one dot per nearby sale (type buttons narrow chart and list together; picking a dot opens the full list at that sale; a line marks the typical price). The route now returns every sale in the window (up to 300, the median still uses them all) and 60 months of the index.
- **Chart rules** (dataviz skill): one series in the brand colour, a hairline grid, a 2px line, 4px dots with a surface-coloured ring, values in text (never coloured), the numbers always reachable in the table, hit areas of 24px. Very high sales (more than three times the middle spread above the top) are drawn as hollow dots at the top edge, with a note, so they don't squash the rest. The palette validator is for categorical sets; for this single brand colour it passes the contrast check (3:1 on the light and dark surfaces).
- **Why the map page got bigger, and the fix.** Adding these pages pushed the map page's first-load JavaScript over its limit, because the navigation links fetched the other pages ahead of time and those fetches counted. The navigation links no longer prefetch, which took the first visit from about 731 KB to about 712 KB, so the 730 KB budget stays (it is no longer raised to 735 KB). The cost is a short wait the first time someone opens My Home, Matches or More.

## Risks

- **Demo date and scope.** 15 hours a week to 1 February 2027 is about 140 hours, or 3.5–4.5 focused weeks. §12.2 estimates Stage 0 at 10.5–13.5 focused weeks, and the design has since grown (layers, tabbed reports, profiles, shortlist, previews). The date is a target (D16); re-estimate after the first working version.
- **Netlify credits.** 135 of the month's 300 were left on 2026-12-01, resetting on 29 December. Each production deploy costs 15, so about nine more. Batch app changes into fewer pull requests, and note that changes to docs, data or `etl/` alone don't trigger a build (the ignore rule in `netlify.toml`).
- **Server distance.** Netlify free runs server code in the US while the database is in London (E7). Keep database calls per page few, and revisit before real users (D4, D5).
- **Map speed.** Recolouring the whole coverage and testing on a mid-range Android are still unproven (E2). Check both in phase 3 with the LSOA layer, and before the demo.
- **Estimates predate the design.** §12.2 doesn't yet include the added design features.

## My Home: recorded-crime trend (phase 6b, step 4, 2026-12-04)

- **Data pipeline:** `crime.trend` makes a `crime_trend` table from the crime records already loaded: the latest 12 months against the 12 before, as a rate per 1,000 residents. An area uses its own crimes only if both periods have at least 20, otherwise its neighbourhood's, then its wider neighbourhood's, otherwise there is no trend (§6.5). A force that missed months has its crimes scaled up for that period and the row is flagged. Three new pytest cases cover the periods, rolling up and the gap scaling. The gate now also fails if any published trend rests on fewer than 20 crimes in a period, or fewer than half the areas have a trend.
- **On the real data (a copy, nothing published):** 53,304 areas use their own figures, 112,217 their neighbourhood's, 4,118 their wider neighbourhood's, and 8,966 have no trend (Greater Manchester supplies no data, plus areas with too few crimes). 10,844 have the gap flag.
- **Decision:** the blueprint's `crime_oa_month` (by month and category, about 50 MB) is replaced by `crime_trend`, one row per area (§5 updated). The dashboard only shows the two totals, and categories are never shown.
- **Database:** new migration `20261204155044_crime_trend.sql` (applied 2026-12-04) and the publish step loads the table with each data version.
- **Route and screens:** `/api/home/summary` returns a `crime` card. The Safety tab shows "Higher / Same / Lower", the sentence (up or down by a percentage, within 5% counts as the same), both periods as bars from zero with rates and counts, the geography, the gap note and the police.uk caveats. Without enough crimes it says so plainly. The Safety tile on the Summary tab shows the same word.
- **Not done yet:** (both done in 0.16.0 below) a specific message for police forces that supply no data (Greater Manchester shows the general "not enough" text); the crime trend is not yet one of the "new since last visit" items.
- **Published:** migration applied and data version 23 published on 2026-12-04 (264 MB of 400 MB; `crime_trend` 1.8 MB). Checked through the real route.

### Crime types and good/bad arrows (added to the crime-trend step, 2026-12-04)

- **Types of recorded crime:** a second Safety card lists the 13 counted types with their count, share and the count the 12 months before, at the same area as the trend. A change is called only where both years have at least `min_type_count` (10, draft) crimes of that type. Stored as a JSON `types` column on `crime_trend` (migration `20261204162202`).
- **Arrows:** lower crime is a green down arrow, higher is a red up arrow, about the same is neutral, always with the word. This is an exception to the design rule that changes aren't coloured good or bad; §18 now says so.
- **Published:** migrations `20261204162202` (applied empty by mistake, because `supabase migration new` hung when piped) and `20261204164047` (adds the column), data version 26 (274 MB of 400 MB), checked through the real route.
- **Ideas not built:** a 24-month monthly chart, comparison with the council area and England, outcomes of crimes, crimes within 500 m (left out: locations are anonymised).

### Crime: months, comparison and outcomes (2026-12-04)

- **Month by month:** 24 monthly counts for the trend's area, as a line from zero with a table behind it that follows the pick (the price chart's pattern). A month in which a police force supplied nothing is a gap in the line and "Not supplied" in the table, not a zero.
- **Comparison:** the area's rate for the latest 12 months against its council area and England (same measure, same period), with "higher than / about the same as / lower than" in words, arrow and colour. Decision: it sits **inside the Recorded crime card** (one place, one rate) rather than on every card. Per-type comparison is not built. A council area whose force supplies no data (Greater Manchester) has no rate and is left out of England's rate, and the card says so.
- **How crimes were dealt with (outcomes):** the police's last outcome for the crimes of the **earlier** 12 months (the latest year's are mostly still under investigation), in seven plain groups defined in `metrics.yaml` (`crime.outcome_groups`, draft wording). Shown only with at least 20 crimes. Not a court result. To be reviewed by the owner: keep or drop.
- **Fix:** the trend scaled a force's crimes by months that had crimes in them; it now uses the months the force actually supplied (`crime_coverage`), as the safety score already did. The published rates for forces with quiet months were slightly high.
- **Migration:** `20261204172500_crime_trend_more.sql` (`monthly`, `lad_rate`, `england_rate`, `outcomes`), written by hand because `supabase migration new` hangs when its output is piped.
- Left out by decision: crimes within 500 m (police locations are anonymised).
- **Applied and published:** migration applied; data version 28 published (291 MB of 400 MB); checked through the real route (monthly counts, council/England comparison and outcomes all returned).


### New since your last visit, no-data message and the version log (v0.16.0, 2026-12-04)

- **New since your last visit** (`home_whats_new`, free, now `live`): the browser remembers what the dashboard last showed for the saved home (`home.visit.v1`: the day, newest sale, newest price month, newest crime month and the crime direction) and the summary shows what is newer: new sales, a newer month of prices or crime, and a changed crime trend. Compared by newest figure, not by date of visit, so a sale that reaches the register late still counts. Nothing is sent. Nothing shows on a first visit; "Nothing new since then" when nothing changed; a different saved home starts again. **Decision:** the blueprint listed this as Stage 1 (phase 10) with account-saved homes; the owner asked for the free browser version now, so only that is built. Account-saved homes (`saved_homes.last_viewed_at`) remain Stage 1.
- **Police forces that supply no data:** the route now says whether any area in the council area has a crime trend; if none does, `crime.noForceData` is true and the Safety tab and tile say the force doesn't supply data, instead of "not enough recorded crime". Needs no migration or republish.
- **Version log:** `packages/shared/versions.yaml` has an entry for every merged pull request, backfilled from #1. Two outputs come from it with `pnpm generate`: the **public log** (`/versions`; only items marked new, improved or fixed that a person could notice in the app, so no decisions, documents or data work, and releases with nothing to show are left out) and the **full internal notes** `docs/release-notes.md` (every version, all changes, and what the public log shows). `pnpm generate --check` (run in tests) fails if either is stale. The repo is public, so the internal notes are not secret, only not shown in the app. Rule: major stays 0 in alpha; a feature or visible change bumps the minor, a fix, docs-only or behind-the-scenes change bumps the patch. Shown at `/versions` and linked from More. The header shows `v<version>` in place of the "Preview" badge. CI (`scripts/check-version-bump.mjs`) fails a pull request whose top version isn't higher than main's; a Vitest test keeps the log in order and matching the root `package.json`. Added to CLAUDE.md.
- **Next.js agent rules:** `apps/web/AGENTS.md` is written by `next dev`; it is now committed so the tree stays clean.
