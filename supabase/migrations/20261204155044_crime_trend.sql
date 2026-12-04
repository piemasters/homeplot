-- Phase 6b: the recorded-crime trend for the home dashboard (§6.5). One row per Output Area in the coverage districts and data
-- version: the crimes and the rate per 1,000 residents in the latest 12 months and the 12 months before. It's at the area's own
-- level only if both periods have enough crimes (§6.1), otherwise its neighbourhood's, then its wider neighbourhood's; with none,
-- `level` is empty and the card says there isn't enough to show a trend. Crime is stored as these totals, never as points.
-- `gaps` says a police force that counts here missed months, so its crimes were scaled up to a full period.
create table public.crime_trend (
    data_version_id integer not null references public.data_versions (id) on delete cascade,
    oa_code         varchar(9) not null references public.output_areas (oa_code),
    level           varchar(4) check (level in ('oa', 'lsoa', 'msoa')),
    crimes_recent   integer,
    crimes_before   integer,
    residents       integer,
    rate_recent     real,
    rate_before     real,
    gaps            boolean,
    primary key (data_version_id, oa_code)
);

alter table public.crime_trend enable row level security;
revoke all on public.crime_trend from anon, authenticated;
