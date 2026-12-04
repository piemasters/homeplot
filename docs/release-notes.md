# Release notes (internal)

Generated from `packages/shared/versions.yaml` by `pnpm generate`. Do not edit. Newest first, every merged pull request.
The public log in the app (`/versions`) shows only what a person can notice, marked here as **In the public log**. This repository is public
(§11.9), so nothing sensitive goes in these notes: no secrets, tester names, emails, feedback or investor details.

## v0.16.0 · 2026-12-04 · #29

**New since your last visit, and a message where crime data is missing**

- My Home now says what has changed since you last looked, for example new sales nearby, a newer month of prices or crime, or a change in the crime trend. It is remembered in this browser only.
- Where the police force for your area doesn't supply crime data (Greater Manchester, for one), the Safety tab and the summary now say so, instead of saying there is too little crime.
- Added this version log, with a link from the More page, and the version number in the header.

**In the public log:**

- new: See what is new since you last looked at your home: new sales nearby, a newer month of prices or crime, or a change in the crime trend. It is remembered in your browser only.
- new: A version log, linked from More, and the version number in the header.
- improved: Where the police force for your area does not supply crime data, My Home now says so instead of saying there is too little crime.

## v0.15.0 · 2026-12-04 · #28

**Recorded crime on the My Home dashboard**

- A recorded-crime trend for the area around your home, against the 12 months before, with an arrow, a word and green or red so colour is never the only signal.
- A types of crime card, a month-by-month line for the last 24 months, and a comparison with the council area and England.
- A draft card on how crimes were dealt with. Months a police force didn't supply show as gaps, not zeros.
- Small areas use their neighbourhood's figures when they have too few crimes, and the card says so.

**In the public log:**

- new: Recorded crime for the area around your home, compared with the year before, with an arrow, a word and green or red.
- new: Types of crime, a month-by-month chart for the last 24 months, and a comparison with your council area and England.
- new: A draft card on how crimes were dealt with.

## v0.14.0 · 2026-12-04 · #27

**Home summary, recent sales and price trend**

- A summary service for My Home that takes only an area code, never an address, and is cached.
- Recent sales nearby, with a typical price only when there are enough sales to give one.
- The council area's price trend from the UK House Price Index, with a chart that leads into a table.
- The dashboard is now split into tabs.

**In the public log:**

- new: Recent sales near your home, with a typical price when there are enough sales to give one.
- new: Your council area’s house price trend, with a chart and a table.
- improved: My Home is split into tabs.

## v0.13.0 · 2026-12-04 · #26

**Save a home**

- “This is my home” on the plot card, saved in your browser only.
- The saved home stays on the map with an orange outline and a house marker.
- A My Home page with the dashboard cards, each saying what it will show until its figures are built.

**In the public log:**

- new: Save a home with “This is my home” on its plot card. It is kept in your browser only.
- new: Your saved home stays on the map with an orange outline and a house marker.
- new: A My Home page with cards for what is going on around your home.

## v0.12.0 · 2026-12-04 · #25

**Pins, plot boundaries and units**

- Tap the map to place a pin for places you care about.
- Property outlines from close zoom, with a plot card showing the size.
- Metric or imperial units in Settings, with figures rounded to what a person would say.
- High-contrast colours moved into Settings.

**In the public log:**

- new: Tap the map to place a pin for places you care about.
- new: Property outlines when you zoom in, with a plot card showing the size.
- new: Metric or imperial units in Settings.
- improved: High-contrast colours moved into Settings.

## v0.11.0 · 2026-12-03 · #24

**Match engine, ranked list and shortlist**

- Say what you need and what matters, and the map shades how well each area matches.
- A ranked list of areas, a shortlist with notes, and "why this colour?".
- Areas that fail a must-have are striped grey.
- A first-visit question and a Matches page that shares the map.

**In the public log:**

- new: Say what you need and what matters, and the map shades how well each area matches.
- new: A ranked list of areas, a shortlist with notes, and “why this colour?”.
- new: A first-visit question and a Matches page.

## v0.10.0 · 2026-12-03 · #23

**More data behind the map**

- Added deprivation, transport, conservation areas, UK House Price Index, recorded crime, schools and amenities to the data pipeline, each checked before it is published.
- Greater Manchester has no crime data, so about 5% of areas have no safety score.

_Not in the public log (nothing a person can see in the app)._

## v0.9.0 · 2026-12-02 · #22

**House types in the price shading**

- Switch detached, semi-detached, terraced and flats on and off in the price shading.
- A true median for every combination, with its sales count, following the minimum-sales rule.

**In the public log:**

- new: Switch detached, semi-detached, terraced and flats on and off in the house price shading.

## v0.8.1 · 2026-12-02 · #21

**Decision on protecting paid map data**

- Recorded decision D28, and that Free gets the last 3 months of sold prices on the map.
- Documents only.

_Not in the public log (nothing a person can see in the app)._

## v0.8.0 · 2026-12-02 · #20

**Clearer shading, water overlays and show my location**

- A clearer blue ramp for house price and green space, so the lowest band no longer reads as grey.
- Flood zones and surface water drawn on the map and named in the legend.
- A button to show your location.
- The area panel leads with what the map is showing.

**In the public log:**

- new: Flood zones and surface water on the map.
- new: A button to show your location.
- improved: Clearer shading colours for house price and green space.
- improved: The area panel leads with what the map is showing.

## v0.7.1 · 2026-12-02 · #19

**Tidy old data versions**

- After each publish, old data versions are removed from the database, keeping the current one and the one before.
- Behind the scenes only.

_Not in the public log (nothing a person can see in the app)._

## v0.7.0 · 2026-12-02 · #18

**The styled map**

- The mobile-first map, with a background map and area figures in three zoom sizes.
- The area panel shows green space, prices by house type with their sample sizes, flood zone, surface water and residents.

**In the public log:**

- new: A faster, mobile-friendly map with a background map and an area panel showing green space, prices by house type, flood zone, surface water and residents.

## v0.6.0 · 2026-12-02 · #17

**Data core, prices, census and flood zones**

- House prices placed in their areas, with a median per area and house type that follows the minimum-sample rule.
- Census 2021 figures, leaving out ethnicity, religion, country of birth, disability and age.
- Flood zones, and a publish gate that stops bad data going live.

_Not in the public log (nothing a person can see in the app)._

## v0.5.1 · 2026-12-01 · #16

**Phase 1b notes**

- Notes on the sign-in code length and the hosting credit limit. Documents only.

_Not in the public log (nothing a person can see in the app)._

## v0.5.0 · 2026-12-01 · #15

**Invite-only sign-in**

- Sign in with an email address and a 6-digit code, with no passwords. Invite-only for now.
- Account tables with a free plan by default, and a daily keep-awake job.
- A guide to how every outside service is set up.

**In the public log:**

- new: Invite-only sign-in with an email address and a 6-digit code, with no passwords.

## v0.4.0 · 2026-12-01 · #14

**Error reports and analytics choice**

- Errors are reported with personal details removed.
- Usage analytics start only after you accept, and switching them off deletes what was stored.
- A consent bar and a draft privacy page.

**In the public log:**

- new: A choice about usage analytics: they start only after you accept, and you can switch them off.
- new: A privacy page and friendlier error screens.

## v0.3.0 · 2026-12-01 · #13

**Stage switches, rate limiting and health check**

- Settings that separate the prototype from the launch stage, checked when the app starts.
- Limits on how often the data routes can be called, and a health check.

_Not in the public log (nothing a person can see in the app)._

## v0.2.0 · 2026-12-01 · #12

**Features and plans**

- One list of features and plans that decides what each tier gets, with the rules checked automatically.
- Access checks on the server, and the first full draft of the scoring settings.

_Not in the public log (nothing a person can see in the app)._

## v0.1.1 · 2026-12-01 · #11

**Automatic checks**

- Checks on every pull request for style, types, tests, build, page size and browser tests.
- Map page size budget set at 700 KB.

_Not in the public log (nothing a person can see in the app)._

## v0.1.0 · 2026-12-01 · #10

**First working slice**

- Areas across England coloured by green space score on a map, with a legend and a panel with national and regional scores.
- The project set up, with the first database tables and a pipeline that publishes data only if its checks pass.

**In the public log:**

- new: Areas across England coloured by green space score on a map, with a legend and a panel with national and regional scores.

## v0.0.9 · 2026-12-01 · #9

**Design record**

- Recorded the look and the key screens, and updated the blueprint to match. Documents only.

_Not in the public log (nothing a person can see in the app)._

## v0.0.8 · 2026-11-29 · #8

**Experiments on map speed and plot boundaries**

- Chose to colour the map with the shared scoring function (decision D27). Documents only.

_Not in the public log (nothing a person can see in the app)._

## v0.0.7 · 2026-11-29 · #7

**Hosting experiment**

- Confirmed Netlify's free plan works for the site and map files (decision D4). Documents only.

_Not in the public log (nothing a person can see in the app)._

## v0.0.6 · 2026-11-29 · #6

**Database size and coverage experiments**

- Confirmed the data fits the free database, and chose the 12 boroughs and districts for the demo (decision D3).

_Not in the public log (nothing a person can see in the app)._

## v0.0.5 · 2026-11-29 · #5

**Distance and school-data experiments**

- Decided how to measure distance on the map (D26) and the order school data is used in (D6).

_Not in the public log (nothing a person can see in the app)._

## v0.0.4 · 2026-11-29 · #4

**Name tidy-up**

- Removed the last reference to the old working name.

_Not in the public log (nothing a person can see in the app)._

## v0.0.3 · 2026-11-29 · #3

**Repository set-up**

- Licence, readme and progress list, and the product name read from one place.

_Not in the public log (nothing a person can see in the app)._

## v0.0.2 · 2026-11-28 · #2

**My Home in the blueprint**

- Added My Home, home trackers and the moving plan to the blueprint. Documents only.

_Not in the public log (nothing a person can see in the app)._

## v0.0.1 · 2026-11-27 · #1

**The project blueprint**

- The plan for the product, split into one file per section, with the rules for coding agents. Documents only.

_Not in the public log (nothing a person can see in the app)._
