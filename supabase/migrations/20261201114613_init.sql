-- Phase 1a: only the tables the first working version needs (§5). Later tables come in later migrations.

create extension if not exists postgis with schema extensions;

-- Every ETL run is recorded; reports and caches key off the version.
create table public.data_versions (
    id            serial primary key,
    created_at    timestamptz not null default now(),
    sources       jsonb not null,
    is_current    boolean not null default false
);
-- At most one current version.
create unique index data_versions_one_current on public.data_versions (is_current) where is_current;

-- Census Output Areas: the unit of scoring and map shading.
create table public.output_areas (
    oa_code       varchar(9) primary key,
    lsoa_code     varchar(9) not null,
    msoa_code     varchar(9) not null,
    lad_code      varchar(9) not null,
    region_code   varchar(9) not null,
    geom          extensions.geometry(MultiPolygon, 4326) not null,
    pop_centroid  extensions.geometry(Point, 4326) not null,
    population    integer
);
create index output_areas_geom_idx on public.output_areas using gist (geom);
create index output_areas_lsoa_idx on public.output_areas (lsoa_code);

-- Metric percentiles (0-100, higher = better) per area, national (England) and regional (§6.1).
create table public.oa_metrics (
    oa_code                 varchar(9) not null references public.output_areas (oa_code),
    data_version_id         integer not null references public.data_versions (id),
    schools_pct             real,
    safety_pct              real,
    transport_pct           real,
    amenities_pct           real,
    greenspace_pct          real,
    deprivation_pct         real,
    schools_pct_region      real,
    safety_pct_region       real,
    transport_pct_region    real,
    amenities_pct_region    real,
    greenspace_pct_region   real,
    deprivation_pct_region  real,
    crime_count_24m         integer,
    crime_level             varchar(4),
    overall_score           real,
    grade                   char(1),
    flood_zone              smallint,
    surface_water_risk      smallint,
    in_conservation_area    boolean,
    nearest_station_m       integer,
    median_price            jsonb,
    demographics            jsonb,
    tags                    text[] not null default '{}',
    primary key (oa_code, data_version_id)
);

-- Supabase exposes the public schema through its Data API. These tables are read and written only by
-- the server and the ETL, so row-level security is on with no policies, and the API roles get no access.
alter table public.data_versions enable row level security;
alter table public.output_areas  enable row level security;
alter table public.oa_metrics    enable row level security;
revoke all on public.data_versions, public.output_areas, public.oa_metrics from anon, authenticated;
revoke all on sequence public.data_versions_id_seq from anon, authenticated;
