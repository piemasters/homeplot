"""Sub-score maths (§6.1). All distances and areas are in British National Grid metres."""


def percentile_national(value, higher_is_better=True):
    """SQL for an area's percentile (0 to 100, higher is better) among all England's areas.

    The best area gets 100 and the worst 0. Areas with the same value get the same percentile. An area with no value gets
    none, and doesn't count in anyone else's ranking."""
    order = "" if higher_is_better else " DESC"
    return (f"CASE WHEN {value} IS NULL THEN NULL ELSE CAST(round(100 * (rank() OVER (ORDER BY {value}{order} NULLS LAST) - 1)"
            f" / nullif(count({value}) OVER () - 1, 0)) AS INTEGER) END")


def percentile_regional(value, higher_is_better=True):
    """The same, among the areas in the same region (needs a `region_code` column)."""
    order = "" if higher_is_better else " DESC"
    return (f"CASE WHEN {value} IS NULL THEN NULL ELSE CAST(round(100 * (rank() OVER (PARTITION BY region_code ORDER BY {value}{order}"
            f" NULLS LAST) - 1) / nullif(count({value}) OVER (PARTITION BY region_code) - 1, 0)) AS INTEGER) END")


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


def deprivation(con, imd_csv, method):
    """Table `deprivation(oa_code, region_code, imd_score, deprivation_pct, deprivation_pct_region)` from table `areas`.

    Every Output Area takes the score of the neighbourhood (LSOA) it's in. A less deprived neighbourhood scores higher.
    Areas whose neighbourhood isn't in the file get no score."""
    lsoa, score = method["lsoa_column"].replace('"', '""'), method["score_column"].replace('"', '""')
    path = str(imd_csv).replace("'", "''")
    con.execute(f"""
        CREATE OR REPLACE TABLE deprivation AS
        SELECT a.oa_code, a.region_code, d.imd_score,
               {percentile_national("d.imd_score", higher_is_better=False)} AS deprivation_pct,
               {percentile_regional("d.imd_score", higher_is_better=False)} AS deprivation_pct_region
        FROM areas a
        LEFT JOIN (SELECT "{lsoa}" AS lsoa_code, TRY_CAST("{score}" AS DOUBLE) AS imd_score
                   FROM read_csv('{path}', header = true, all_varchar = true)) d ON d.lsoa_code = a.lsoa_code""")


NEIGHBOURS = "(VALUES (-1), (0), (1)) a(dx), (VALUES (-1), (0), (1)) b(dy)"


def near(con, name, stops, radius, nearest):
    """Table `name(oa_code, value)` from tables `areas(oa_code, centre)` and `stops(e, n)`: for each area, how many stops
    are within `radius` metres of its centre (nearest=False), or the distance to the nearest one within it (nearest=True).

    Stops are sorted into squares `radius` metres wide first, so each area only looks at the nine squares around it."""
    value = "min(d)" if nearest else "count(*)"
    con.execute(f"""
        CREATE OR REPLACE TEMP TABLE {name} AS
        SELECT oa_code, {value} AS value
        FROM (
            SELECT c.oa_code, sqrt(pow(s.e - c.e, 2) + pow(s.n - c.n, 2)) AS d
            FROM (SELECT oa_code, ST_X(centre) AS e, ST_Y(centre) AS n,
                         CAST(floor(ST_X(centre) / {radius}) AS BIGINT) + dx AS gx,
                         CAST(floor(ST_Y(centre) / {radius}) AS BIGINT) + dy AS gy
                  FROM areas, {NEIGHBOURS}) c
            JOIN (SELECT e, n, CAST(floor(e / {radius}) AS BIGINT) AS gx, CAST(floor(n / {radius}) AS BIGINT) AS gy FROM {stops}) s
              USING (gx, gy))
        WHERE d <= {radius}
        GROUP BY oa_code""")


def transport(con, stops_csv, method):
    """Table `transport(oa_code, region_code, rail_m, bus_stops, transport_pct, transport_pct_region)` from table `areas`.

    The score combines how near the nearest rail, metro or tram stop is with how many bus stops are within a short walk,
    each ranked against other areas, and is then ranked again: nationally and by region. `rail_m` is the distance in
    metres, at most `rail_search_m` (it also serves as "distance to a station"). Distances are from the centre of population."""
    quoted = lambda values: ", ".join("'" + v.replace("'", "''") + "'" for v in values)
    path = str(stops_csv).replace("'", "''")
    con.execute(f"""
        CREATE OR REPLACE TEMP TABLE stops_all AS
        SELECT StopType AS kind, TRY_CAST(Easting AS DOUBLE) AS e, TRY_CAST(Northing AS DOUBLE) AS n
        FROM read_csv('{path}', header = true, all_varchar = true, ignore_errors = true)
        WHERE Status = 'active' AND Easting IS NOT NULL AND Northing IS NOT NULL""")
    con.execute(f"CREATE OR REPLACE TEMP TABLE rail_stops AS SELECT e, n FROM stops_all WHERE kind IN ({quoted(method['rail_types'])})")
    con.execute(f"CREATE OR REPLACE TEMP TABLE bus_stops AS SELECT e, n FROM stops_all WHERE kind IN ({quoted(method['bus_types'])})")
    rail_search, bus_radius = float(method["rail_search_m"]), float(method["bus_radius_m"])
    near(con, "rail_near", "rail_stops", rail_search, nearest=True)
    near(con, "bus_near", "bus_stops", bus_radius, nearest=False)
    weights = method["weights"]
    total = weights["rail"] + weights["bus"]
    w_rail, w_bus = weights["rail"] / total, weights["bus"] / total
    con.execute(f"""
        CREATE OR REPLACE TABLE transport AS
        WITH measures AS (
            SELECT a.oa_code, a.region_code, least(coalesce(r.value, {rail_search}), {rail_search}) AS rail_m,
                   coalesce(b.value, 0) AS bus_stops
            FROM areas a LEFT JOIN rail_near r USING (oa_code) LEFT JOIN bus_near b USING (oa_code)
        ), ranked AS (
            SELECT *,
                   {w_rail} * percent_rank() OVER (ORDER BY rail_m DESC) + {w_bus} * percent_rank() OVER (ORDER BY bus_stops) AS national,
                   {w_rail} * percent_rank() OVER (PARTITION BY region_code ORDER BY rail_m DESC)
                 + {w_bus} * percent_rank() OVER (PARTITION BY region_code ORDER BY bus_stops) AS regional
            FROM measures
        )
        SELECT oa_code, region_code, CAST(round(rail_m) AS INTEGER) AS rail_m, CAST(bus_stops AS INTEGER) AS bus_stops,
               {percentile_national("national")} AS transport_pct, {percentile_regional("regional")} AS transport_pct_region
        FROM ranked""")

