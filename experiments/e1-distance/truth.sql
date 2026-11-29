-- Independent distances in British National Grid (metres). Run from the repo root.
INSTALL spatial; LOAD spatial;
SET geometry_always_xy = true;
COPY (
  WITH pins(pin, lng, lat) AS (VALUES ('croydon', -0.0925, 51.3755), ('sutton', -0.1913, 51.3595), ('purley', -0.114, 51.3375)),
  oa AS (
    SELECT OA21CD AS oa,
      ST_Transform(geom, 'OGC:CRS84', 'EPSG:27700') AS shape,
      ST_Transform(ST_Point(LONG, LAT), 'OGC:CRS84', 'EPSG:27700') AS centre
    FROM ST_Read('data/raw/e1-oa/oa.geojson')
  )
  SELECT pin, oa,
    ST_Distance(shape, ST_Transform(ST_Point(lng, lat), 'OGC:CRS84', 'EPSG:27700')) AS shape_m,
    ST_Distance(centre, ST_Transform(ST_Point(lng, lat), 'OGC:CRS84', 'EPSG:27700')) AS centre_m
  FROM oa, pins
) TO 'data/raw/e1-oa/truth.json' (ARRAY true);
