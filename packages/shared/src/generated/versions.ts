// Generated from versions.yaml by scripts/generate.mjs. Do not edit.
export const versions = {
  "entries": [
    {
      "version": "0.16.0",
      "date": "2026-12-04",
      "pr": 29,
      "title": "New since your last visit, and a message where crime data is missing",
      "changes": [
        "My Home now says what has changed since you last looked, for example new sales nearby, a newer month of prices or crime, or a change in the crime trend. It is remembered in this browser only.",
        "Where the police force for your area doesn't supply crime data (Greater Manchester, for one), the Safety tab and the summary now say so, instead of saying there is too little crime.",
        "Added this version log, with a link from the More page, and the version number in the header."
      ]
    },
    {
      "version": "0.15.0",
      "date": "2026-12-04",
      "pr": 28,
      "title": "Recorded crime on the My Home dashboard",
      "changes": [
        "A recorded-crime trend for the area around your home, against the 12 months before, with an arrow, a word and green or red so colour is never the only signal.",
        "A types of crime card, a month-by-month line for the last 24 months, and a comparison with the council area and England.",
        "A draft card on how crimes were dealt with. Months a police force didn't supply show as gaps, not zeros.",
        "Small areas use their neighbourhood's figures when they have too few crimes, and the card says so."
      ]
    },
    {
      "version": "0.14.0",
      "date": "2026-12-04",
      "pr": 27,
      "title": "Home summary, recent sales and price trend",
      "changes": [
        "A summary service for My Home that takes only an area code, never an address, and is cached.",
        "Recent sales nearby, with a typical price only when there are enough sales to give one.",
        "The council area's price trend from the UK House Price Index, with a chart that leads into a table.",
        "The dashboard is now split into tabs."
      ]
    },
    {
      "version": "0.13.0",
      "date": "2026-12-04",
      "pr": 26,
      "title": "Save a home",
      "changes": [
        "“This is my home” on the plot card, saved in your browser only.",
        "The saved home stays on the map with an orange outline and a house marker.",
        "A My Home page with the dashboard cards, each saying what it will show until its figures are built."
      ]
    },
    {
      "version": "0.12.0",
      "date": "2026-12-04",
      "pr": 25,
      "title": "Pins, plot boundaries and units",
      "changes": [
        "Tap the map to place a pin for places you care about.",
        "Property outlines from close zoom, with a plot card showing the size.",
        "Metric or imperial units in Settings, with figures rounded to what a person would say.",
        "High-contrast colours moved into Settings."
      ]
    },
    {
      "version": "0.11.0",
      "date": "2026-12-03",
      "pr": 24,
      "title": "Match engine, ranked list and shortlist",
      "changes": [
        "Say what you need and what matters, and the map shades how well each area matches.",
        "A ranked list of areas, a shortlist with notes, and \"why this colour?\".",
        "Areas that fail a must-have are striped grey.",
        "A first-visit question and a Matches page that shares the map."
      ]
    },
    {
      "version": "0.10.0",
      "date": "2026-12-03",
      "pr": 23,
      "title": "More data behind the map",
      "changes": [
        "Added deprivation, transport, conservation areas, UK House Price Index, recorded crime, schools and amenities to the data pipeline, each checked before it is published.",
        "Greater Manchester has no crime data, so about 5% of areas have no safety score."
      ]
    },
    {
      "version": "0.9.0",
      "date": "2026-12-02",
      "pr": 22,
      "title": "House types in the price shading",
      "changes": [
        "Switch detached, semi-detached, terraced and flats on and off in the price shading.",
        "A true median for every combination, with its sales count, following the minimum-sales rule."
      ]
    },
    {
      "version": "0.8.1",
      "date": "2026-12-02",
      "pr": 21,
      "title": "Decision on protecting paid map data",
      "changes": [
        "Recorded decision D28, and that Free gets the last 3 months of sold prices on the map.",
        "Documents only."
      ]
    },
    {
      "version": "0.8.0",
      "date": "2026-12-02",
      "pr": 20,
      "title": "Clearer shading, water overlays and show my location",
      "changes": [
        "A clearer blue ramp for house price and green space, so the lowest band no longer reads as grey.",
        "Flood zones and surface water drawn on the map and named in the legend.",
        "A button to show your location.",
        "The area panel leads with what the map is showing."
      ]
    },
    {
      "version": "0.7.1",
      "date": "2026-12-02",
      "pr": 19,
      "title": "Tidy old data versions",
      "changes": [
        "After each publish, old data versions are removed from the database, keeping the current one and the one before.",
        "Behind the scenes only."
      ]
    },
    {
      "version": "0.7.0",
      "date": "2026-12-02",
      "pr": 18,
      "title": "The styled map",
      "changes": [
        "The mobile-first map, with a background map and area figures in three zoom sizes.",
        "The area panel shows green space, prices by house type with their sample sizes, flood zone, surface water and residents."
      ]
    },
    {
      "version": "0.6.0",
      "date": "2026-12-02",
      "pr": 17,
      "title": "Data core, prices, census and flood zones",
      "changes": [
        "House prices placed in their areas, with a median per area and house type that follows the minimum-sample rule.",
        "Census 2021 figures, leaving out ethnicity, religion, country of birth, disability and age.",
        "Flood zones, and a publish gate that stops bad data going live."
      ]
    },
    {
      "version": "0.5.1",
      "date": "2026-12-01",
      "pr": 16,
      "title": "Phase 1b notes",
      "changes": [
        "Notes on the sign-in code length and the hosting credit limit. Documents only."
      ]
    },
    {
      "version": "0.5.0",
      "date": "2026-12-01",
      "pr": 15,
      "title": "Invite-only sign-in",
      "changes": [
        "Sign in with an email address and a 6-digit code, with no passwords. Invite-only for now.",
        "Account tables with a free plan by default, and a daily keep-awake job.",
        "A guide to how every outside service is set up."
      ]
    },
    {
      "version": "0.4.0",
      "date": "2026-12-01",
      "pr": 14,
      "title": "Error reports and analytics choice",
      "changes": [
        "Errors are reported with personal details removed.",
        "Usage analytics start only after you accept, and switching them off deletes what was stored.",
        "A consent bar and a draft privacy page."
      ]
    },
    {
      "version": "0.3.0",
      "date": "2026-12-01",
      "pr": 13,
      "title": "Stage switches, rate limiting and health check",
      "changes": [
        "Settings that separate the prototype from the launch stage, checked when the app starts.",
        "Limits on how often the data routes can be called, and a health check."
      ]
    },
    {
      "version": "0.2.0",
      "date": "2026-12-01",
      "pr": 12,
      "title": "Features and plans",
      "changes": [
        "One list of features and plans that decides what each tier gets, with the rules checked automatically.",
        "Access checks on the server, and the first full draft of the scoring settings."
      ]
    },
    {
      "version": "0.1.1",
      "date": "2026-12-01",
      "pr": 11,
      "title": "Automatic checks",
      "changes": [
        "Checks on every pull request for style, types, tests, build, page size and browser tests.",
        "Map page size budget set at 700 KB."
      ]
    },
    {
      "version": "0.1.0",
      "date": "2026-12-01",
      "pr": 10,
      "title": "First working slice",
      "changes": [
        "Areas across England coloured by green space score on a map, with a legend and a panel with national and regional scores.",
        "The project set up, with the first database tables and a pipeline that publishes data only if its checks pass."
      ]
    },
    {
      "version": "0.0.9",
      "date": "2026-12-01",
      "pr": 9,
      "title": "Design record",
      "changes": [
        "Recorded the look and the key screens, and updated the blueprint to match. Documents only."
      ]
    },
    {
      "version": "0.0.8",
      "date": "2026-11-29",
      "pr": 8,
      "title": "Experiments on map speed and plot boundaries",
      "changes": [
        "Chose to colour the map with the shared scoring function (decision D27). Documents only."
      ]
    },
    {
      "version": "0.0.7",
      "date": "2026-11-29",
      "pr": 7,
      "title": "Hosting experiment",
      "changes": [
        "Confirmed Netlify's free plan works for the site and map files (decision D4). Documents only."
      ]
    },
    {
      "version": "0.0.6",
      "date": "2026-11-29",
      "pr": 6,
      "title": "Database size and coverage experiments",
      "changes": [
        "Confirmed the data fits the free database, and chose the 12 boroughs and districts for the demo (decision D3)."
      ]
    },
    {
      "version": "0.0.5",
      "date": "2026-11-29",
      "pr": 5,
      "title": "Distance and school-data experiments",
      "changes": [
        "Decided how to measure distance on the map (D26) and the order school data is used in (D6)."
      ]
    },
    {
      "version": "0.0.4",
      "date": "2026-11-29",
      "pr": 4,
      "title": "Name tidy-up",
      "changes": [
        "Removed the last reference to the old working name."
      ]
    },
    {
      "version": "0.0.3",
      "date": "2026-11-29",
      "pr": 3,
      "title": "Repository set-up",
      "changes": [
        "Licence, readme and progress list, and the product name read from one place."
      ]
    },
    {
      "version": "0.0.2",
      "date": "2026-11-28",
      "pr": 2,
      "title": "My Home in the blueprint",
      "changes": [
        "Added My Home, home trackers and the moving plan to the blueprint. Documents only."
      ]
    },
    {
      "version": "0.0.1",
      "date": "2026-11-27",
      "pr": 1,
      "title": "The project blueprint",
      "changes": [
        "The plan for the product, split into one file per section, with the rules for coding agents. Documents only."
      ]
    }
  ]
} as const;
