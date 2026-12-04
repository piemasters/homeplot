import json

import duckdb

import crime
import gate


def database(points, forces_months=None):
    """Areas a, b, c (one neighbourhood L1, one wider neighbourhood M1) and d (own neighbourhood and wider one); 1,000 residents each."""
    con = duckdb.connect()
    con.execute("INSTALL spatial")
    con.execute("LOAD spatial")
    con.execute("CREATE TABLE areas (oa_code VARCHAR, lsoa_code VARCHAR, msoa_code VARCHAR, region_code VARCHAR)")
    con.execute("INSERT INTO areas VALUES ('a','L1','M1','R'), ('b','L1','M1','R'), ('c','L1','M1','R'), ('d','L2','M2','R')")
    con.execute("CREATE TABLE census_totals AS SELECT * FROM (VALUES ('a',1000), ('b',1000), ('c',1000), ('d',1000)) t(oa_code, residents)")
    con.execute("CREATE TABLE crime_points (month VARCHAR, force VARCHAR, oa_code VARCHAR, kind VARCHAR DEFAULT 'Other crime', weight DOUBLE)")
    for code, count, weight in points:
        con.execute(f"INSERT INTO crime_points (month, force, oa_code, weight) SELECT '2026-01', 'F', '{code}', {weight} FROM range({count})")
    return con


def test_an_area_with_enough_crimes_uses_its_own_rate():
    con = database([("a", 30, 1), ("b", 5, 1), ("c", 5, 1), ("d", 25, 1)])
    crime.rates(con, 20)
    row = {r[0]: r[1:] for r in con.execute("SELECT oa_code, level, crimes, rate FROM safety").fetchall()}
    assert row["a"] == ("oa", 30, 30.0)
    assert row["b"] == ("lsoa", 40, 13.3)  # 40 crimes among 3,000 residents


def test_too_few_crimes_anywhere_gives_no_score():
    con = database([("a", 3, 1), ("d", 30, 1)])
    crime.rates(con, 20)
    assert con.execute("SELECT level, safety_pct FROM safety WHERE oa_code = 'a'").fetchone() == (None, None)


def test_fewer_crimes_scores_higher_and_gaps_are_filled_in():
    con = database([("a", 40, 1), ("d", 40, 2)])  # d's force supplied half the months, so its crimes count double
    crime.rates(con, 20)
    scores = dict(con.execute("SELECT oa_code, safety_pct FROM safety WHERE level = 'oa'").fetchall())
    assert scores["a"] > scores["d"]
    assert con.execute("SELECT crimes, rate FROM safety WHERE oa_code = 'd'").fetchone() == (40, 80.0)


def checks(con, months=3, forces=1):
    con.execute("CREATE OR REPLACE TABLE crime_window AS SELECT '2026-01' AS first_month, '2026-03' AS last_month, 3 AS months")
    con.execute("CREATE OR REPLACE TABLE crime_coverage AS SELECT * FROM (VALUES ('F','2026-01',5), ('F','2026-02',5), ('F','2026-03',5)) t(force, month, records)")
    if not con.execute("SELECT count(*) FROM duckdb_columns() WHERE table_name = 'areas' AND column_name = 'lad_code'").fetchone()[0]:
        con.execute("ALTER TABLE areas ADD COLUMN lad_code VARCHAR DEFAULT 'L'")
    return gate.check_crime(con, ["L"], months, forces)


def test_the_crime_gate():
    con = database([("a", 30, 1), ("b", 30, 1), ("c", 30, 1), ("d", 30, 1)])
    crime.rates(con, 20)
    assert checks(con) == []
    assert any("months" in p for p in checks(con, months=24))
    con = database([("a", 30, 1)])
    crime.rates(con, 20)
    assert any("no safety score" in p for p in checks(con))


def trend_database(points, window_last="2026-04"):
    """The same areas as `database`, with crimes given as (area, month, force, count)."""
    con = database([])
    con.execute(f"CREATE OR REPLACE TABLE crime_window AS SELECT '2026-01' AS first_month, '{window_last}' AS last_month, 4 AS months")
    for code, month, force, count, *kind in points:
        con.execute(f"INSERT INTO crime_points (month, force, oa_code, kind, weight) SELECT '{month}', '{force}', '{code}', '{kind[0] if kind else 'Other crime'}', 1 FROM range({count})")
    return con


def trend_row(con, code):
    return con.execute("SELECT level, crimes_recent, crimes_before, rate_recent, rate_before, gaps FROM crime_trend WHERE oa_code = ?", [code]).fetchone()


def test_the_trend_compares_the_latest_months_with_the_ones_before():
    # Two-month periods: Jan-Feb before, Mar-Apr latest.
    con = trend_database([("a", "2026-01", "F", 10), ("a", "2026-02", "F", 10), ("a", "2026-03", "F", 15), ("a", "2026-04", "F", 15),
                          ("d", "2026-02", "F", 1)])
    crime.trend(con, 2, 20)
    assert trend_row(con, "a") == ("oa", 30, 20, 30.0, 20.0, False)


def test_an_area_short_of_crimes_in_either_period_rolls_up():
    con = trend_database([("a", "2026-01", "F", 30), ("a", "2026-03", "F", 5), ("b", "2026-03", "F", 30), ("c", "2026-02", "F", 1)])
    crime.trend(con, 2, 20)
    assert trend_row(con, "a")[:3] == ("lsoa", 35, 31)  # a's latest period has only 5, so its neighbourhood (a, b, c) is used
    assert trend_row(con, "d") == (None, None, None, None, None, None)  # too few crimes at every level


def test_a_force_that_missed_months_is_scaled_up_and_flagged():
    # One month of the latest period is missing for force G: its 15 crimes count as 30.
    con = trend_database([("a", "2026-01", "G", 10), ("a", "2026-02", "G", 10), ("a", "2026-03", "G", 15)])
    crime.trend(con, 2, 10)
    assert trend_row(con, "a") == ("oa", 15, 20, 30.0, 20.0, True)


def test_the_trend_lists_the_crimes_of_each_type_biggest_first():
    con = trend_database([("a", "2026-01", "F", 20, "Burglary"), ("a", "2026-01", "F", 5, "Shoplifting"),
                          ("a", "2026-03", "F", 10, "Burglary"), ("a", "2026-03", "F", 30, "Shoplifting")])
    crime.trend(con, 2, 20)
    types = con.execute("SELECT types FROM crime_trend WHERE oa_code = 'a'").fetchone()[0]
    # The force supplied one month of each two-month period, so its counts are doubled.
    assert json.loads(types) == [{"category": "Shoplifting", "recent": 60, "before": 10}, {"category": "Burglary", "recent": 20, "before": 40}]
    assert con.execute("SELECT types FROM crime_trend WHERE oa_code = 'd'").fetchone()[0] is None  # no trend, so no types


def test_types_follow_the_geography_the_trend_uses():
    con = trend_database([("a", "2026-01", "F", 30, "Burglary"), ("a", "2026-03", "F", 5, "Burglary"), ("b", "2026-03", "F", 30, "Shoplifting")])
    crime.trend(con, 2, 20)
    assert trend_row(con, "a")[0] == "lsoa"
    assert {t["category"]: t["recent"] for t in json.loads(con.execute("SELECT types FROM crime_trend WHERE oa_code = 'a'").fetchone()[0])} == {"Burglary": 10, "Shoplifting": 60}  # doubled, as above
