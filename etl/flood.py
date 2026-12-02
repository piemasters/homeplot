"""Flood zones (§2, §5, §6.2): each covered Output Area's highest flood zone, and the zone shapes themselves.

Source: Environment Agency Flood Zones 2 and 3 (rivers and sea), asked for the coverage box only. Zone 1 is
everywhere else, so it isn't in the data. Writes tables:
  flood_features  zone ('FZ2' or 'FZ3') and shape, as published
  flood           one row per covered area: its flood zone, and the share of the area in zone 3 and in zone 2 or 3
Zones are indicative of an area of land, not of any one property (Environment Agency).
"""
import config
import download


def sql_text(value):
    return str(value).replace("'", "''")


def load_features(con, path):
    """Tables `flood_features` and `flood_checks` (how many shapes were read). About one in eight published shapes is
    invalid (self-touching rings) and is repaired. A few (8 of 6,584 in October 2026) have no area at all, come out of
    the repair as lines, and are left out. The publish gate allows only a handful."""
    con.execute(f"""
        CREATE OR REPLACE TABLE flood_features AS
        SELECT zone, geom FROM (
            SELECT flood_zone AS zone,
                   ST_CollectionExtract(coalesce(TRY(ST_MakeValid(geom)), TRY(ST_Buffer(geom, 0))), 3) AS geom
            FROM ST_Read('{sql_text(path)}') WHERE flood_zone IN ('FZ2', 'FZ3'))
        WHERE geom IS NOT NULL AND NOT ST_IsEmpty(geom)""")
    con.execute(f"""
        CREATE OR REPLACE TABLE flood_checks AS
        SELECT count(*) AS shapes_read FROM ST_Read('{sql_text(path)}') WHERE flood_zone IN ('FZ2', 'FZ3')""")


def shapes(con, tolerance):
    """Table `flood_shapes`: the zone shapes as uploaded, simplified by `tolerance` degrees (0.00005 is about 5 m).
    The zones are modelled and indicative, so this loses nothing that matters, and the database upload is a third of the size."""
    con.execute(f"""
        CREATE OR REPLACE TABLE flood_shapes AS
        SELECT kind, geom FROM (
            SELECT CASE zone WHEN 'FZ2' THEN 'zone2' ELSE 'zone3' END AS kind,
                   ST_CollectionExtract(ST_SimplifyPreserveTopology(geom, {float(tolerance)}), 3) AS geom
            FROM flood_features)
        WHERE geom IS NOT NULL AND NOT ST_IsEmpty(geom)""")


def zones(con, districts, threshold):
    """Table `flood`. An area is in the highest zone that covers more than `threshold` of it, otherwise zone 1.

    Needs tables `areas(oa_code, lad_code, geom)` and `flood_features`. Shares are worked out in metres."""
    con.execute("CREATE OR REPLACE TEMP TABLE flood_bng AS SELECT zone, ST_Transform(geom, 'EPSG:4326', 'EPSG:27700') AS geom FROM flood_features")
    con.execute(f"""
        CREATE OR REPLACE TEMP TABLE covered AS
        SELECT oa_code, ST_Transform(geom, 'EPSG:4326', 'EPSG:27700') AS geom FROM areas WHERE lad_code IN ({districts})""")

    def share(name, zone_list):
        con.execute(f"""
            CREATE OR REPLACE TEMP TABLE {name} AS
            SELECT a.oa_code, ST_Area(ST_Intersection(any_value(a.geom), ST_Union_Agg(f.geom))) / ST_Area(any_value(a.geom)) AS share
            FROM covered a JOIN flood_bng f ON f.zone IN ({zone_list}) AND ST_Intersects(f.geom, a.geom)
            GROUP BY a.oa_code""")

    share("share3", "'FZ3'")
    share("share23", "'FZ2', 'FZ3'")
    con.execute(f"""
        CREATE OR REPLACE TABLE flood AS
        SELECT c.oa_code,
               CASE WHEN coalesce(s3.share, 0) > {float(threshold)} THEN 3
                    WHEN coalesce(s23.share, 0) > {float(threshold)} THEN 2 ELSE 1 END AS flood_zone,
               round(coalesce(s3.share, 0), 3) AS share_zone3, round(coalesce(s23.share, 0), 3) AS share_zone2_or_3
        FROM covered c LEFT JOIN share3 s3 USING (oa_code) LEFT JOIN share23 s23 USING (oa_code)""")


def build_flood(con, sources, settings, districts):
    load_features(con, download.target("ea_flood_zones", sources["ea_flood_zones"]))
    zones(con, districts, settings["flood_zone"]["area_share_threshold"])
    shapes(con, settings["flood_zone"]["shape_tolerance_degrees"])


def main():
    import build
    import build_tiles

    sources = config.load_yaml(config.SOURCES)
    con = build.connect()
    print("flood zones", flush=True)
    build_flood(con, sources, config.metrics()["measures"], build_tiles.quoted(config.coverage()["districts"]))
    features = con.execute("SELECT zone, count(*) FROM flood_features GROUP BY 1 ORDER BY 1").fetchall()
    print("features:", ", ".join(f"{zone} {count:,}" for zone, count in features))
    for zone, count in con.execute("SELECT flood_zone, count(*) FROM flood GROUP BY 1 ORDER BY 1").fetchall():
        print(f"  areas in zone {zone}: {count:,}")
    con.close()


if __name__ == "__main__":
    main()
