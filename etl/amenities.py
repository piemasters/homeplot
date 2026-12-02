"""Everyday places (§2, §6.1): shops, cafés, pubs, surgeries and the like within a walk of each area.

Reads table `areas` and the OpenStreetMap extract for England. The extract is cut down first, by GDAL, to the few kinds of
place `metrics.yaml` lists (git-ignored files in data/stage/osm). Writes:
  places     one row per place: category and position in metres
  amenities  oa_code, region_code, places (how many count), kinds (how many of the categories are within a walk),
             amenities_pct, amenities_pct_region
A place mapped both as a point and as a building outline may be counted twice; that is accepted in this first version.
"""
import os
import subprocess

import config
import download
import scoring

CONFIG = config.ROOT / "etl" / "osmconf.ini"


def sql_text(value):
    return str(value).replace("'", "''")


def tag_filter(categories):
    """The OGR attribute filter that keeps only places of the listed kinds."""
    tests = []
    for rule in categories.values():
        for key, values in rule.items():
            tests.append(f"{key} IN ({', '.join(repr(v) for v in values)})")
    return " OR ".join(sorted(set(tests)))


def category_sql(categories):
    """SQL giving each place's category from its amenity, shop and leisure tags."""
    parts = []
    for name, rule in categories.items():
        tests = [f"{key} IN ({', '.join(repr(v) for v in values)})" for key, values in rule.items()]
        parts.append(f"WHEN {' OR '.join(tests)} THEN '{sql_text(name)}'")
    return "CASE " + " ".join(parts) + " END"


def extract(pbf, folder, categories):
    """Writes `points.csv` and `polys.csv` in the folder, unless they are newer than the extract and the settings."""
    folder.mkdir(parents=True, exist_ok=True)
    stamp = folder / "filter.txt"
    wanted = tag_filter(categories)
    done = [folder / "points.csv", folder / "polys.csv"]
    if all(f.exists() and f.stat().st_mtime > pbf.stat().st_mtime for f in done) and stamp.exists() and stamp.read_text() == wanted:
        return
    environment = {**os.environ, "OSM_CONFIG_FILE": str(CONFIG)}
    jobs = [("points.csv", "points", "AS_XY"), ("polys.csv", "multipolygons", "AS_WKT")]
    running = []
    for name, layer, geometry in jobs:
        (folder / name).unlink(missing_ok=True)
        running.append(subprocess.Popen(["ogr2ogr", "-f", "CSV", str(folder / name), str(pbf), layer, "-where", wanted,
                                         "-lco", f"GEOMETRY={geometry}", "-select", "amenity,shop,leisure"], env=environment))
    if any(job.wait() for job in running):
        raise SystemExit("cutting down the OpenStreetMap extract failed")
    stamp.write_text(wanted)


def load_places(con, folder, categories):
    """Table `places(category, e, n)`."""
    kind = category_sql(categories)
    con.execute(f"""
        CREATE OR REPLACE TABLE places AS
        SELECT category, ST_X(p) AS e, ST_Y(p) AS n FROM (
            SELECT {kind} AS category, ST_Transform(ST_Point(TRY_CAST(X AS DOUBLE), TRY_CAST(Y AS DOUBLE)), 'EPSG:4326', 'EPSG:27700') AS p
            FROM read_csv('{sql_text(folder / "points.csv")}', header = true, all_varchar = true)
            UNION ALL
            SELECT {kind} AS category, ST_Transform(ST_Centroid(ST_GeomFromText(WKT)), 'EPSG:4326', 'EPSG:27700') AS p
            FROM read_csv('{sql_text(folder / "polys.csv")}', header = true, all_varchar = true))
        WHERE category IS NOT NULL AND p IS NOT NULL""")


def amenities(con, method):
    """Table `amenities` from tables `areas` and `places`."""
    radius, cap = float(method["radius_m"]), int(method["cap_per_category"])
    con.execute(f"""
        CREATE OR REPLACE TEMP TABLE places_near AS
        SELECT oa_code, category, count(*) AS n
        FROM (
            SELECT c.oa_code, s.category, sqrt(pow(s.e - c.e, 2) + pow(s.n - c.n, 2)) AS d
            FROM (SELECT oa_code, ST_X(centre) AS e, ST_Y(centre) AS n,
                         CAST(floor(ST_X(centre) / {radius}) AS BIGINT) + dx AS gx,
                         CAST(floor(ST_Y(centre) / {radius}) AS BIGINT) + dy AS gy
                  FROM areas, {scoring.NEIGHBOURS}) c
            JOIN (SELECT category, e, n, CAST(floor(e / {radius}) AS BIGINT) AS gx, CAST(floor(n / {radius}) AS BIGINT) AS gy
                  FROM places) s USING (gx, gy))
        WHERE d <= {radius}
        GROUP BY oa_code, category""")
    con.execute(f"""
        CREATE OR REPLACE TABLE amenities AS
        WITH measures AS (
            SELECT a.oa_code, a.region_code, coalesce(sum(CASE WHEN p.n IS NULL THEN 0 ELSE least(p.n, {cap}) END), 0) AS counted, count(p.category) AS kinds
            FROM areas a LEFT JOIN places_near p USING (oa_code) GROUP BY a.oa_code, a.region_code
        )
        SELECT oa_code, region_code, CAST(counted AS INTEGER) AS places, CAST(kinds AS INTEGER) AS kinds,
               {scoring.percentile_national("counted")} AS amenities_pct, {scoring.percentile_regional("counted")} AS amenities_pct_region
        FROM measures""")


def build_amenities(con, sources, method):
    folder = config.STAGE / "osm"
    extract(download.target("osm_england", sources["osm_england"]), folder, method["categories"])
    load_places(con, folder, method["categories"])
    amenities(con, method)


def main():
    import build  # here, not at the top, to keep imports in one direction

    sources = config.load_yaml(config.SOURCES)
    con = build.connect()
    print("amenities", flush=True)
    build_amenities(con, sources, config.metrics()["metrics"]["amenities"]["method"])
    print(con.execute("SELECT category, count(*) FROM places GROUP BY 1 ORDER BY 2 DESC").fetchall())
    print(con.execute("SELECT min(places), max(places), round(avg(places), 1), min(kinds), max(kinds) FROM amenities").fetchone())
    con.close()


if __name__ == "__main__":
    main()
