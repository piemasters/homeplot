-- Phase 2: Environment Agency flood zone shapes for point-in-polygon lookups (§5). Cut into small pieces so a
-- lookup reads little. Replaced by each data load. Zones are indicative of an area, not of a property.
create table public.flood_areas (
    id    serial primary key,
    kind  varchar(20) not null check (kind in ('zone2', 'zone3', 'sw_low', 'sw_med', 'sw_high')),
    geom  extensions.geometry(Polygon, 4326) not null
);
create index flood_areas_geom_idx on public.flood_areas using gist (geom);

alter table public.flood_areas enable row level security;
revoke all on public.flood_areas from anon, authenticated;
revoke all on sequence public.flood_areas_id_seq from anon, authenticated;
