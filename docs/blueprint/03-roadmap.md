# 3. Roadmap Data (v1.5 and later)

| Item                                                                        | Why it's deferred                                                                                                              | Target                                            |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| **EPC register** (energy rating, floor area, £/m², property age band, UPRN) | Free, but needs registration/API key; licence conditions restrict some uses                                                    | **v1.5**: first add-on, enriches property reports. My Home: count of new certificates nearby (aggregated only; a sign that homes are coming to market) |
| OS Open UPRN                                                                | Easy, but only useful once EPC links addresses to UPRNs                                                                        | v1.5                                              |
| DfE school performance (KS2/KS4)                                            | Easy, but needs careful presentation                                                                                           | v1.5                                              |
| **Commute isochrones** (travel times)                                       | Needs a routing engine (r5 / OpenTripPlanner with GTFS + NaPTAN) or the paid TravelTime API. Cost the options first (D29)       | Brought forward: **coming soon** in the design    |
| Walking-network distances                                                   | Needs pgRouting or precomputed isochrones                                                                                      | v2                                                |
| Road & rail noise (Defra strategic noise maps)                              | Easy download. A map layer, a filter and a My Home card                                                                        | **v1.5** (brought forward 2026-11-30)             |
| Broadband & mobile coverage (Ofcom Connected Nations)                       | Postcode-level CSVs; joining them needs care. My Home: broadband upgrades near you                                             | v2                                                |
| Air quality, radon                                                          | Mixed formats and licences                                                                                                     | v2+                                               |
| Wales (Estyn, NRW flood, WIMD), then Scotland                               | Different sources for every theme                                                                                              | v2+                                               |
| **Planning applications & future development plans**                        | No complete national dataset; planning.data.gov.uk coverage is growing but patchy, and scraping per council isn't worth it yet. The most-wanted My Home feed, but deliberately not built early so it doesn't slow v1 down | Watch; v3                                         |

## 3.1 My Home datasets (v1.5 and later)

My Home's v1 dashboard uses v1 data plus the UK HPI (§2.2). These come next. Each one is added through `etl/sources.yaml` (§2.1) in its own pull request, and its licence and attribution are confirmed before it's used.

**v1.5: easy, free and openly licensed.** Built in phase 10b (§12.3), after My Home's v1 cards.

| Dataset | Access | What it adds to My Home | Refresh |
|---|---|---|---|
| **Environment Agency Real-Time Flood Monitoring API** (flood warnings and alerts, flood-warning areas) | OGL; free API, no key | Live flood warnings on the dashboard; instant flood alerts (Premium) | About every 15 min |
| **FSA Food Hygiene Rating Scheme API** | OGL; free API, no key | New food businesses opening nearby; rating changes | Daily |
| **DfT road casualty statistics (STATS19)** | OGL; bulk CSV | Reported road collisions near the home, as a multi-year rate. Never shown as individual incidents | Yearly |
| **planning.data.gov.uk: brownfield land register, Article 4 directions, tree preservation orders, listed buildings** | OGL; bulk download | Possible future development nearby (brownfield sites); restrictions that apply at the home. Coverage outside the brownfield register is patchy, so show "not available for this council" where it's missing | Varies |
| **data.police.uk neighbourhood API** | OGL; free API, no key | The home's neighbourhood policing team, its priorities and upcoming meetings | Live, CDN-cached |
| **ONS Price Index of Private Rents** | OGL; bulk download | Local rent trend, for renters and landlords | Monthly |
| **EPC register** (see the table above) | Free registration, API key | **The home's own EPC:** rating, the improvements recommended on the certificate, and its expiry date, which creates a home tracker automatically (an EPC is needed to sell or let). Also an aggregated count of new certificates nearby. Check the licence allows showing a certificate to someone who saved that address | Monthly |

**Not a dataset: council planning links.** Until planning applications arrive (v3), each home dashboard links to its council's planning search site. The links come from a curated `packages/shared/council_links.yaml` (local authority code → URL) with a scheduled link check, and no planning data is imported.

**Later: harder to get or to join.** No phase yet.

| Dataset | Why it's harder | Target |
|---|---|---|
| DfT **Street Manager** open data (roadworks and permits) | Licence and reuse terms need checking; event-based data needs its own pipeline | v2 |
| Ofcom Connected Nations, Defra noise | See the table above | v2 |
| **Planning applications** | See the table above | v3 |

**Considered and left out:**
- **Companies House** (new companies registered nearby): registered-office addresses are often people's homes, so a "new businesses at addresses near you" feed raises privacy concerns, and it adds little value.
- **FixMyStreet** reports: the reuse licence is unclear.

## 3.2 Optional later features (not data)

**Ideas to consider** (not designed or scheduled):
- **Browse places:** a filterable list of places without the map, which would also help search visibility (§9.8).
- **Paste a property listing link** (or a browser extension) to see the area behind a listing. Check each portal's terms first (D22).
- **Rent filter for renters.** The Find price filter covers sales only; public rent figures are only published for large areas.
- **Customer idea board:** users suggest features and vote on them, to help set priorities. It replaces simple interest counting (§14.3) in the long term. It stores user content, so it needs accounts, moderation and a privacy review.

**Plain-English search (optional, post-launch).**
- **What it does:** users type what they want, e.g. "quiet area, good primary school, semi under £500k, near Croydon", and the criteria form fills itself in. Users review and adjust it before anything changes on the map.
- **How it works:**
  - A server route sends the text to the latest **Claude Haiku** model via the Anthropic API, with the `Criteria` JSON schema from `packages/shared` as a structured-output / tool schema.
  - The response is validated with zod before use. Anything the schema can't express (e.g. "near the sea") is listed back to the user as "not supported yet", never guessed.
  - Place names in the text are geocoded with the existing search API.
  - Only the user's text is sent: no account details or history.
- **Cost:** it costs money per use, so the free-tier rule (§9.1) applies.
  - Register it in `features.yaml` as `plain_english_search` (`type: quota`, `cost: metered`, `status: planned`).
  - Give it a monthly allowance in Starter and Premium (e.g. 30 / 100), set in `plans.yaml`.
  - Cap the input length and rate-limit the route.
- **When:** after Stage 1 launch, once criteria usage data (§14) shows which phrasings people need. It's also good material for a later funding round.
