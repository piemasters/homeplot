-- E4: build one CSV per table and borough, shaped like the §5 tables. Run from the repo root:
--   duckdb -no-agent data/raw/e4/e4.duckdb < experiments/e4-db-size/prepare.sql
INSTALL spatial; LOAD spatial; SET geometry_always_xy = true;

-- Candidate boroughs, in load order (D3 is still open; this is only what gets measured).
CREATE OR REPLACE TABLE lads AS SELECT * FROM (VALUES
  (1,'E09000008','Croydon'), (2,'E09000029','Sutton'), (3,'E09000024','Merton'), (4,'E09000022','Lambeth'),
  (5,'E09000006','Bromley'), (6,'E09000032','Wandsworth'), (7,'E07000211','Reigate and Banstead'),
  (8,'E09000021','Kingston upon Thames'), (9,'E07000215','Tandridge'), (10,'E07000208','Epsom and Ewell'),
  (11,'E09000028','Southwark'), (12,'E09000023','Lewisham')) t(n, lad_code, lad_name);

CREATE OR REPLACE TABLE onspd AS
  SELECT pcds, doterm, oa21cd, lsoa21cd, msoa21cd, lad26cd, rgn26cd, lat, long
  FROM read_csv('data/raw/e4/onspd/ONSPD_AUG_2026_UK.csv', header = true, all_varchar = true);

CREATE OR REPLACE TABLE areas AS
  WITH lk AS (
    SELECT oa21cd, mode(lsoa21cd) lsoa, mode(msoa21cd) msoa, mode(lad26cd) lad, mode(rgn26cd) rgn
    FROM onspd WHERE oa21cd LIKE 'E%' GROUP BY oa21cd)
  SELECT l.n, lk.oa21cd oa_code, lk.lsoa, lk.msoa, lk.lad, lk.rgn, b.LAT lat, b.LONG lng, b.geom
  FROM ST_Read('data/raw/e4/boundaries/oa.geojson') b
  JOIN lk ON lk.oa21cd = b.OA21CD JOIN lads l ON l.lad_code = lk.lad;

-- Price Paid: category A, five years, the four house types.
CREATE OR REPLACE TABLE sales AS
  SELECT a.n, p.id, p.price, CAST(p.date AS DATE) d, p.postcode, p.type, p.new, p.tenure, p.paon, p.saon, p.street,
         a.oa_code, TRY_CAST(o.long AS DOUBLE) lng, TRY_CAST(o.lat AS DOUBLE) lat
  FROM read_csv('data/raw/e4/ppd/pp-*.csv', header = false, all_varchar = true, quote = '"', escape = '"',
       names = ['id','price','date','postcode','type','new','tenure','paon','saon','street','locality','town','district','county','cat','status']) p
  JOIN onspd o ON o.pcds = p.postcode
  JOIN (SELECT DISTINCT n, oa_code, lad FROM areas) a ON a.oa_code = o.oa21cd
  WHERE p.cat = 'A' AND p.type IN ('D','S','T','F') AND CAST(p.date AS DATE) >= DATE '2021-11-01';

-- Named road links, cut by area. One "street" per name and MSOA (a stand-in for the real grouping).
CREATE OR REPLACE TABLE area_bng AS SELECT n, oa_code, msoa, ST_Transform(geom, 'EPSG:4326', 'EPSG:27700') geom FROM areas;
CREATE OR REPLACE TABLE links AS
  SELECT row_number() OVER () link_id, name1 AS name, geom
  FROM ST_Read('data/raw/e4/openroads/TQ_RoadLink.shp') WHERE name1 IS NOT NULL AND name1 <> '';
CREATE OR REPLACE TABLE pieces AS
  SELECT l.link_id, l.name, a.n, a.oa_code, a.msoa, ST_Length(ST_Intersection(l.geom, a.geom)) m,
         ST_Within(ST_Centroid(l.geom), a.geom) owns
  FROM links l JOIN area_bng a ON ST_Intersects(l.geom, a.geom);
CREATE OR REPLACE TABLE link_home AS
  SELECT link_id, arg_max(msoa, (owns::INT * 1e9) + m) msoa, arg_max(n, (owns::INT * 1e9) + m) n FROM pieces GROUP BY link_id;
CREATE OR REPLACE TABLE streets AS
  SELECT row_number() OVER (ORDER BY min(h.n), h.msoa, l.name) id, min(h.n) n, l.name, h.msoa,
         ST_Transform(ST_Collect(list(l.geom)), 'EPSG:27700', 'EPSG:4326') geom
  FROM links l JOIN link_home h USING (link_id) GROUP BY l.name, h.msoa;
CREATE OR REPLACE TABLE street_oas AS
  SELECT s.n, s.id street_id, p.oa_code, sum(p.m) / sum(sum(p.m)) OVER (PARTITION BY s.id) AS share
  FROM pieces p JOIN link_home h USING (link_id) JOIN streets s ON s.name = p.name AND s.msoa = h.msoa
  JOIN (SELECT DISTINCT oa_code, n FROM areas) a ON a.oa_code = p.oa_code
  WHERE p.m > 1 AND a.n <= s.n   -- areas loaded no later than the street, so foreign keys hold
  GROUP BY s.n, s.id, p.oa_code;

-- Crime: count by area, month and category.
CREATE OR REPLACE TABLE crimes AS
  SELECT "Month" AS month, "Crime type" AS category, "Longitude" AS lng, "Latitude" AS lat
  FROM read_csv('data/raw/e4/police/*-street.csv', header = true, union_by_name = true) WHERE "Longitude" IS NOT NULL;
CREATE OR REPLACE TABLE crime_points AS
  SELECT p.lng, p.lat, any_value(a.oa_code) oa_code, any_value(a.n) n
  FROM (SELECT DISTINCT lng, lat FROM crimes) p JOIN areas a ON ST_Intersects(a.geom, ST_Point(p.lng, p.lat))
  GROUP BY p.lng, p.lat;
CREATE OR REPLACE TABLE crime_oa AS
  SELECT p.n, p.oa_code, CAST(c.month || '-01' AS DATE) AS month, c.category, count(*) AS count
  FROM crimes c JOIN crime_points p USING (lng, lat) GROUP BY ALL;

CREATE OR REPLACE MACRO wkt(g, kind) AS 'SRID=4326;' ||
  CASE WHEN ST_AsText(g) LIKE kind || ' %' THEN 'MULTI' || kind || ' (' || substr(ST_AsText(g), length(kind) + 2) || ')' ELSE ST_AsText(g) END;
CREATE OR REPLACE TABLE output_areas_csv AS
  SELECT n, oa_code, lsoa, msoa, lad, rgn, wkt(geom, 'POLYGON') geom, 'SRID=4326;POINT(' || lng || ' ' || lat || ')' centroid, 310 population FROM areas;
CREATE OR REPLACE TABLE streets_csv AS
  SELECT n, id, 'id' || id os_road_id, name, 'Town' town, lower(regexp_replace(name, '[^A-Za-z0-9]+', '-', 'g')) || '-' || id slug,
         wkt(geom, 'LINESTRING') geom, 'SRID=4326;POINT(' || ST_X(ST_Centroid(geom)) || ' ' || ST_Y(ST_Centroid(geom)) || ')' centroid FROM streets;
CREATE OR REPLACE TABLE property_sales_csv AS
  SELECT n, id, price, d, postcode, type, new = 'Y' AS new_build, tenure, paon, saon, street, oa_code,
         'SRID=4326;POINT(' || lng || ' ' || lat || ')' geom FROM sales;
CREATE OR REPLACE TABLE street_output_areas_csv AS SELECT * FROM street_oas;
CREATE OR REPLACE TABLE crime_oa_month_csv AS SELECT * FROM crime_oa;

COPY (FROM output_areas_csv) TO 'data/raw/e4/stage/output_areas' (FORMAT csv, PARTITION_BY (n), OVERWRITE);
COPY (FROM streets_csv) TO 'data/raw/e4/stage/streets' (FORMAT csv, PARTITION_BY (n), OVERWRITE);
COPY (FROM street_output_areas_csv) TO 'data/raw/e4/stage/street_output_areas' (FORMAT csv, PARTITION_BY (n), OVERWRITE);
COPY (FROM property_sales_csv) TO 'data/raw/e4/stage/property_sales' (FORMAT csv, PARTITION_BY (n), OVERWRITE);
COPY (FROM crime_oa_month_csv) TO 'data/raw/e4/stage/crime_oa_month' (FORMAT csv, PARTITION_BY (n), OVERWRITE);

.mode markdown
SELECT l.n, l.lad_name, (SELECT count(*) FROM areas x WHERE x.n = l.n) oas, (SELECT count(*) FROM sales x WHERE x.n = l.n) sales,
  (SELECT count(*) FROM streets x WHERE x.n = l.n) streets, (SELECT count(*) FROM street_oas x WHERE x.n = l.n) street_oas,
  (SELECT count(*) FROM crime_oa x WHERE x.n = l.n) crime_rows, (SELECT count(DISTINCT month) FROM crime_oa x WHERE x.n = l.n) crime_months
FROM lads l ORDER BY n;
SELECT min(d), max(d) FROM sales;
