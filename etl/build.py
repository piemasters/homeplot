"""Prepares England's areas and scores them. Output: tables in data/stage/etl.duckdb."""
import duckdb

import amenities
import census
import config
import crime
import designations
import download
import flood
import hpi
import names
import prices
import schools
import scoring
import surface_water
import tags
from build_tiles import quoted


def connect(path=None):
    config.STAGE.mkdir(parents=True, exist_ok=True)
    con = duckdb.connect(str(path or config.STAGE / "etl.duckdb"))
    con.execute("INSTALL spatial")
    con.execute("LOAD spatial")
    con.execute("SET geometry_always_xy = true")
    return con


def sql_path(key, sources):
    return str(download.target(key, sources[key])).replace("'", "''")


def areas_lookup(con, lsoa_msoa, district_region):
    """Table `lookup`: each English area's neighbourhood, district and region codes."""
    con.execute(f"""
        CREATE OR REPLACE TABLE lookup AS
        SELECT n.OA21CD AS oa_code, n.LSOA21CD AS lsoa_code, n.MSOA21CD AS msoa_code,
               d.LAD25CD AS lad_code, d.RGN25CD AS region_code
        FROM read_json('{lsoa_msoa}', format = 'newline_delimited') n
        JOIN read_json('{district_region}', format = 'newline_delimited') d USING (OA21CD)""")


def main():
    sources = config.load_yaml(config.SOURCES)
    con = connect()
    print("areas", flush=True)
    areas_lookup(con, sql_path("oa_lsoa_msoa", sources), sql_path("oa_district_region", sources))
    con.execute(f"""
        CREATE OR REPLACE TABLE boundaries AS
        SELECT OA21CD AS oa_code, ST_MakeValid(geom) AS geom FROM ST_Read('{sql_path("oa_boundaries", sources)}')""")
    con.execute(f"""
        CREATE OR REPLACE TABLE centroids AS
        SELECT CODE AS oa_code, geom FROM ST_Read('{sql_path("oa_centroids", sources)}')""")
    # `areas` holds every English area; `centre` is the population-weighted centroid in metres.
    con.execute("""
        CREATE OR REPLACE TABLE areas AS
        SELECT b.oa_code, l.lsoa_code, l.msoa_code, l.lad_code, l.region_code, b.geom, c.geom AS centre_lnglat,
               ST_Transform(c.geom, 'EPSG:4326', 'EPSG:27700') AS centre
        FROM boundaries b JOIN lookup l USING (oa_code) JOIN centroids c USING (oa_code)""")
    print("green space sites", flush=True)
    layer = "greenspace_site"
    con.execute(f"""
        CREATE OR REPLACE TABLE sites AS
        SELECT "function" AS function, ST_MakeValid(ST_Force2D(geometry)) AS geom
        FROM ST_Read('{sql_path("os_open_greenspace", sources)}', layer = '{layer}')""")
    print("green space scores", flush=True)
    scoring.greenspace(con, config.metrics()["metrics"]["greenspace"]["method"])
    for row in con.execute("""
            SELECT count(*), min(greenspace_pct), max(greenspace_pct), round(median(area_m2)), round(median(park_m))
            FROM greenspace""").fetchall():
        count, low, high, area, park = row
        print(f"areas scored {count}, score {low} to {high}, median green space {area:.0f} m2, median distance to a park {park:.0f} m")
    print("transport", flush=True)
    scoring.transport(con, download.target("naptan", sources["naptan"]), config.metrics()["metrics"]["transport"]["method"])
    print("deprivation", flush=True)
    scoring.deprivation(con, download.target("imd25", sources["imd25"]), config.metrics()["metrics"]["deprivation"]["method"])
    print("prices", flush=True)
    prices.build_prices(con, sources, config.metrics()["prices"])
    print("census", flush=True)
    census.build_census(con, sources, config.metrics()["census"])
    print("schools", flush=True)
    schools.build_schools(con, sources, config.metrics()["metrics"]["schools"]["method"])
    print("amenities", flush=True)
    amenities.build_amenities(con, sources, config.metrics()["metrics"]["amenities"]["method"])
    print("crime", flush=True)
    crime.build_crime(con, sources, config.metrics()["metrics"]["safety"]["method"], config.metrics()["crime"])
    print("flood zones", flush=True)
    flood.build_flood(con, sources, config.metrics()["measures"], quoted(config.coverage()["districts"]))
    print("conservation areas", flush=True)
    designations.build_conservation(con, sources, config.metrics()["measures"], quoted(config.coverage()["districts"]))
    print("price index", flush=True)
    districts = list(config.coverage()["districts"])
    regions = [r[0] for r in con.execute("SELECT DISTINCT region_code FROM areas WHERE list_contains(?, lad_code)", [districts]).fetchall()]
    hpi.build_hpi(con, download.target("uk_hpi", sources["uk_hpi"]), [*districts, *regions], "2015-01-01", config.metrics()["home"]["hpi_provisional_months"])
    print("surface water", flush=True)
    surface_water.build_surface_water(con, sources, config.metrics()["measures"], quoted(config.coverage()["districts"]))
    print("area names", flush=True)
    names.build_names(con, sources, config.coverage()["districts"])
    print("tags and grades", flush=True)
    tags.build_tags(con, config.metrics())
    con.close()


if __name__ == "__main__":
    main()
