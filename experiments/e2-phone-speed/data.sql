-- E2: the 12 boroughs' areas (from E4) with made-up values for every attribute the map files carry (§6.2).
--   duckdb -no-agent data/raw/e4/e4.duckdb < experiments/e2-phone-speed/data.sql
LOAD spatial; SET geometry_always_xy = true;
CREATE OR REPLACE MACRO v(code, salt, n) AS CAST(hash(code || salt) % n AS INTEGER);
COPY (
  SELECT oa_code AS code, round(lat, 5) AS lat, round(lng, 5) AS lng,
    v(oa_code,'a',101) schools, v(oa_code,'b',101) safety, v(oa_code,'c',101) transport,
    v(oa_code,'d',101) amenities, v(oa_code,'e',101) greenspace, v(oa_code,'f',101) deprivation,
    v(oa_code,'g',101) schools_r, v(oa_code,'h',101) safety_r, v(oa_code,'i',101) transport_r,
    v(oa_code,'j',101) amenities_r, v(oa_code,'k',101) greenspace_r, v(oa_code,'l',101) deprivation_r,
    1 + (v(oa_code,'m',10) = 0)::INT * 2 AS flood_zone, (v(oa_code,'n',8) = 0)::INT * 2 AS surface_water_risk,
    100 + v(oa_code,'o',3000) AS station_m,
    700000 + v(oa_code,'p',400) * 1000 AS price_d, v(oa_code,'q',100) n_d, 450000 + v(oa_code,'r',300) * 1000 AS price_s, v(oa_code,'s',100) n_s,
    350000 + v(oa_code,'t',300) * 1000 AS price_t, v(oa_code,'u',100) n_t, 200000 + v(oa_code,'w',300) * 1000 AS price_f, v(oa_code,'x',100) n_f,
    geom
  FROM areas
) TO 'data/raw/e2/areas.geojsonl' WITH (FORMAT gdal, DRIVER 'GeoJSONSeq');
