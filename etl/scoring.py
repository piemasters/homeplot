"""Sub-score maths (§6.1). All distances and areas are in British National Grid metres."""


def greenspace(con, method):
    """Builds table `greenspace` from tables `areas(oa_code, region_code, centre)` and `sites(function, geom)`.

    The score combines the green space near an area's centre of population with the distance to its
    nearest park, each ranked against other areas, and is then ranked again: nationally and by region.
    """
    radius, search = float(method["radius_m"]), float(method["park_search_m"])
    weights = method["weights"]
    total = weights["area"] + weights["nearest_park"]
    w_area, w_park = weights["area"] / total, weights["nearest_park"] / total
    area_functions = ", ".join("'" + f.replace("'", "''") + "'" for f in method["area_functions"])
    park_functions = ", ".join("'" + f.replace("'", "''") + "'" for f in method["park_functions"])

    # Overlapping sites are merged before measuring, so no ground is counted twice.
    con.execute(f"""
        CREATE OR REPLACE TABLE green_near AS
        SELECT c.oa_code, ST_Area(ST_Union_Agg(ST_Intersection(c.circle, s.geom))) AS area_m2
        FROM (SELECT oa_code, ST_Buffer(centre, {radius}) AS circle FROM areas) c
        JOIN (SELECT geom FROM sites WHERE function IN ({area_functions})) s ON ST_Intersects(c.circle, s.geom)
        GROUP BY c.oa_code""")
    con.execute(f"""
        CREATE OR REPLACE TABLE park_near AS
        SELECT a.oa_code, min(ST_Distance(a.centre, s.geom)) AS park_m
        FROM areas a
        JOIN (SELECT geom FROM sites WHERE function IN ({park_functions})) s ON ST_DWithin(a.centre, s.geom, {search})
        GROUP BY a.oa_code""")
    con.execute(f"""
        CREATE OR REPLACE TABLE greenspace AS
        WITH measures AS (
            SELECT a.oa_code, a.region_code,
                   coalesce(g.area_m2, 0) AS area_m2,
                   least(coalesce(p.park_m, {search}), {search}) AS park_m
            FROM areas a LEFT JOIN green_near g USING (oa_code) LEFT JOIN park_near p USING (oa_code)
        ), ranked AS (
            SELECT *,
                   {w_area} * percent_rank() OVER (ORDER BY area_m2)
                 + {w_park} * percent_rank() OVER (ORDER BY park_m DESC) AS national,
                   {w_area} * percent_rank() OVER (PARTITION BY region_code ORDER BY area_m2)
                 + {w_park} * percent_rank() OVER (PARTITION BY region_code ORDER BY park_m DESC) AS regional
            FROM measures
        )
        SELECT oa_code, region_code, area_m2, park_m,
               CAST(round(100 * percent_rank() OVER (ORDER BY national)) AS INTEGER) AS greenspace_pct,
               CAST(round(100 * percent_rank() OVER (PARTITION BY region_code ORDER BY regional)) AS INTEGER)
                   AS greenspace_pct_region
        FROM ranked""")
