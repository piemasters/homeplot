"""Recorded crime (§2, §6.1): street-level police records placed in Output Areas and turned into a rate per 1,000 residents.

Reads tables `areas` and `census_totals` and the street files of the latest months (data.police.uk), and writes:
  crime_points    one row per located crime of a counted type: month, force, area, type of crime, and what became of it, and a weight (below)
  crime_coverage  one row per force and month: the number of records in the files (counted types or not)
  safety          oa_code, region_code, crimes (in the window), residents, level ('oa', 'lsoa' or 'msoa'), rate (per 1,000),
                  safety_pct, safety_pct_region (higher is safer)
  crime_trend     oa_code, level, the crimes in the latest period and the one before, residents, the rate per 1,000 in each,
                  the crimes of each type in both periods (a JSON list, biggest first), the crimes in each month of the window (JSON, null
                  where a force that counts there supplied nothing), the rate per 1,000 in the council area and in England for comparison,
                  how the crimes of the earlier period ended up (JSON, grouped in `crime.outcome_groups`), and whether a force that
                  counts there missed months (§6.5)

Following §6.1, an area's rate uses its own crimes if there are at least `min_count` of them, otherwise its neighbourhood's
(LSOA), otherwise its wider neighbourhood's (MSOA). Anti-social behaviour isn't recorded crime and is left out.
A force that is missing some months (it didn't supply them) has its crimes counted up to a full window, so its areas
aren't made to look safer; a force with no data at all has no safety score. The `crimes` shown are the real count.
"""
import config
import download
import scoring


def sql_text(value):
    return str(value).replace("'", "''")


def load_points(con, files, window_months, left_out):
    """Tables `crime_points` and `crime_coverage` from the unpacked street files."""
    con.execute(f"""
        CREATE OR REPLACE TEMP TABLE crime_raw AS
        SELECT "Month" AS month, "Reported by" AS force, "Crime type" AS kind, "Last outcome category" AS outcome,
               TRY_CAST(Longitude AS DOUBLE) AS x, TRY_CAST(Latitude AS DOUBLE) AS y
        FROM read_csv('{sql_text(files)}', header = true, all_varchar = true, union_by_name = true)""")
    latest = con.execute("SELECT max(month) FROM crime_raw").fetchone()[0]
    first = con.execute("SELECT strftime(CAST(? || '-01' AS DATE) - INTERVAL (? - 1) MONTH, '%Y-%m')", [latest, int(window_months)]).fetchone()[0]
    con.execute("CREATE OR REPLACE TABLE crime_coverage AS SELECT force, month, count(*) AS records FROM crime_raw GROUP BY ALL")
    kinds = ", ".join(f"'{sql_text(k)}'" for k in left_out) or "''"
    con.execute(f"""
        CREATE OR REPLACE TABLE crime_points AS
        SELECT p.month, p.force, a.oa_code, p.kind, p.outcome, {int(window_months)} * 1.0 / f.months AS weight
        FROM (SELECT * FROM crime_raw WHERE x IS NOT NULL AND y IS NOT NULL AND month BETWEEN '{first}' AND '{latest}'
                    AND kind NOT IN ({kinds})) p
        JOIN (SELECT force, count(DISTINCT month) AS months FROM crime_coverage WHERE month BETWEEN '{first}' AND '{latest}'
              GROUP BY force) f ON f.force = p.force
        JOIN areas a ON ST_Intersects(a.geom, ST_Point(p.x, p.y))""")
    con.execute("CREATE OR REPLACE TABLE crime_window AS SELECT ? AS first_month, ? AS last_month, ? AS months", [first, latest, int(window_months)])


def rates(con, min_count):
    """Table `safety` from tables `crime_points`, `areas` and `census_totals`."""
    enough = int(min_count)
    con.execute("""
        CREATE OR REPLACE TEMP TABLE crime_oa AS
        SELECT a.oa_code, a.lsoa_code, a.msoa_code, a.region_code, coalesce(c.n, 0) AS n, coalesce(c.w, 0) AS w, t.residents
        FROM areas a JOIN census_totals t USING (oa_code)
        LEFT JOIN (SELECT oa_code, count(*) AS n, sum(weight) AS w FROM crime_points GROUP BY oa_code) c USING (oa_code)""")
    for level in ("lsoa", "msoa"):
        con.execute(f"""
            CREATE OR REPLACE TEMP TABLE crime_{level} AS
            SELECT {level}_code AS code, sum(n) AS n, sum(w) AS w, sum(residents) AS residents FROM crime_oa GROUP BY 1""")
    con.execute(f"""
        CREATE OR REPLACE TABLE safety AS
        WITH chosen AS (
            SELECT o.oa_code, o.region_code,
                   CASE WHEN o.n >= {enough} THEN 'oa' WHEN l.n >= {enough} THEN 'lsoa' WHEN m.n >= {enough} THEN 'msoa' END AS level,
                   CASE WHEN o.n >= {enough} THEN o.n WHEN l.n >= {enough} THEN l.n WHEN m.n >= {enough} THEN m.n END AS crimes,
                   CASE WHEN o.n >= {enough} THEN o.w WHEN l.n >= {enough} THEN l.w WHEN m.n >= {enough} THEN m.w END AS weighted,
                   CASE WHEN o.n >= {enough} THEN o.residents WHEN l.n >= {enough} THEN l.residents
                        WHEN m.n >= {enough} THEN m.residents END AS residents
            FROM crime_oa o JOIN crime_lsoa l ON l.code = o.lsoa_code JOIN crime_msoa m ON m.code = o.msoa_code
        ), rated AS (
            SELECT *, CASE WHEN residents > 0 THEN 1000.0 * weighted / residents END AS rate FROM chosen
        )
        SELECT oa_code, region_code, CAST(crimes AS INTEGER) AS crimes, CAST(residents AS INTEGER) AS residents, level,
               round(rate, 1) AS rate, {scoring.percentile_national("rate", higher_is_better=False)} AS safety_pct,
               {scoring.percentile_regional("rate", higher_is_better=False)} AS safety_pct_region
        FROM rated""")


def trend(con, months, min_count, outcome_groups=()):
    """Table `crime_trend` from tables `crime_points`, `crime_window`, `areas` and `census_totals` (§6.5).

    Compares the latest `months` with the `months` before. An area uses its own crimes only if both periods have at least
    `min_count`, otherwise its neighbourhood's, then its wider neighbourhood's; with none, `level` is empty. A force's crimes
    in a period are scaled up if it supplied only some of that period's months, and `gaps` says that happened.
    `outcome_groups` is a list of (label, [outcomes]) in display order; crimes of the earlier period (whose outcomes have
    had time to settle) are counted into them, and any outcome not named, or none, goes to the last group."""
    enough = int(min_count)
    span = int(months)
    con.execute(f"""
        CREATE OR REPLACE TEMP TABLE trend_points AS
        WITH cut AS (SELECT strftime(CAST(last_month || '-01' AS DATE) - INTERVAL ({span} - 1) MONTH, '%Y-%m') AS recent_first FROM crime_window),
        tagged AS (SELECT p.oa_code, p.force, p.kind, p.month >= c.recent_first AS recent FROM crime_points p, cut c),
        supplied AS (SELECT v.force, v.month >= c.recent_first AS recent, count(DISTINCT v.month) AS months
                     FROM crime_coverage v, cut c, crime_window w WHERE v.month BETWEEN w.first_month AND w.last_month GROUP BY 1, 2)
        SELECT t.oa_code, t.recent, t.kind, count(*) AS n, sum({span} * 1.0 / s.months) AS w, bool_or(s.months < {span}) AS gaps
        FROM tagged t JOIN supplied s USING (force, recent) GROUP BY 1, 2, 3""")
    # The crimes of each type, at each geography an area might use.
    con.execute("""
        CREATE OR REPLACE TEMP TABLE trend_types AS
        SELECT level, code, kind, sum(w) FILTER (WHERE recent) AS w_recent, sum(w) FILTER (WHERE NOT recent) AS w_before
        FROM (SELECT 'oa' AS level, p.oa_code AS code, p.kind, p.recent, p.w FROM trend_points p
              UNION ALL SELECT 'lsoa', a.lsoa_code, p.kind, p.recent, p.w FROM trend_points p JOIN areas a USING (oa_code)
              UNION ALL SELECT 'msoa', a.msoa_code, p.kind, p.recent, p.w FROM trend_points p JOIN areas a USING (oa_code))
        GROUP BY 1, 2, 3""")
    con.execute("""
        CREATE OR REPLACE TEMP TABLE trend_oa AS
        SELECT a.oa_code, a.lsoa_code, a.msoa_code, t.residents,
               coalesce(sum(p.n) FILTER (WHERE p.recent), 0) AS n_recent, coalesce(sum(p.n) FILTER (WHERE NOT p.recent), 0) AS n_before,
               coalesce(sum(p.w) FILTER (WHERE p.recent), 0) AS w_recent, coalesce(sum(p.w) FILTER (WHERE NOT p.recent), 0) AS w_before,
               coalesce(bool_or(p.gaps), false) AS gaps
        FROM areas a JOIN census_totals t USING (oa_code) LEFT JOIN trend_points p USING (oa_code) GROUP BY ALL""")
    for level in ("lsoa", "msoa"):
        con.execute(f"""
            CREATE OR REPLACE TEMP TABLE trend_{level} AS
            SELECT {level}_code AS code, sum(n_recent) AS n_recent, sum(n_before) AS n_before, sum(w_recent) AS w_recent,
                   sum(w_before) AS w_before, sum(residents) AS residents, bool_or(gaps) AS gaps FROM trend_oa GROUP BY 1""")
    # Crimes in each month at each geography, and the months in which a force that counts there supplied nothing.
    con.execute("""
        CREATE OR REPLACE TEMP TABLE geo_points AS
        SELECT 'oa' AS level, oa_code AS code, month, force FROM crime_points
        UNION ALL SELECT 'lsoa', a.lsoa_code, p.month, p.force FROM crime_points p JOIN areas a USING (oa_code)
        UNION ALL SELECT 'msoa', a.msoa_code, p.month, p.force FROM crime_points p JOIN areas a USING (oa_code)""")
    con.execute("""
        CREATE OR REPLACE TEMP TABLE geo_months AS
        WITH months AS (
            SELECT strftime(CAST(first_month || '-01' AS DATE) + INTERVAL (i) MONTH, '%Y-%m') AS month
            FROM crime_window, range(0, 240) t(i)
            WHERE strftime(CAST(first_month || '-01' AS DATE) + INTERVAL (i) MONTH, '%Y-%m') <= last_month),
        missing AS (SELECT f.force, m.month FROM (SELECT DISTINCT force FROM crime_coverage) f CROSS JOIN months m
                    WHERE NOT EXISTS (SELECT 1 FROM crime_coverage c WHERE c.force = f.force AND c.month = m.month)),
        counts AS (SELECT level, code, month, count(*) AS n FROM geo_points GROUP BY ALL),
        gaps AS (SELECT DISTINCT g.level, g.code, x.month FROM (SELECT DISTINCT level, code, force FROM geo_points) g
                 JOIN missing x USING (force)),
        places AS (SELECT DISTINCT level, code FROM geo_points)
        SELECT p.level, p.code, m.month, CASE WHEN g.month IS NOT NULL THEN NULL ELSE coalesce(c.n, 0) END AS n
        FROM places p CROSS JOIN months m LEFT JOIN counts c USING (level, code, month) LEFT JOIN gaps g USING (level, code, month)""")
    con.execute("""
        CREATE OR REPLACE TEMP TABLE trend_monthly AS
        SELECT level, code, to_json(struct_pack(first := min(month), counts := list(n ORDER BY month))) AS monthly FROM geo_months GROUP BY 1, 2""")
    # The rate per 1,000 in the council area and in England, from the same latest period. A council area whose force supplies
    # no data has no rate, and its residents aren't counted in England's.
    con.execute("""
        CREATE OR REPLACE TEMP TABLE trend_compare AS
        WITH lads AS (
            SELECT a.lad_code, sum(o.w_recent) AS w, sum(o.residents) AS residents, sum(o.n_recent + o.n_before) AS crimes
            FROM trend_oa o JOIN areas a USING (oa_code) GROUP BY 1)
        SELECT lad_code, CASE WHEN crimes > 0 AND residents > 0 THEN round(1000.0 * w / residents, 1) END AS lad_rate,
               (SELECT round(1000.0 * sum(w) / sum(residents), 1) FROM lads WHERE crimes > 0) AS england_rate
        FROM lads""")
    # How the crimes of the earlier period ended up, in the groups from the settings.
    names = ", ".join(f"('{sql_text(label)}', {i})" for i, (label, _) in enumerate(outcome_groups))
    cases = " ".join(f"WHEN outcome IN ({', '.join(chr(39) + sql_text(o) + chr(39) for o in kinds)}) THEN {i}" for i, (_, kinds) in enumerate(outcome_groups))
    last = max(len(outcome_groups) - 1, 0)
    con.execute(f"""
        CREATE OR REPLACE TEMP TABLE trend_outcomes AS
        WITH cut AS (SELECT strftime(CAST(last_month || '-01' AS DATE) - INTERVAL ({span} - 1) MONTH, '%Y-%m') AS recent_first FROM crime_window),
        before AS (SELECT p.oa_code, CASE {cases} ELSE {last} END AS grp FROM crime_points p, cut c WHERE p.month < c.recent_first),
        grouped AS (
            SELECT 'oa' AS level, oa_code AS code, grp, count(*) AS n FROM before GROUP BY ALL
            UNION ALL SELECT 'lsoa', a.lsoa_code, b.grp, count(*) FROM before b JOIN areas a USING (oa_code) GROUP BY ALL
            UNION ALL SELECT 'msoa', a.msoa_code, b.grp, count(*) FROM before b JOIN areas a USING (oa_code) GROUP BY ALL)
        SELECT level, code, to_json(list(struct_pack(outcome := l.label, count := g.n) ORDER BY l.i)) AS outcomes
        FROM grouped g JOIN (SELECT * FROM (VALUES {names or "('', 0)"}) t(label, i)) l ON l.i = g.grp GROUP BY 1, 2""")
    con.execute(f"""
        CREATE OR REPLACE TABLE crime_trend AS
        WITH chosen AS (
            SELECT o.oa_code,
                   CASE WHEN o.n_recent >= {enough} AND o.n_before >= {enough} THEN 'oa'
                        WHEN l.n_recent >= {enough} AND l.n_before >= {enough} THEN 'lsoa'
                        WHEN m.n_recent >= {enough} AND m.n_before >= {enough} THEN 'msoa' END AS level,
                   o.n_recent AS o_recent, o.n_before AS o_before, o.w_recent AS ow_recent, o.w_before AS ow_before, o.residents AS o_res, o.gaps AS o_gaps,
                   l.n_recent AS l_recent, l.n_before AS l_before, l.w_recent AS lw_recent, l.w_before AS lw_before, l.residents AS l_res, l.gaps AS l_gaps,
                   m.n_recent AS m_recent, m.n_before AS m_before, m.w_recent AS mw_recent, m.w_before AS mw_before, m.residents AS m_res, m.gaps AS m_gaps
            FROM trend_oa o JOIN trend_lsoa l ON l.code = o.lsoa_code JOIN trend_msoa m ON m.code = o.msoa_code
        ), picked AS (
            SELECT oa_code, level,
                   CASE level WHEN 'oa' THEN o_recent WHEN 'lsoa' THEN l_recent WHEN 'msoa' THEN m_recent END AS crimes_recent,
                   CASE level WHEN 'oa' THEN o_before WHEN 'lsoa' THEN l_before WHEN 'msoa' THEN m_before END AS crimes_before,
                   CASE level WHEN 'oa' THEN ow_recent WHEN 'lsoa' THEN lw_recent WHEN 'msoa' THEN mw_recent END AS w_recent,
                   CASE level WHEN 'oa' THEN ow_before WHEN 'lsoa' THEN lw_before WHEN 'msoa' THEN mw_before END AS w_before,
                   CASE level WHEN 'oa' THEN o_res WHEN 'lsoa' THEN l_res WHEN 'msoa' THEN m_res END AS residents,
                   CASE level WHEN 'oa' THEN o_gaps WHEN 'lsoa' THEN l_gaps WHEN 'msoa' THEN m_gaps END AS gaps
            FROM chosen
        )
        SELECT p.oa_code, p.level, CAST(crimes_recent AS INTEGER) AS crimes_recent, CAST(crimes_before AS INTEGER) AS crimes_before,
               CAST(residents AS INTEGER) AS residents,
               CASE WHEN residents > 0 THEN round(1000.0 * w_recent / residents, 1) END AS rate_recent,
               CASE WHEN residents > 0 THEN round(1000.0 * w_before / residents, 1) END AS rate_before,
               gaps,
               (SELECT to_json(list(struct_pack(category := y.kind, recent := CAST(round(coalesce(y.w_recent, 0)) AS INTEGER),
                                                 before := CAST(round(coalesce(y.w_before, 0)) AS INTEGER))
                                    ORDER BY coalesce(y.w_recent, 0) DESC, y.kind))
                FROM trend_types y JOIN trend_oa o2 ON o2.oa_code = p.oa_code
                WHERE p.level IS NOT NULL AND y.level = p.level
                  AND y.code = CASE p.level WHEN 'oa' THEN o2.oa_code WHEN 'lsoa' THEN o2.lsoa_code ELSE o2.msoa_code END) AS types,
               (SELECT m.monthly FROM trend_monthly m JOIN trend_oa o3 ON o3.oa_code = p.oa_code
                WHERE p.level IS NOT NULL AND m.level = p.level
                  AND m.code = CASE p.level WHEN 'oa' THEN o3.oa_code WHEN 'lsoa' THEN o3.lsoa_code ELSE o3.msoa_code END) AS monthly,
               CASE WHEN p.level IS NOT NULL THEN k.lad_rate END AS lad_rate, CASE WHEN p.level IS NOT NULL THEN k.england_rate END AS england_rate,
               (SELECT x.outcomes FROM trend_outcomes x JOIN trend_oa o4 ON o4.oa_code = p.oa_code
                WHERE p.level IS NOT NULL AND x.level = p.level
                  AND x.code = CASE p.level WHEN 'oa' THEN o4.oa_code WHEN 'lsoa' THEN o4.lsoa_code ELSE o4.msoa_code END) AS outcomes
        FROM picked p JOIN areas ar ON ar.oa_code = p.oa_code LEFT JOIN trend_compare k ON k.lad_code = ar.lad_code""")


def build_crime(con, sources, method, settings):
    path = download.target("police", sources["police"])
    load_points(con, f"{path}/*/*-street.csv", method["months"], settings["left_out"])
    rates(con, settings["min_count"])
    trend(con, config.metrics()["home"]["crime_trend"]["months"], config.metrics()["home"]["crime_trend"]["min_count"],
          [(g["label"], g["outcomes"]) for g in settings["outcome_groups"]])


def main():
    import build  # here, not at the top, to keep imports in one direction

    sources = config.load_yaml(config.SOURCES)
    con = build.connect()
    print("crime", flush=True)
    build_crime(con, sources, config.metrics()["metrics"]["safety"]["method"], config.metrics()["crime"])
    print(con.execute("SELECT * FROM crime_window").fetchone())
    print(con.execute("SELECT count(*), count(DISTINCT oa_code) FROM crime_points").fetchone())
    print(con.execute("SELECT level, count(*), round(avg(rate),1), min(rate), max(rate) FROM safety GROUP BY 1").fetchall())
    con.close()


if __name__ == "__main__":
    main()
