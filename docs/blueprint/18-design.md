# 18. Design

The investor demo (§11.7) is judged as much on look and feel as on data, so design is its own step: **phase 0c**, finished before phase 3 (§12.3). Keep it lightweight. The aim is a clear, consistent direction, not pixel-perfect mockups of every screen.

**Done (2026-11-30).** The agreed direction, with images of the key screens, is in [design-decisions.md](../design/design-decisions.md). The list below is what was covered; trackers and the moving plan (item 10) are still to be drawn before phase 10.

## 18.1 Deliverables (before phase 3)

**Mobile wireframes first**, then the desktop adaptations, for:

1. **Map home:** search bar, entry to the criteria sheet, legend, coverage mask, first-visit hint.
2. **Criteria sheet** (full-screen on mobile):
   - hard filters (flood, price by type, station distance, conservation areas)
   - importance sliders (0–3)
   - "near places I care about" pins
   - "compare within England / my region" toggle
3. **Map with matches:** 5-band legend; greyed-out areas that fail a filter; pins with distance rings.
4. **Bottom sheet** in its three heights (peek / half / full) over the map. The ranked list is the **Matches** tab, with the shortlist.
5. **Ranked list row** and the **area panel**, including "why this colour?" and the "based on N sales" labels.
6. **Plot card**, shown when a boundary is tapped at zoom 16+.
7. **Street report**, on screen and as the **A4 print layout**.
8. **Methodology**, **pricing** (Find and My Home, each Free / Starter / Premium, plus the bundle; "coming soon" in Stage 0) and **sign-in** (email code).
9. **My Home:** the "this is my home" action on the plot card and property report, and the **home dashboard** (a stack of cards: recent sales, price trend, crime trend, school inspections, designations), with an empty state for cards that don't have enough data. Also the council planning link and the "Find areas like mine" action. Stage 1 screens (relationship setting, "new since last visit", value tracker, timeline, watch settings, notification list, reminders, digest email) can wait until phase 10.
10. **Home trackers and moving plan** (phase 10; wireframe before then):
    - **Trackers area for a home:** what's due next at the top, then all trackers. Adding one is "pick a type or create your own". Ticking one off shows when it's next due.
    - **Moving plan:** a vertical timeline grouped by stage, with key dates at the top that the user can edit, a progress indicator, tasks with tick boxes, and "add a task" in each stage. Overdue tasks use the warning token, not a data colour.
    - **The hand-over moment:** ticking "pick up the keys" ends with a short "welcome home" screen that leads into My Home.
11. **First run and help:** a short first-visit explainer of the two parts ("find where to live" and "keep an eye on your home"), and a plain `/help` page with an FAQ and a support contact.
12. **States:** loading, empty ("no areas match: loosen a filter"), not covered, offline and error.

**Brand basics:**
- **Name:** uses the working name until D1 (§16) is decided; keep the logo easy to swap.
  - The name is likely to change, so it's set once in `packages/shared/brand.yaml` (with the short name, domain and support email when known). The UI, page metadata, PWA manifest, reports and email templates read it from there.
  - Package names, database objects, environment variables, storage keys and analytics events don't include the name.
- **Logo:** a simple wordmark plus a square icon that works at 16 px (favicon) and 512 px (PWA / app icon).
- **UI colour palette:** primary, neutral greys, success, warning and danger, all as shadcn/Tailwind theme tokens.
- **Typography:** one variable font, self-hosted and subset (§15).
- **Voice:** plain English, neutral about places. Never stigmatise an area (§6.3).
  - Use consistent terms from a short glossary: "match %", "area", "plot", "indicative boundary", "based on N sales", "my home", "index-based estimate".

## 18.2 Colour rules: brand vs data
- **The match palette is reserved.** Five bands, light to dark, so darker always means a closer match:

  | Band | 0–34 | 35–49 | 50–64 | 65–79 | 80+ |
  |---|---|---|---|---|---|
  | Default | `#f2edd5` | `#cbdc9c` | `#85bd84` | `#35805f` | `#124a38` |
  | High contrast | `#fde725` | `#5ec962` | `#1c807b` | `#3b528b` | `#440154` |

  Areas that fail a filter are light grey (`#d4d4d4`) with a hatch.
- **High contrast** is a user setting (More). The default palette is easier to read at a glance but less distinct for some colour-blind users; test both with a colour-vision simulator on the real map.
- **Other shadings** (house prices, recorded crime, and the green-space score until the match exists) use one blue ramp (`#d6e6f8`, `#9ec5ee`, `#5a9ad8`, `#2468b0`, `#0e3f7a`), so they're never mistaken for the match. It starts clearly blue, so even the lowest band reads as colour and not as grey (changed 2026-12-02 after testing on a phone). The match's green palette is used only for the match: a score tile in the area panel takes the colour of whatever the map is coloured by.
- **Brand primary is plum `#74355F`**, distinct from every band and the grey. Pins, buttons and the selected outline use it.
- **Water overlays on the map** (flood zones 2 and 3, surface-water risk) are drawn so they can't be mistaken for each other or for a shading: flood zones as deep-blue stripes with a white edge, surface water as a see-through teal wash. Both read as water. The legend names each one. Warnings in the area panel's text use the warning token with an icon and words, never colour alone.
- **Charts** use the brand colour for "here" and grey for the comparison, never the match palette. Rises and falls aren't coloured as good or bad, apart from flood warnings and the recorded-crime trend (decided 2026-12-04: fewer crimes is green with a down arrow, more is red with an up arrow, and no change has neither; the arrow and the word always show too, so colour is never the only signal).
- **Background map:** a light, low-saturation style with readable roads, stations and place names. Dark mode is optional later (§4 background-map flavours).
- **Colour is never the only signal.** The legend has labelled bands, and the panel states the match % in text. Filtered-out areas have a hatch as well as grey. Contrast meets WCAG 2.2 AA (§6.2).
- The match palettes and band breaks live in `packages/shared` (generated from `metrics.yaml` legend settings), not in the theme, so the map, legend, list and reports all match.

## 18.3 Layout & interaction rules
These add to §8.

- Thumb-reachable primary actions (bottom of the screen on mobile). Tap targets ≥ 44 px.
- The map is always visible behind the bottom sheet at peek and half height; the criteria sheet covers it fully.
- **Version:** the top bar shows the version (`v0.N.P`, linking to the version log at `/versions`, which More also links to) in place of a "Preview" badge. The log is `packages/shared/versions.yaml`; every merged pull request adds an entry (CLAUDE.md, Versioning).
- **Navigation:** a bottom bar on mobile (Map, Matches, My Home, More) and a top bar on desktop (Map, My Home, How it works, Pricing, sign-in).
- **Mobile map:** search at the top, active filters as removable chips, the legend and a small bottom sheet, leaving most of the map visible.
- **Desktop:** a left panel switching between Matches, Criteria and Layers, and a right panel for the selected area. Filters are shown in the panel, not over the map.
- **Tabbed content** (reports, My Home) follows §6.7.
- Criteria changes apply live, with no "Apply" button. The button at the foot of the criteria sheet only closes it and shows how many areas match. Recolouring is instant (§15).
- Motion is short and functional; respect `prefers-reduced-motion`.
- Reports are designed print-first (A4 margins, page breaks between sections), then adapted for screen.

## 18.4 Tools & where things live
- **Tools:**
  - **Figma**, on the free plan (§17 A10).
  - Or pen sketches turned into **HTML mockups** built with shadcn components. Claude Code can produce these quickly, and they become the real components.
- **Where things live:**
  - Wireframe exports and decisions: `docs/design/` (PNG exports plus `design-decisions.md`, which records palette, font and key layout choices with dates).
  - Logo and icon source files: `apps/web/public/brand/`.
  - Theme tokens: in the web app's Tailwind/shadcn theme. The data palette stays in `packages/shared`.

## 18.5 Check (end of phase 0c)
- Walk through the demo script (§11.7) on the phone-sized wireframes. Every step has a screen and the flow makes sense.
- The brand primary is visibly distinct from all 5 match bands and the filtered-out grey.
- Record the agreed direction in `docs/design/design-decisions.md`.
