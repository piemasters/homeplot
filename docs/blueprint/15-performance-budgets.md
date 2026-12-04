# 15. Performance Budgets

The product is a map used mostly on phones, so it has to feel instant on an ordinary phone, not just on a developer's laptop. These budgets are checked in CI so performance can't quietly slip as metrics and features are added.

## 15.1 Reference device
A mid-range Android phone on 4G: Lighthouse's default mobile throttling (simulated slow 4G, 4× CPU slowdown). Test manually on a real mid-range Android and an older iPhone before each demo or release.

## 15.2 Budgets

| What | Budget | How it's measured |
|---|---|---|
| Map page: first data layer visible | **≤ 3 s** | Playwright timing (map `idle` after first areas tile) under throttling |
| Content pages (area, street, home dashboard, methodology, pricing): LCP | ≤ 2.5 s | Lighthouse CI |
| Interaction responsiveness (INP) | ≤ 200 ms | Lighthouse CI / PostHog web vitals |
| Layout shift (CLS) | ≤ 0.1 | Lighthouse CI |
| Criteria change → map recoloured | ≤ 100 ms | Vitest benchmark of scoring the loaded areas + manual check on a phone |
| Criteria/view change → ranked list updated | ≤ 200 ms for the top 20 of the loaded features | Vitest benchmark |
| Map page JavaScript (gzipped, first load) | ≤ 735 KB including MapLibre (raised from 730 KB on 2026-12-04: the map page's own code didn't change, but adding the home dashboard moved the shared code around and the first visit grew by about 1 KB, which went over a limit that was already about 0.5 KB from full; the bigger saving is the larger-screen criteria panel, to be looked at in the performance review; raised from 450 KB on 2026-12-01: MapLibre GL JS 6 alone is about 460 KB, and staying on the current version was preferred; raised from 700 KB on 2026-12-03: the match engine, criteria panel, ranked list and shortlist add about 15 KB, and on a large screen the criteria panel is open from the start. On phones the criteria, the list and the first-visit question load only when opened) | A browser test in CI (`e2e/size.spec.ts`) that adds up what a first visit downloads. Code loaded only after consent isn't counted |
| Other pages' JavaScript (gzipped) | ≤ 150 KB | A browser test in CI like the map page's, added with the first content pages |
| Areas map file: single tile | ≤ 200 KB max, ≤ 80 KB average | ETL publish gate (§4) |
| Plots map file: single tile | ≤ 500 KB max | ETL publish gate |
| API: area panel (CDN-cached) | p95 ≤ 300 ms | Sentry performance |
| API: home dashboard (`/api/home/summary`, CDN-cached) | p95 ≤ 300 ms | Sentry performance |
| API: polygon search, report data | p95 ≤ 1 s | Sentry performance |
| My Home: value tracker and timeline | p95 ≤ 1 s | Sentry performance |
| My Home: flood alert delivery _(v1.5)_ | ≤ 30 min from the EA publishing a warning to the email being sent | Alerts worker timing in Sentry |
| PDF generation (worker, Stage 1) | p95 ≤ 8 s | Sentry performance |

## 15.3 How the budgets are kept
- **Map file attributes:** only metrics with `in_tiles: true` in `metrics.yaml` go into the areas file.
  - Percentiles are rounded to integers (0–100) and median prices to the nearest £1k.
  - Sample sizes are capped at 99 ("99+").
  - Adding a metric to the map files is a deliberate choice, and the tile-size check shows its cost.
- **Lazy loading:** the drawing tools (`terra-draw`), Recharts, report components and the criteria editor's advanced options load only when first used.
- **Fonts and images:** one variable font, self-hosted and subset. Images through Next's image handling.
- **Map style:** a minimal set of background-map layers. Data layers use simple fills, with no per-feature images.
- **CI gates:**
  - Lighthouse CI runs on the map page, one place page, the home dashboard and the pricing page.
  - Page size is checked by a browser test (`e2e/size.spec.ts`), and Lighthouse CI also runs on the map and privacy pages: accessibility (≥ 95) and layout shift (≤ 0.1) fail the build; largest paint and blocking time are warnings until the 3 s target is met.
  - The ETL publish gate checks tile sizes, using per-tile size statistics from `pmtiles` / `tippecanoe` output.
  - Failing any budget fails the build or the publish.
- **Budgets can change**, but only deliberately: edit this file and the CI thresholds in the same pull request, with the reason.
