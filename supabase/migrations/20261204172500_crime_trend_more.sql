-- Phase 6b: more behind the recorded-crime trend (§6.5), all as totals for the area, never points:
--   monthly      {first: 'yyyy-mm', counts: [...]}: the crimes in each month of the window at the trend's geography, null for a
--                month in which a force that counts there supplied nothing
--   lad_rate     the rate per 1,000 residents in the council area over the latest 12 months, for comparison (null where its
--                police force supplies no data)
--   england_rate the same for England, counting only council areas with data
--   outcomes     [{outcome, count}]: how the crimes of the earlier 12 months ended up, in the plain groups from metrics.yaml
alter table public.crime_trend
    add column monthly jsonb,
    add column lad_rate real,
    add column england_rate real,
    add column outcomes jsonb;
