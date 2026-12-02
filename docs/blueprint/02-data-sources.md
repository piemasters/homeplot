# 2. v1 Data Sources (easy tier only)

All of these are free bulk downloads under the Open Government Licence (OGL) or the Open Database License (ODbL, for OSM). The exception is HM Land Registry's INSPIRE polygons, which are free but come with their own licence (see the boundaries note below). Source data arrives in `EPSG:27700` (British National Grid) or `EPSG:4326`. The ETL reprojects everything to `EPSG:4326` for storage and tiles, and uses `EPSG:27700` for distance and area calculations.

| Theme              | Dataset                                                                                                                             | Format               | Refresh    |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------- | ---------- |
| Areas              | ONS Output Area / LSOA / MSOA 2021 boundaries (Open Geography Portal, generalised clipped) and OA population-weighted centroids     | GeoPackage / GeoJSON | Static     |
| Postcodes & search | ONS Postcode Directory (ONSPD), plus postcodes.io for live geocoding                                                                | CSV / free API       | Quarterly  |
| House prices       | HM Land Registry Price Paid Data, last ~10 years, category A (standard) sales only                                                  | CSV                  | Monthly    |
| House price index  | HM Land Registry **UK House Price Index** (UK HPI): average price and index by local authority, month and property type            | CSV                  | Monthly    |
| Crime              | data.police.uk bulk archive, rolling 24 months, aggregated to OA × month × category                                                 | CSV                  | Monthly    |
| Schools            | DfE _Get Information About Schools_ (location, phase, type, status) plus the Ofsted monthly management-information CSV              | CSV                  | Monthly    |
| Transport          | NaPTAN (rail, tube, tram/metro and bus stops)                                                                                       | CSV                  | Monthly    |
| Amenities          | OpenStreetMap England extract (Geofabrik) → POIs: supermarkets, cafés, restaurants, pubs, gyms, GPs, pharmacies, parks, playgrounds | PBF                  | Monthly    |
| Green space        | OS Open Greenspace                                                                                                                  | GeoPackage           | ~6-monthly |
| Streets            | OS Open Roads (named road links)                                                                                                    | GeoPackage           | ~6-monthly |
| Flood              | Environment Agency _Flood Map for Planning_: Flood Zones 2 & 3; _Risk of Flooding from Surface Water_ (extent bands)                | GeoPackage / SHP     | Quarterly  |
| Deprivation        | English Indices of Deprivation 2025 (LSOA)                                                                                          | CSV                  | Static     |
| Demographics       | Census 2021 by OA (Nomis bulk)                                                                                                      | CSV                  | Static     |
| Conservation areas | planning.data.gov.uk conservation-area dataset                                                                                      | GeoJSON              | Monthly    |
| Property boundaries | HM Land Registry _INSPIRE Index Polygons_ (registered freehold extents), one zip per local authority                              | GML                  | Monthly    |

**Area files used:**
- Boundaries and population-weighted centroids from the ONS portals. In 2026 the centroids were only public on ONS's newer portal.
- Each Output Area's LSOA, MSOA, district and region come from ONS's official lookup tables. The postcode directory isn't used for this, as some areas have no postcode in it.

**Census 2021 tables used:**

- `TS001` Usual residents (population, used for weighting)
- `TS003` Household composition (families with children, one-person households)
- `TS044` Accommodation type (detached, semi, terrace, flat)
- `TS045` Car or van availability
- `TS054` Tenure (owned outright, mortgage, private rented, social rented)
- `TS066` Economic activity
- `TS067` Highest qualification
- `TS062` NS-SeC (occupation class)

**Data notes:**

- **Schools.** Ofsted replaced single-word judgements (Sept 2024) with multi-area report cards (from Nov 2025). The v1 school score:
  - is based on distance to state primary and secondary schools,
  - weights each school by the first of these that exists (D6): its report card; its last legacy overall grade; its legacy area grades; the grade named in an ungraded inspection outcome. Schools with none count by distance alone,
  - is flagged in the code for review as report-card coverage grows.
  - As at 31 October 2026, about 17% of open state-funded schools had a report card (experiment E6, `PROGRESS.md`). Many others have only legacy area grades or an ungraded outcome. How each outcome converts to a weight is set in `metrics.yaml` in phase 5.
  - DfE KS2/KS4 performance data is a later addition (§3).
- **Crime.** police.uk locations are anonymised and snapped to "on or near" points, and some forces have upload gaps. Show crime as rates relative to population, label it "recorded crime", and add a coverage warning wherever a force's data is missing.
- **Transport.** The v1 score combines walking distance to the nearest rail, tube or tram stop with bus-stop density within 400 m. It stands in for commute time until isochrones arrive (§3).
- **Distance.** Use straight-line distance in v1 and label it "as the crow flies". Walking-network distance is on the roadmap.
- **UK House Price Index.**
  - Published monthly by HM Land Registry with ONS, under OGL, at local authority level and above, split by property type (detached, semi, terraced, flat) and by new build / existing.
  - It's a mix-adjusted official index, so it isn't subject to the §6.1 minimum-sample rules. Always label it with its geography, e.g. "Croydon average, UK House Price Index".
  - Recent months are revised as late registrations arrive. Store the whole series from each release, and label the latest 2–3 months "provisional".
  - It's used for the My Home price trend and value tracker (§6.5). It isn't used in Find scoring.
  - It's tiny (a few MB nationally), so it has no effect on the Stage 0 database budget.
- **Property boundaries (INSPIRE).**
  - **What the data is:** roughly 24M polygons for England & Wales.
    - Each polygon is the indicative extent of a _registered freehold_. They are "general boundaries", not legal ones.
    - Flats and leaseholds share their freehold's polygon.
    - Unregistered land (roughly 10–15% of England) has no polygon.
    - The free data carries only an INSPIRE ID: no title number, address or owner.
  - **Licence:** HMLR's conditions of use for the INSPIRE service. The copy inside the November 2026 download says the polygons are under the Open Government Licence, with two required attribution statements and a link to the conditions (https://use-land-property-data.service.gov.uk/datasets/inspire/#conditions).
    - Both statements must be shown on the map and in reports, with the year of supply:
      - "This information is subject to Crown copyright and database rights [year] and is reproduced with the permission of HM Land Registry."
      - "The polygons (including the associated geometry, namely x, y co-ordinates) are subject to Crown copyright and database rights [year] Ordnance Survey 100026316."
    - Read the current terms before launch to check the planned uses (display, plot-area calculation, reports) are allowed.
  - **Pipeline:** download the per-council zips (England only in v1), convert them with `ogr2ogr`, and compute `area_m2` in EPSG:27700. The polygons go into **their own PMTiles file**, `plots-{yyyymm}.pmtiles`.
  - **Display:** outlines only, shown from **zoom 16** (tile maxzoom 16, overzoomed beyond that). The layer is hidden below zoom 16 so the map stays fast and tiles stay small.
  - **Tap a plot** to highlight it and show its area in m² and acres, with a "property report for this plot" action.
  - **Not loaded into Postgres in v1.** The report takes the tapped point and plot ID, and the area is read from the tile attributes.
  - **UI wording:** always label plots as "indicative boundaries". Never call them legal boundaries or ownership.

## 2.1 Source manifest (`etl/sources.yaml`)

Every dataset the ETL uses is declared once in `etl/sources.yaml`. The downloader reads only from this file; there are no hard-coded URLs in ETL code.

```yaml
price_paid:
  name: HM Land Registry Price Paid Data
  publisher: HM Land Registry
  url: https://...                  # direct download URL or URL template
  version: "2026-10"                # release / as-of date this run uses
  format: csv
  refresh: monthly
  licence: OGL-UK-3.0
  licence_url: https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/
  attribution: "Contains HM Land Registry data © Crown copyright and database right 2026. ..."
  sha256: "…"                       # checksum of the downloaded file(s), filled by the downloader
  downloaded_at: "2026-11-05"
  notes: Category A sales only; last 10 years (5 in Stage 0).
inspire_polygons:
  name: INSPIRE Index Polygons
  licence: HMLR-INSPIRE              # not OGL; see §2 boundaries note and D10
  url_template: https://.../{council}.zip
  councils: [Croydon, Sutton]        # Stage 0 coverage; all of England in Stage 1
  # ...
```

**Source kinds the downloader understands:** `arcgis` and `arcgis_table` (ONS services), `zip` (one archive and the `member` to read) and `csv_by_year` (a `url_template` with `{year}`, and the list of `years`; its checksum covers all the files). A source with `in_map_file: true` has its attribution shown on the map; the others are credited on the attribution page.

**What it gives us:**
- **Reproducible runs.** Each data version records which source versions and checksums it was built from: `data_versions.sources` is copied from the manifest. A run can be repeated exactly, and changed upstream files are detected.
- **Generated pages.** The **attribution page** (§9.9) and the source details on the **methodology page** (§9.7) are generated from the manifest, so licences and credits can't fall out of step with the data actually used.
- **Licence checks.** CI fails if any source lacks `licence`, `licence_url` or `attribution`, or if a source marked `licence: unknown` is used.
- **Updating a source** is a pull request that changes `version` (and the URL if needed). The ETL run fills in `sha256` and `downloaded_at`.

## 2.2 My Home: which datasets feed which cards

My Home (§1.2) adds only one new v1 dataset, the UK HPI. Everything else on the v1 home dashboard comes from data Find already loads, so it adds almost nothing to ETL work or database size.

| Home dashboard card | Datasets | Changes |
|---|---|---|
| Recent sales nearby | Price Paid (+ ONSPD for location) | Monthly |
| Local price trend | UK HPI | Monthly |
| Value tracker (paid) | Price Paid (the home's last recorded sale) + UK HPI | Monthly |
| Recorded-crime trend | data.police.uk | Monthly |
| School inspections nearby | GIAS + Ofsted | Monthly |
| Designations at the home | Conservation areas; flood zones and surface-water risk | Rarely |

Datasets that add more cards later are listed in §3 with their targets: v1.5 for the easy ones, then v2 and v3.
