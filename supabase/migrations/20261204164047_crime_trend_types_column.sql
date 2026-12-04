-- Phase 6b: the recorded crimes of each type behind the trend (§6.5). A JSON list, biggest first, of
-- {category, recent, before}: the crimes of that type in the latest 12 months and the 12 before, at the same geography as the
-- trend (scaled up where a force missed months). Totals for the area only, never points.
-- (The migration before this one, crime_trend_types, was applied empty by mistake; it stays, and this one adds the column.)
alter table public.crime_trend add column types jsonb;
