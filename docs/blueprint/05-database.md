# 5. Database Schema (`supabase/migrations/`)

Migrations are created with the Supabase CLI, which names them by date. Each phase adds only the tables it needs; this is the full schema they build towards.

```sql
CREATE EXTENSION IF NOT EXISTS postgis;

-- Every ETL run is recorded; reports and caches key off the version.
CREATE TABLE data_versions (
    id            SERIAL PRIMARY KEY,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    sources       JSONB NOT NULL,   -- { "price_paid": "2026-10", "police": "2026-09", ... }
    row_counts    JSONB NOT NULL DEFAULT '{}',  -- rows loaded per dataset; the publish gate compares versions (§4)
    is_current    BOOLEAN NOT NULL DEFAULT false
);

-- Census Output Areas: the unit of scoring and map shading.
CREATE TABLE output_areas (
    oa_code       VARCHAR(9) PRIMARY KEY,
    lsoa_code     VARCHAR(9) NOT NULL,
    msoa_code     VARCHAR(9) NOT NULL,
    lad_code      VARCHAR(9) NOT NULL,
    region_code   VARCHAR(9) NOT NULL,   -- ONS English region (London, South East, ...)
    geom          GEOMETRY(MultiPolygon, 4326) NOT NULL,
    pop_centroid  GEOMETRY(Point, 4326) NOT NULL,
    population    INTEGER
);
CREATE INDEX ON output_areas USING GIST (geom);
CREATE INDEX ON output_areas (lsoa_code);

-- Metric percentiles (0–100, higher = better) per OA, both national (England)
-- and regional (within the OA's ONS region). See §6.1.
CREATE TABLE oa_metrics (
    oa_code              VARCHAR(9) REFERENCES output_areas(oa_code),
    data_version_id      INTEGER REFERENCES data_versions(id),
    schools_pct          REAL,
    safety_pct           REAL,   -- inverse recorded-crime rate
    transport_pct        REAL,
    amenities_pct        REAL,
    greenspace_pct       REAL,
    deprivation_pct      REAL,   -- inverse IMD rank
    schools_pct_region     REAL,
    safety_pct_region      REAL,
    transport_pct_region   REAL,
    amenities_pct_region   REAL,
    greenspace_pct_region  REAL,
    deprivation_pct_region REAL,
    crime_count_24m      INTEGER,   -- raw count behind safety_pct, for "based on N"
    crime_level          VARCHAR(4),-- geography the rate was computed at: 'oa' | 'lsoa' | 'msoa'
    overall_score        REAL,   -- default-weighted, 0–100
    grade                CHAR(1),-- 'A'..'E'
    flood_zone           SMALLINT,  -- max of 1/2/3 covering >10% of OA
    surface_water_risk   SMALLINT,  -- 0 none .. 3 high
    in_conservation_area BOOLEAN,
    nearest_station_m    INTEGER,
    median_price         JSONB,  -- per type, with sample size and the geography used:
                                 -- { "D": { "median": 725000, "n": 14, "level": "lsoa" }, "F": null, ... }
                                 -- null when even the MSOA has too few sales (§6.1)
    demographics         JSONB,  -- tenure, economic activity, qualifications, NS-SeC, households, cars
    tags                 TEXT[] NOT NULL DEFAULT '{}',
    PRIMARY KEY (oa_code, data_version_id)
);

CREATE TABLE streets (
    id            SERIAL PRIMARY KEY,
    os_road_id    VARCHAR(40),
    name          VARCHAR(255) NOT NULL,
    town          VARCHAR(100),
    slug          VARCHAR(255) UNIQUE NOT NULL,
    geom          GEOMETRY(MultiLineString, 4326) NOT NULL,
    centroid      GEOMETRY(Point, 4326) NOT NULL
);
CREATE INDEX ON streets USING GIST (geom);
CREATE INDEX ON streets USING GIST (centroid);

-- Streets often cross several OAs.
CREATE TABLE street_output_areas (
    street_id     INTEGER REFERENCES streets(id) ON DELETE CASCADE,
    oa_code       VARCHAR(9) REFERENCES output_areas(oa_code),
    length_share  REAL NOT NULL,   -- fraction of street length in this OA
    PRIMARY KEY (street_id, oa_code)
);

-- Towns, suburbs and villages (OSM place nodes) for search, SEO pages and "nearby".
CREATE TABLE places (
    id            SERIAL PRIMARY KEY,
    name          VARCHAR(150) NOT NULL,
    slug          VARCHAR(150) UNIQUE NOT NULL,
    place_type    VARCHAR(20) NOT NULL,  -- 'town' | 'suburb' | 'village'
    geom          GEOMETRY(Point, 4326) NOT NULL
);
CREATE INDEX ON places USING GIST (geom);

-- Coverage area only, for the stored period (5 years in Stage 0). Replaced by each data load: sales are facts, so
-- the table isn't versioned. Standard (category A) sales of the four house types.
CREATE TABLE property_sales (
    transaction_id  UUID PRIMARY KEY,
    price           INTEGER NOT NULL,
    transfer_date   DATE NOT NULL,
    postcode        VARCHAR(8),
    property_type   CHAR(1),    -- D, S, T, F (O excluded)
    new_build       BOOLEAN,
    tenure          CHAR(1),    -- F freehold, L leasehold
    paon            VARCHAR(100),
    saon            VARCHAR(100),
    street          VARCHAR(255),
    oa_code         VARCHAR(9),
    geom            GEOMETRY(Point, 4326)  -- postcode centroid via ONSPD
);
CREATE INDEX ON property_sales USING GIST (geom);
CREATE INDEX ON property_sales (postcode, paon, saon);
CREATE INDEX ON property_sales (transfer_date);

-- UK House Price Index (§2): local authority × month × property type. Small.
-- Each release replaces the whole series, because recent months are revised.
CREATE TABLE uk_hpi (
    lad_code        VARCHAR(9) NOT NULL,
    month           DATE NOT NULL,          -- first of month
    property_type   CHAR(1) NOT NULL,       -- D, S, T, F, or 'A' for all types
    index_value     REAL NOT NULL,          -- index, Jan 2015 = 100
    average_price   INTEGER NOT NULL,
    sales_volume    INTEGER,
    provisional     BOOLEAN NOT NULL DEFAULT false,  -- latest months, still being revised
    data_version_id INTEGER REFERENCES data_versions(id),
    PRIMARY KEY (lad_code, month, property_type, data_version_id)
);

-- Crime is aggregated, never queried as raw points. Stored as the home dashboard's trend (§6.5): one row per covered
-- Output Area and data version, with the two 12-month periods. (Changed 2026-12-04 from OA × month × category: the dashboard
-- shows only the two totals, and the monthly table would cost about 50 MB for no feature that uses it.)
CREATE TABLE crime_trend (
    data_version_id INTEGER REFERENCES data_versions(id) ON DELETE CASCADE,
    oa_code         VARCHAR(9) REFERENCES output_areas(oa_code),
    level           VARCHAR(4),          -- 'oa' | 'lsoa' | 'msoa': where both periods had enough crimes; null = no trend
    crimes_recent   INTEGER,             -- latest 12 months, raw count at that level
    crimes_before   INTEGER,             -- the 12 months before
    residents       INTEGER,
    rate_recent     REAL,                -- per 1,000 residents, scaled up if a force missed months
    rate_before     REAL,
    gaps            BOOLEAN,             -- a force that counts here missed months
    types           JSONB,               -- [{category, recent, before}], biggest first, same geography
    monthly         JSONB,               -- {first, counts[]}: crimes in each month of the window, null where a force supplied nothing
    lad_rate        REAL,                -- rate per 1,000 in the council area over the latest 12 months, for comparison
    england_rate    REAL,                -- the same for England (areas whose force supplies data)
    outcomes        JSONB,               -- [{outcome, count}]: how the earlier 12 months' crimes ended up, in plain groups
    PRIMARY KEY (data_version_id, oa_code)
);

CREATE TABLE schools (
    urn           INTEGER PRIMARY KEY,
    name          VARCHAR(255) NOT NULL,
    phase         VARCHAR(30),           -- primary, secondary, all-through
    type          VARCHAR(60),
    is_state      BOOLEAN NOT NULL,
    ofsted        JSONB,                 -- latest report card or legacy grade + date
    geom          GEOMETRY(Point, 4326) NOT NULL
);
CREATE INDEX ON schools USING GIST (geom);

CREATE TABLE transport_stops (
    atco_code     VARCHAR(20) PRIMARY KEY,
    name          VARCHAR(255),
    stop_type     VARCHAR(10) NOT NULL,  -- rail, tube, tram, bus
    geom          GEOMETRY(Point, 4326) NOT NULL
);
CREATE INDEX ON transport_stops USING GIST (geom);

-- Subdivided polygons for fast point-in-polygon lookups in property reports.
CREATE TABLE flood_areas (
    id            SERIAL PRIMARY KEY,
    kind          VARCHAR(20) NOT NULL,  -- 'zone2', 'zone3', 'sw_low', 'sw_med', 'sw_high'
    geom          GEOMETRY(Polygon, 4326) NOT NULL
);
CREATE INDEX ON flood_areas USING GIST (geom);

-- ---------- Accounts, billing & entitlements (§9) ----------

CREATE TABLE profiles (
    user_id          UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name     VARCHAR(100),
    marketing_opt_in BOOLEAN NOT NULL DEFAULT false,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- One row per user; plan_id matches a key in plans.yaml.
CREATE TABLE subscriptions (
    user_id                UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    plan_id                VARCHAR(30) NOT NULL DEFAULT 'free',
    status                 VARCHAR(20) NOT NULL DEFAULT 'active', -- active | trialing | past_due | canceled
    source                 VARCHAR(20) NOT NULL DEFAULT 'stripe', -- stripe | app_store | play_store
    stripe_customer_id     VARCHAR(50) UNIQUE,
    stripe_subscription_id VARCHAR(50) UNIQUE,
    current_period_end     TIMESTAMPTZ,
    cancel_at_period_end   BOOLEAN NOT NULL DEFAULT false,
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Per-user exceptions: beta access, comp accounts, promos, grandfathering.
CREATE TABLE entitlement_overrides (
    id          SERIAL PRIMARY KEY,
    user_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    feature_id  VARCHAR(50) NOT NULL,      -- key in features.yaml
    value       JSONB NOT NULL,            -- true/false or a number
    reason      VARCHAR(200) NOT NULL,
    expires_at  TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON entitlement_overrides (user_id);

-- Quota usage per period. consume_quota() checks and increments atomically.
CREATE TABLE usage_counters (
    user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    feature_id   VARCHAR(50) NOT NULL,
    period_start DATE NOT NULL,
    used         INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (user_id, feature_id, period_start)
);

-- Which items have been counted this period, so re-downloads don't use quota.
CREATE TABLE usage_events (
    user_id      UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    feature_id   VARCHAR(50) NOT NULL,
    period_start DATE NOT NULL,
    item_key     VARCHAR(200) NOT NULL,    -- e.g. 'street:high-street-purley:12'
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, feature_id, period_start, item_key)
);

-- Stripe webhook idempotency.
CREATE TABLE stripe_events (
    id           VARCHAR(100) PRIMARY KEY,
    type         VARCHAR(100) NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE saved_searches (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name          VARCHAR(100),
    criteria      JSONB NOT NULL,
    alerts        BOOLEAN NOT NULL DEFAULT false,
    read_only     BOOLEAN NOT NULL DEFAULT false,  -- set when over limit after a downgrade
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

```sql
-- ---------- My Home (§1.2). Built in phase 10; not in Stage 0 ----------
-- The Stage 0 preview and the Free tier keep the home in the browser only (§7).

-- Account-saved homes. Personal data: collect only what features need (§9.9).
CREATE TABLE saved_homes (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    label           VARCHAR(60),               -- "Home", "Mum's house"
    relationship    VARCHAR(10) NOT NULL DEFAULT 'owner',  -- owner | renter | landlord | watching; picks the cards (§6.5)
    postcode        VARCHAR(8) NOT NULL,
    paon            VARCHAR(100),              -- house number/name; only needed by the value tracker
    saon            VARCHAR(100),              -- flat; only needed by the value tracker
    inspire_id      VARCHAR(20),               -- if saved from a plot
    oa_code         VARCHAR(9) NOT NULL REFERENCES output_areas(oa_code),
    location        GEOMETRY(Point, 4326) NOT NULL,  -- postcode centroid, not the exact door
    moved_in_on     DATE,                      -- optional, for the "since you moved in" timeline
    watch_radius_m  INTEGER NOT NULL DEFAULT 500,    -- default from metrics.yaml; custom on Premium
    alert_types     TEXT[] NOT NULL DEFAULT '{}',    -- home event kinds to alert on (Premium)
    digest          BOOLEAN NOT NULL DEFAULT false,  -- monthly email digest (Starter+)
    read_only       BOOLEAN NOT NULL DEFAULT false,  -- set when over limit after a downgrade
    last_viewed_at  TIMESTAMPTZ,               -- for "new since your last visit"
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON saved_homes (user_id);
CREATE INDEX ON saved_homes USING GIST (location);

-- Things that happened near homes, derived from data and never per user.
-- Written by the ETL after each data version is published (sales, inspections,
-- crime updates, HPI releases) and, from v1.5, by the alerts worker (flood warnings).
CREATE TABLE home_events (
    id              BIGSERIAL PRIMARY KEY,
    kind            VARCHAR(40) NOT NULL,     -- key in metrics.yaml home_events, e.g. 'sale', 'school_inspection'
    occurred_on     DATE NOT NULL,
    oa_code         VARCHAR(9),
    lad_code        VARCHAR(9),
    geom            GEOMETRY(Geometry, 4326), -- point or area; null for area-wide events (e.g. HPI release)
    payload         JSONB NOT NULL,           -- what the card, digest or alert shows
    source_ref      VARCHAR(100) NOT NULL,    -- e.g. Price Paid transaction ID, EA warning ID
    data_version_id INTEGER REFERENCES data_versions(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (kind, source_ref)
);
CREATE INDEX ON home_events USING GIST (geom);
CREATE INDEX ON home_events (kind, occurred_on);

-- Which events have been sent to which home, so nothing is sent twice.
-- 'in_app' rows are the in-app notification list; one is written for every digest item and alert.
CREATE TABLE home_notifications (
    home_id     UUID NOT NULL REFERENCES saved_homes(id) ON DELETE CASCADE,
    event_id    BIGINT NOT NULL REFERENCES home_events(id) ON DELETE CASCADE,
    channel     VARCHAR(10) NOT NULL,         -- 'digest' | 'alert' | 'push' | 'in_app'
    sent_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    read_at     TIMESTAMPTZ,                  -- in_app only
    PRIMARY KEY (home_id, event_id, channel)
);

-- Home trackers (§1.2): renewals and dates for a home. Predefined types come from
-- trackers.yaml; type = 'custom' uses the user's own label. Deliberately no fields for
-- amounts, policy or account numbers (§9.9).
CREATE TABLE home_trackers (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    home_id       UUID NOT NULL REFERENCES saved_homes(id) ON DELETE CASCADE,
    type          VARCHAR(40) NOT NULL,       -- key in trackers.yaml, or 'custom'
    label         VARCHAR(60),                -- required for 'custom'; optional rename otherwise
    provider      VARCHAR(60),                -- optional, e.g. the insurer's name
    due_on        DATE NOT NULL,
    repeat        VARCHAR(10) NOT NULL DEFAULT 'none',   -- none | monthly | yearly
    notify_days   INTEGER[] NOT NULL,         -- defaults from trackers.yaml
    note          VARCHAR(200),               -- never sent to analytics
    source        VARCHAR(10) NOT NULL DEFAULT 'user',   -- user | epc | move (suggested at hand-over)
    last_done_on  DATE,                       -- ticking off a repeating tracker rolls due_on forward
    last_sent     DATE,
    archived      BOOLEAN NOT NULL DEFAULT false,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ON home_trackers (due_on) WHERE NOT archived;

-- Moving plans (§1.3), part of Find. Not tied to a saved home until the move completes.
CREATE TABLE moving_plans (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id       UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    template      VARCHAR(20) NOT NULL,       -- buying | selling | renting (keys in moving.yaml)
    label         VARCHAR(60),
    postcode      VARCHAR(8),                 -- optional: the property being bought/rented/sold
    paon          VARCHAR(100),
    saon          VARCHAR(100),
    key_dates     JSONB NOT NULL DEFAULT '{}', -- { "offer_accepted": "2027-02-01", "exchange": null, ... }
    linked_plan_id UUID REFERENCES moving_plans(id) ON DELETE SET NULL, -- selling + buying share key dates
    status        VARCHAR(10) NOT NULL DEFAULT 'active', -- active | completed | archived
    home_id       UUID REFERENCES saved_homes(id) ON DELETE SET NULL,   -- set at hand-over
    read_only     BOOLEAN NOT NULL DEFAULT false,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    completed_at  TIMESTAMPTZ
);
CREATE INDEX ON moving_plans (user_id);

CREATE TABLE moving_tasks (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id       UUID NOT NULL REFERENCES moving_plans(id) ON DELETE CASCADE,
    template_task VARCHAR(50),                -- task ID in moving.yaml; null for custom tasks
    title         VARCHAR(120) NOT NULL,
    stage         VARCHAR(30) NOT NULL,
    due_on        DATE,                       -- calculated from key dates unless overridden
    due_overridden BOOLEAN NOT NULL DEFAULT false,
    done_at       TIMESTAMPTZ,
    note          VARCHAR(200),               -- never sent to analytics
    sort_order    INTEGER NOT NULL,
    remind        BOOLEAN NOT NULL DEFAULT true,
    last_sent     DATE
);
CREATE INDEX ON moving_tasks (plan_id);
CREATE INDEX ON moving_tasks (due_on) WHERE done_at IS NULL;
```

```sql
-- "Report a data issue" submissions (§9.7). Anonymous allowed.
CREATE TABLE data_issue_reports (
    id              SERIAL PRIMARY KEY,
    user_id         UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    oa_code         VARCHAR(9),
    location        GEOMETRY(Point, 4326),
    metric_id       VARCHAR(50),           -- key in metrics.yaml (a metric or a home card), or 'other'
    message         VARCHAR(2000) NOT NULL,
    contact_email   VARCHAR(255),          -- optional, for anonymous reporters
    data_version_id INTEGER REFERENCES data_versions(id),
    status          VARCHAR(20) NOT NULL DEFAULT 'new', -- new | confirmed | fixed | rejected
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

**Row-level security:**
- Enable it on **every table in the `public` schema**, because Supabase exposes that schema through its Data API. Data tables have no policies and no grants to the API roles: only the server and the ETL use them.
- Enable it on every user table.
- Users can read their own `profiles`, `subscriptions`, `entitlement_overrides`, `usage_counters`, `saved_searches`, `saved_homes`, `home_notifications`, `home_trackers` (through their homes), `moving_plans` and `moving_tasks` (through their plans) rows.
- Users can write only `profiles`, `saved_searches`, `saved_homes`, `home_trackers`, `moving_plans` and `moving_tasks`, plus `read_at` on their own `in_app` notifications; everything else is written by the service role (server, Stripe webhook, ETL and alerts worker). Creating a saved home, tracker or moving plan goes through the API so the `saved_homes`, `home_trackers` and `moving_plans` limits are checked (§9.4).
- `home_events` holds no personal data and has no per-user rows; it's read by the server and the alerts worker only.
- `data_issue_reports` is insert-only, through the API route (service role); there's no public read.
- **Retention:** `home_events` older than the longest timeline window (set in `metrics.yaml`) are deleted by the ETL; `home_notifications` older than 13 months are deleted.
- A trigger on `auth.users` insert creates the `profiles` row and a `subscriptions` row with `plan_id = 'free'`.

INSPIRE property boundaries live only in `plots-{yyyymm}.pmtiles` in v1, with no Postgres table. Add a table (`inspire_id`, `area_m2`, `geom`) only when a feature needs server-side plot queries, such as "plots over 0.5 acres in this area".
