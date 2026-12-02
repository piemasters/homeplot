"""Sub-score maths (§6.1). All distances and areas are in British National Grid metres."""


def percentile_national(value, higher_is_better=True):
    """SQL for an area's percentile (0 to 100, higher is better) among all England's areas.

    The best area gets 100 and the worst 0. Areas with the same value get the same percentile."""
    order = "" if higher_is_better else " DESC"
    return f"CAST(round(100 * percent_rank() OVER (ORDER BY {value}{order})) AS INTEGER)"


def percentile_regional(value, higher_is_better=True):
    """The same, among the areas in the same region (needs a `region_code` column)."""
    order = "" if higher_is_better else " DESC"
    return f"CAST(round(100 * percent_rank() OVER (PARTITION BY region_code ORDER BY {value}{order})) AS INTEGER)"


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
               {percentile_national("national")} AS greenspace_pct,
               {percentile_regional("regional")} AS greenspace_pct_region
        FROM ranked""")
