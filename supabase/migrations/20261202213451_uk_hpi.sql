-- Phase 5: the UK House Price Index (§2, §5): average price and index by area, month and type of home, for the coverage
-- districts, their regions and England. It isn't a sample, so it carries no sample size. The latest months are marked
-- provisional (they're revised as late registrations arrive). Each data version keeps its own copy of the whole series, and
-- goes with the version when old versions are pruned.
create table public.uk_hpi (
    area_code       varchar(9) not null,           -- a district (E06 to E09), a region (E12) or England (E92)
    month           date not null,                 -- first of the month
    property_type   char(1) not null check (property_type in ('A', 'D', 'S', 'T', 'F')),  -- A is all types
    index_value     real not null,
    average_price   integer not null,
    sales_volume    integer,                       -- only published for all types
    provisional     boolean not null default false,
    data_version_id integer not null references public.data_versions (id) on delete cascade,
    primary key (data_version_id, area_code, month, property_type)
);

alter table public.uk_hpi enable row level security;
revoke all on public.uk_hpi from anon, authenticated;
