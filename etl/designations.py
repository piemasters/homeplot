"""Conservation areas (§2, §5, §6.2): whether each covered Output Area is in one.

Source: planning.data.gov.uk, which collects them from local planning authorities and Historic England. The national set
is incomplete, so "not in one" can also mean the council hasn't supplied its areas. Writes tables:
  conservation_features  the shapes, with those that have ended left out
  conservation           one row per covered area: whether it is in a conservation area, and how much of it is
"""
import config
import download


def sql_text(value):
    return str(value).replace("'", "''")


def load_features(con, path):
    con.execute(f"""
        CREATE OR REPLACE TABLE conservation_features AS
        SELECT geom FROM (
            SELECT ST_CollectionExtract(coalesce(TRY(ST_MakeValid(geom)), TRY(ST_Buffer(geom, 0))), 3) AS geom
            FROM ST_Read('{sql_text(path)}') WHERE coalesce("end-date", '') = '')
        WHERE geom IS NOT NULL AND NOT ST_IsEmpty(geom)""")
    con.execute(f"""
        CREATE OR REPLACE TABLE conservation_checks AS
        SELECT count(*) AS shapes_read FROM ST_Read('{sql_text(path)}') WHERE coalesce("end-date", '') = ''""")


def areas_inside(con, districts, threshold):
    """Table `conservation`. An area counts as inside when more than `threshold` of it is in a conservation area.
    Shares are of area in degrees, which over one small Output Area is the same ratio as in metres."""
    con.execute(f"CREATE OR REPLACE TEMP TABLE cons_covered AS SELECT oa_code, geom FROM areas WHERE lad_code IN ({districts})")
    con.execute("""
        CREATE OR REPLACE TEMP TABLE cons_clips AS
        SELECT a.oa_code, ST_Intersection(a.geom, f.geom) AS geom
        FROM cons_covered a JOIN conservation_features f ON ST_Intersects(f.geom, a.geom)""")
    con.execute(f"""
        CREATE OR REPLACE TABLE conservation AS
        SELECT a.oa_code, coalesce(s.share, 0) > {float(threshold)} AS in_conservation_area, round(coalesce(s.share, 0), 3) AS share
        FROM cons_covered a
        LEFT JOIN (SELECT c.oa_code, ST_Area(ST_Union_Agg(c.geom)) / ST_Area(any_value(a.geom)) AS share
                   FROM cons_clips c JOIN cons_covered a USING (oa_code) GROUP BY c.oa_code) s USING (oa_code)""")


def build_conservation(con, sources, settings, districts):
    load_features(con, download.target("conservation_areas", sources["conservation_areas"]))
    areas_inside(con, districts, settings["in_conservation_area"]["area_share_threshold"])


def main():
    import build
    import build_tiles

    sources = config.load_yaml(config.SOURCES)
    con = build.connect()
    print("conservation areas", flush=True)
    build_conservation(con, sources, config.metrics()["measures"], build_tiles.quoted(config.coverage()["districts"]))
    print("shapes:", con.execute("SELECT count(*) FROM conservation_features").fetchone()[0])
    for inside, count in con.execute("SELECT in_conservation_area, count(*) FROM conservation GROUP BY 1 ORDER BY 1").fetchall():
        print(f"  areas {'inside' if inside else 'outside'}: {count:,}")
    con.close()


if __name__ == "__main__":
    main()
