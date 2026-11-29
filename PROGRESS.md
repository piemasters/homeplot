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
- [ ] E2: colouring speed on a phone
- [x] E3: `.pmtiles` read from R2
- [x] E4: coverage area fits in 400 MB (12 boroughs measured at 156 MB, D3)
- [ ] E5: INSPIRE plot tile size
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
- [ ] Mobile wireframes and brand basics recorded in §18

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
| 2026-11-29 | D4: the prototype is hosted on Netlify free for now; its server region is revisited before real users |
| 2026-11-29 | D26: "near places" measures to the area's centre, calculated in the map expression |
| 2026-11-29 | Supabase key variables use Supabase's names: publishable key and secret key |

## Risks

- **Demo date.** 15 hours a week to 1 February 2027 is about 140 hours, or 3.5–4.5 focused weeks. §12.2 estimates Stage 0 at 10.5–13.5 focused weeks. Scope or date needs to change (see D16).
- **Server distance.** Netlify free runs server code in the US while the database is in London (E7). Keep database calls per page few, and revisit before real users (D4, D5).
