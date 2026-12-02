"""Surface-water risk (§2, §5, §6.2): each covered Output Area's highest risk band, from 0 (none) to 3 (high).

Source: Environment Agency Risk of Flooding from Surface Water, the extent layer with its High, Medium and Low bands.
Writes tables:
  sw_features   band ('High', 'Medium' or 'Low') and shape, as published (British National Grid)
  surface_water one row per covered area: its risk, and the share of the area at each level or worse
The shapes themselves aren't stored in the database: they're about seven times the detail of the river flood zones.
The Environment Agency says this isn't suitable for individual properties, so it is only ever shown for an area.
"""
import config
import download


def sql_text(value):
    return str(value).replace("'", "''")


def load_features(con, path, bands):
    """Tables `sw_features` and `sw_checks` (how many shapes were read). Shapes are repaired if invalid."""
    names = ", ".join(f"'{band}'" for band in bands)
    con.execute(f"""
        CREATE OR REPLACE TABLE sw_features AS
        SELECT band, geom FROM (
            SELECT risk_band AS band,
                   ST_CollectionExtract(coalesce(TRY(ST_MakeValid(shape)), TRY(ST_Buffer(shape, 0))), 3) AS geom
            FROM ST_Read('{sql_text(path)}') WHERE risk_band IN ({names}))
        WHERE geom IS NOT NULL AND NOT ST_IsEmpty(geom)""")
    con.execute(f"""
        CREATE OR REPLACE TABLE sw_checks AS
        SELECT count(*) AS shapes_read FROM ST_Read('{sql_text(path)}') WHERE risk_band IN ({names})""")


def risk(con, districts, threshold, bands):
    """Table `surface_water`. An area's risk is the highest level at which more than `threshold` of it is at that level
    or worse, otherwise 0. `bands` maps a band's name to its level: High 3, Medium 2, Low 1. Needs `areas` and `sw_features`."""
    con.execute(f"""
        CREATE OR REPLACE TEMP TABLE sw_covered AS
        SELECT oa_code, ST_Transform(geom, 'EPSG:4326', 'EPSG:27700') AS geom FROM areas WHERE lad_code IN ({districts})""")
    # Each shape is cut to each area it touches first: the shapes are huge, and the pieces are small.
    con.execute("""
        CREATE OR REPLACE TEMP TABLE sw_clips AS
        SELECT a.oa_code, f.band, ST_Intersection(a.geom, f.geom) AS geom
        FROM sw_covered a JOIN sw_features f ON ST_Intersects(f.geom, a.geom)""")
    levels = sorted(set(bands.values()), reverse=True)
    for level in levels:
        names = ", ".join(f"'{band}'" for band, value in bands.items() if value >= level)
        con.execute(f"""
            CREATE OR REPLACE TEMP TABLE sw_share_{level} AS
            SELECT c.oa_code, ST_Area(ST_Union_Agg(c.geom)) / ST_Area(any_value(a.geom)) AS share
            FROM sw_clips c JOIN sw_covered a USING (oa_code) WHERE c.band IN ({names})
            GROUP BY c.oa_code""")
    joins = " ".join(f"LEFT JOIN sw_share_{level} s{level} USING (oa_code)" for level in levels)
    cases = " ".join(f"WHEN coalesce(s{level}.share, 0) > {float(threshold)} THEN {level}" for level in levels)
    shares = ", ".join(f"round(coalesce(s{level}.share, 0), 3) AS share_level_{level}_or_worse" for level in levels)
    con.execute(f"""
        CREATE OR REPLACE TABLE surface_water AS
        SELECT c.oa_code, CASE {cases} ELSE 0 END AS surface_water_risk, {shares}
        FROM sw_covered c {joins}""")


def build_surface_water(con, sources, settings, districts):
    measure = settings["surface_water_risk"]
    load_features(con, download.target("ea_surface_water", sources["ea_surface_water"]), measure["bands"])
    risk(con, districts, measure["area_share_threshold"], measure["bands"])


def main():
    import build
    import build_tiles

    sources = config.load_yaml(config.SOURCES)
    con = build.connect()
    print("surface water", flush=True)
    build_surface_water(con, sources, config.metrics()["measures"], build_tiles.quoted(config.coverage()["districts"]))
    for band, count in con.execute("SELECT band, count(*) FROM sw_features GROUP BY 1 ORDER BY 1").fetchall():
        print(f"  {band} shapes: {count:,}")
    for level, count in con.execute("SELECT surface_water_risk, count(*) FROM surface_water GROUP BY 1 ORDER BY 1").fetchall():
        print(f"  areas at risk {level}: {count:,}")
    con.close()


if __name__ == "__main__":
    main()
