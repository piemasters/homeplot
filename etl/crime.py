"""Recorded crime (§2, §6.1): street-level police records placed in Output Areas and turned into a rate per 1,000 residents.

Reads tables `areas` and `census_totals` and the street files of the latest months (data.police.uk), and writes:
  crime_points    one row per located crime of a counted type: month, force, area, and a weight (below)
  crime_coverage  one row per force and month: the number of records in the files (counted types or not)
  safety          oa_code, region_code, crimes (in the window), residents, level ('oa', 'lsoa' or 'msoa'), rate (per 1,000),
                  safety_pct, safety_pct_region (higher is safer)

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
        SELECT "Month" AS month, "Reported by" AS force, "Crime type" AS kind,
               TRY_CAST(Longitude AS DOUBLE) AS x, TRY_CAST(Latitude AS DOUBLE) AS y
        FROM read_csv('{sql_text(files)}', header = true, all_varchar = true, union_by_name = true)""")
    latest = con.execute("SELECT max(month) FROM crime_raw").fetchone()[0]
    first = con.execute("SELECT strftime(CAST(? || '-01' AS DATE) - INTERVAL (? - 1) MONTH, '%Y-%m')", [latest, int(window_months)]).fetchone()[0]
    con.execute("CREATE OR REPLACE TABLE crime_coverage AS SELECT force, month, count(*) AS records FROM crime_raw GROUP BY ALL")
    kinds = ", ".join(f"'{sql_text(k)}'" for k in left_out) or "''"
    con.execute(f"""
        CREATE OR REPLACE TABLE crime_points AS
        SELECT p.month, p.force, a.oa_code, {int(window_months)} * 1.0 / f.months AS weight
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


def build_crime(con, sources, method, settings):
    path = download.target("police", sources["police"])
    load_points(con, f"{path}/*/*-street.csv", method["months"], settings["left_out"])
    rates(con, settings["min_count"])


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
