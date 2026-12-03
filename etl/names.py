"""Names for areas (§6.2): "the nearest place", and for Output Areas "near <street>", from OpenStreetMap, so the ranked list can
say where an area is and tell apart areas in the same place.

Reads table `areas` and the OpenStreetMap extract. Writes:
  area_names  level ('oa', 'lsoa', 'msoa'), code, name, street (Output Areas only; null if no named road is close)
An area is named for the nearest named place (a suburb, neighbourhood, village, town and so on) to its centre, if there is
one within `max_distance_m`, otherwise for its district. Larger areas use the centre of their Output Areas, weighted by residents.
The street is the nearest named road of an everyday kind (not a motorway or main road) within `STREET_DISTANCE_M` of the centre.
"""
import os
import subprocess

import config
import download

CONFIG = config.ROOT / "etl" / "osmconf.ini"
KINDS = ("suburb", "neighbourhood", "quarter", "village", "hamlet", "town", "city", "locality")
MAX_DISTANCE_M = 1500
STREET_DISTANCE_M = 250
STREET_KINDS = ("residential", "unclassified", "tertiary", "secondary", "living_street", "pedestrian", "service", "road")


def sql_text(value):
    return str(value).replace("'", "''")


def extract(pbf, folder):
    """Writes `place_points.csv` (position, name and kind of every named place point), unless it is newer than the extract."""
    folder.mkdir(parents=True, exist_ok=True)
    out = folder / "place_points.csv"
    if out.exists() and out.stat().st_mtime > pbf.stat().st_mtime:
        return out
    out.unlink(missing_ok=True)
    wanted = f"name IS NOT NULL AND place IN ({', '.join(repr(k) for k in KINDS)})"
    subprocess.run(["ogr2ogr", "-f", "CSV", str(out), str(pbf), "points", "-where", wanted, "-lco", "GEOMETRY=AS_XY",
                    "-select", "name,place"], check=True, env={**os.environ, "OSM_CONFIG_FILE": str(CONFIG)})
    return out


def extract_streets(pbf, folder, bbox):
    """Writes `streets.csv` (shape, name and kind of every named road of the kinds above, inside the box), unless it is newer than the extract."""
    out = folder / "streets.csv"
    if out.exists() and out.stat().st_mtime > pbf.stat().st_mtime:
        return out
    out.unlink(missing_ok=True)
    wanted = f"name IS NOT NULL AND highway IN ({', '.join(repr(k) for k in STREET_KINDS)})"
    west, south, east, north = bbox
    subprocess.run(["ogr2ogr", "-f", "CSV", str(out), str(pbf), "lines", "-spat", str(west), str(south), str(east), str(north),
                    "-where", wanted, "-lco", "GEOMETRY=AS_WKT", "-select", "name,highway"], check=True,
                   env={**os.environ, "OSM_CONFIG_FILE": str(CONFIG)})
    return out


def load_streets(con, path):
    """Table `street_lines(name, geom)` in British National Grid."""
    con.execute(f"""
        CREATE OR REPLACE TABLE street_lines AS
        SELECT name, ST_Transform(ST_GeomFromText(WKT), 'EPSG:4326', 'EPSG:27700') AS geom
        FROM read_csv('{sql_text(path)}', header = true, all_varchar = true) WHERE name IS NOT NULL""")


def load_places(con, path):
    """Table `place_points(name, kind, e, n)` in British National Grid metres."""
    con.execute(f"""
        CREATE OR REPLACE TABLE place_points AS
        SELECT name, place AS kind, ST_X(p) AS e, ST_Y(p) AS n FROM (
            SELECT name, place, ST_Transform(ST_Point(TRY_CAST(X AS DOUBLE), TRY_CAST(Y AS DOUBLE)), 'EPSG:4326', 'EPSG:27700') AS p
            FROM read_csv('{sql_text(path)}', header = true, all_varchar = true))
        WHERE p IS NOT NULL""")


def name_areas(con, districts, max_distance):
    """Table `area_names` for the areas in the districts (a dict of code to name): output areas, then their neighbourhoods and
    wider neighbourhoods, each named for the nearest place to its centre."""
    covered = ", ".join(f"'{sql_text(code)}'" for code in districts)
    con.execute("CREATE OR REPLACE TEMP TABLE district_names AS SELECT * FROM (VALUES " +
                ", ".join(f"('{sql_text(c)}', '{sql_text(n)}')" for c, n in districts.items()) + ") t(lad_code, district)")
    con.execute(f"""
        CREATE OR REPLACE TEMP TABLE centres AS
        SELECT 'oa' AS level, a.oa_code AS code, a.lad_code, ST_X(a.centre) AS e, ST_Y(a.centre) AS n
        FROM areas a WHERE a.lad_code IN ({covered})
        UNION ALL
        SELECT 'lsoa', a.lsoa_code, any_value(a.lad_code), sum(ST_X(a.centre) * t.residents) / sum(t.residents),
               sum(ST_Y(a.centre) * t.residents) / sum(t.residents)
        FROM areas a JOIN census_totals t USING (oa_code) WHERE a.lad_code IN ({covered}) GROUP BY a.lsoa_code
        UNION ALL
        SELECT 'msoa', a.msoa_code, any_value(a.lad_code), sum(ST_X(a.centre) * t.residents) / sum(t.residents),
               sum(ST_Y(a.centre) * t.residents) / sum(t.residents)
        FROM areas a JOIN census_totals t USING (oa_code) WHERE a.lad_code IN ({covered}) GROUP BY a.msoa_code""")
    radius = float(max_distance)
    # Squares as wide as the search distance, so each centre only looks at the nine around it.
    con.execute(f"""
        CREATE OR REPLACE TEMP TABLE nearest AS
        SELECT level, code, arg_min(name, d) AS name
        FROM (
            SELECT c.level, c.code, p.name, sqrt(pow(p.e - c.e, 2) + pow(p.n - c.n, 2)) AS d
            FROM (SELECT *, CAST(floor(e / {radius}) AS BIGINT) AS gx, CAST(floor(n / {radius}) AS BIGINT) AS gy FROM centres) c
            JOIN (SELECT name, e, n, CAST(floor(e / {radius}) AS BIGINT) + dx AS gx, CAST(floor(n / {radius}) AS BIGINT) + dy AS gy
                  FROM place_points, (VALUES (-1), (0), (1)) a(dx), (VALUES (-1), (0), (1)) b(dy)) p USING (gx, gy))
        WHERE d <= {radius}
        GROUP BY level, code""")
    street = float(STREET_DISTANCE_M)
    con.execute(f"""
        CREATE OR REPLACE TEMP TABLE nearest_street AS
        SELECT code, arg_min(name, d) AS street
        FROM (
            SELECT c.code, s.name, ST_Distance(c.p, s.geom) AS d
            FROM (SELECT code, ST_Point(e, n) AS p FROM centres WHERE level = 'oa') c
            JOIN street_lines s ON ST_DWithin(c.p, s.geom, {street}))
        GROUP BY code""")
    con.execute("""
        CREATE OR REPLACE TABLE area_names AS
        SELECT c.level, c.code, coalesce(n.name, d.district) AS name, s.street
        FROM centres c LEFT JOIN nearest n USING (level, code) JOIN district_names d USING (lad_code)
        LEFT JOIN nearest_street s ON c.level = 'oa' AND s.code = c.code""")


def build_names(con, sources, districts):
    pbf = download.target("osm_england", sources["osm_england"])
    load_places(con, extract(pbf, config.STAGE / "osm"))
    load_streets(con, extract_streets(pbf, config.STAGE / "osm", config.coverage()["bbox"]))
    name_areas(con, districts, MAX_DISTANCE_M)


def main():
    import build  # here, not at the top, to keep imports in one direction

    sources = config.load_yaml(config.SOURCES)
    con = build.connect()
    print("names", flush=True)
    build_names(con, sources, config.coverage()["districts"])
    print(con.execute("SELECT level, count(*), count(DISTINCT name) FROM area_names GROUP BY 1").fetchall())
    print(con.execute("SELECT name, count(*) FROM area_names WHERE level = 'oa' GROUP BY 1 ORDER BY 2 DESC LIMIT 8").fetchall())
    print(con.execute("SELECT count(*), count(street), count(DISTINCT name || ' ' || coalesce(street, '')) FROM area_names WHERE level = 'oa'").fetchone())
    print(con.execute("SELECT name, street FROM area_names WHERE level = 'oa' LIMIT 6").fetchall())
    con.close()


if __name__ == "__main__":
    main()
