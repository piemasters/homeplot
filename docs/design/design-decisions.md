# Design decisions

Agreed direction for phase 0c ([§18](../blueprint/18-design.md)). The images are mock-ups: scores, prices and statistics are made up, and plot shapes are illustrative rather than real boundaries. Area boundaries: Office for National Statistics. Roads: Ordnance Survey. Contains OS data © Crown copyright and database right 2026. Open Government Licence v3.0.

## Brand

| Item | Decision | Date |
|---|---|---|
| Style | Soft, rounded cards and buttons on a warm off-white. Calm rather than vivid | 2026-11-30 |
| Primary | Plum `#74355F`; soft `#F4E9F0` | 2026-11-30 |
| Text | Ink `#1F2421`; muted `#59615D`; lines `#E3E2DD`; background `#FCFBF9` | 2026-11-30 |
| Status | Success `#1F6B45`, warning `#8A5200`, danger `#B3261E`, always with an icon and words | 2026-11-30 |
| Second plan colour | Deep green `#124a38` for Premium | 2026-11-30 |
| Type | Figtree, one variable font, self-hosted in the product | 2026-11-30 |
| Logo | Lower-case wordmark with the second half in plum; roof-and-dot icon ([icon.svg](brand/icon.svg)). The name is a working name (D1) | 2026-11-30 |
| Voice | Plain, friendly and neutral about places | 2026-11-30 |

## Colour

- **Match:** five greens, light to dark, so darker means a closer match. Failed filters are hatched grey. A high-contrast setting swaps in a more distinct set. Values are in §18.2.
- **Other shadings:** one blue ramp, from `#d6e6f8` to `#0e3f7a` (it was a paler slate-blue; changed 2026-12-02 because its lowest band looked grey). Until the match exists the green-space score uses it too, so the green palette stays the match's alone.
- **Water overlays:** flood zones as deep-blue stripes with a white edge, surface water as a see-through teal wash (they were brown and orange hatching).
- The first proposal (the viridis ramp) was dropped because yellow didn't read as the best result.
- Checked by calculation: the plum differs clearly from every match band and the grey, white text on it is 8.7:1, and the match bands get steadily darker. Under simulated colour-blindness, neighbouring bands remain different but less distinct than with viridis, hence the high-contrast setting.

## Layout

| Item | Decision |
|---|---|
| Navigation | Bottom bar on mobile (Map, Matches, My Home, More); top bar on desktop |
| Mobile map | Search, removable filter chips, one-row legend, small bottom sheet |
| Desktop | Left panel (Matches, Criteria, Layers), map, right panel for the selected area |
| Criteria | Two-by-two "must have" tiles, importance as four-step controls, starting profiles |
| Layers | One shading plus up to three on top; icons identify markers |
| Reports and My Home | Tabs with an overview first; charts and key figures, then full data |
| Paid features | Key figures free; locked detail uses placeholders, with a full labelled example and "Register interest" |
| Not yet built | Marked **Coming soon**, or **Planned** if distant |

## Screens

### Starting profiles
![Starting profiles](screens/mobile-profiles.png)

### Map, matches, criteria and area
![Map, matches, criteria and area](screens/mobile-map.png)

### Shortlist
![Shortlist](screens/mobile-shortlist.png)

### Map layers
![Map layers](screens/mobile-layers.png)

### Street view, plot card and report
![Street view, plot card and report](screens/mobile-street.png)

### Report tabs and plan access
![Report tabs and plan access](screens/mobile-report.png)

### Full data
![Full data](screens/mobile-full-data.png)

### My Home
![My Home](screens/mobile-my-home.png)

### Pricing, passes and previews
![Pricing, passes and previews](screens/mobile-pricing.png)

### First visit
![First visit](screens/mobile-first-visit.png)

### Sign-in
![Sign-in](screens/mobile-sign-in.png)

### How it works, help and data issues
![How it works, help and data issues](screens/mobile-help.png)

### Loading, empty and error states
![Loading, empty and error states](screens/mobile-states.png)

### High-contrast setting
![High-contrast setting](screens/high-contrast.png)

### Desktop: matches
![Desktop: matches](screens/desktop-matches.png)

### Desktop: criteria and area
![Desktop: criteria and area](screens/desktop-criteria-area.png)

### Desktop: layers
![Desktop: layers](screens/desktop-layers.png)

### Desktop: report
![Desktop: report](screens/desktop-report.png)

### Desktop: My Home
![Desktop: My Home](screens/desktop-my-home.png)

### Desktop: pricing
![Desktop: pricing](screens/desktop-pricing.png)

### Street report, A4 print
![Street report, A4 print](screens/print-street-report.png)

## Walk-through of the demo script (§11.7)

| Step | Screen |
|---|---|
| 2. Set criteria | Starting profiles; criteria |
| 3. England or my region | Criteria (compare toggle); map |
| 4. Top result and "why this colour?" | Matches; area panel |
| 5. Zoom to a street, tap a plot | Street view and plot card |
| 6. Street report and PDF | Report; A4 print |
| 7. Methodology | How it works |
| 8. My Home | "This is my home"; summary; "Find areas like mine" |
| 9. Business model | Pricing and register interest |

Step 1 is spoken. Testers need Premium access (§12.3, phase 6a) so the full report shows.

## Still open
- Home tracker and moving plan screens (before phase 10).
- The compare, draw-an-area, saved-search and alert screens exist only as previews.
- Check the palette with a colour-vision simulator, and tap targets and contrast with automated accessibility tests, when built.
- The real background map must show roads, stations and names clearly.
