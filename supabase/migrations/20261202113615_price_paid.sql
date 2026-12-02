-- Phase 2: the sales behind house-price medians (§5, §6.1), and a record of how many rows each data version loaded.

-- The publish gate (§4) compares each version's row counts with the one before.
alter table public.data_versions add column row_counts jsonb not null default '{}';

-- HM Land Registry Price Paid: standard sales of the four house types, for the coverage area only, over the
-- stored period (5 years in Stage 0, §11.4). Replaced by each data load; sales are facts, so they aren't versioned.
create table public.property_sales (
    transaction_id  uuid primary key,
    price           integer not null,
    transfer_date   date not null,
    postcode        varchar(8),
    property_type   char(1) not null check (property_type in ('D', 'S', 'T', 'F')),
    new_build       boolean,
    tenure          char(1),      -- F freehold, L leasehold
    paon            varchar(100),
    saon            varchar(100),
    street          varchar(255),
    oa_code         varchar(9) references public.output_areas (oa_code),
    geom            extensions.geometry(Point, 4326)  -- the postcode's point from the ONS Postcode Directory
);
create index property_sales_geom_idx on public.property_sales using gist (geom);
create index property_sales_address_idx on public.property_sales (postcode, paon, saon);
create index property_sales_date_idx on public.property_sales (transfer_date);
create index property_sales_oa_idx on public.property_sales (oa_code);

-- Read and written only by the server and the data pipeline, like the other data tables.
alter table public.property_sales enable row level security;
revoke all on public.property_sales from anon, authenticated;
