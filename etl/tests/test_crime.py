import json

import duckdb

import crime
import gate


def database(points, forces_months=None):
    """Areas a, b, c (one neighbourhood L1, one wider neighbourhood M1) and d (own neighbourhood and wider one); 1,000 residents each."""
    con = duckdb.connect()
    con.execute("INSTALL spatial")
    con.execute("LOAD spatial")
    con.execute("CREATE TABLE areas (oa_code VARCHAR, lsoa_code VARCHAR, msoa_code VARCHAR, region_code VARCHAR, lad_code VARCHAR)")
    con.execute("INSERT INTO areas VALUES ('a','L1','M1','R','L'), ('b','L1','M1','R','L'), ('c','L1','M1','R','L'), ('d','L2','M2','R','L')")
    con.execute("CREATE TABLE census_totals AS SELECT * FROM (VALUES ('a',1000), ('b',1000), ('c',1000), ('d',1000)) t(oa_code, residents)")
    con.execute("CREATE TABLE crime_points (month VARCHAR, force VARCHAR, oa_code VARCHAR, kind VARCHAR DEFAULT 'Other crime', outcome VARCHAR, weight DOUBLE)")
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


GROUPS = [("Suspect identified", ["Local resolution", "Offender given a caution"]), ("No suspect identified", ["Investigation complete; no suspect identified"]),
          ("Not recorded", [])]  # the last group takes anything not named


def trend_database(points, window_last="2026-04", missing=()):
    """The same areas as `database`, with crimes given as (area, month, force, count[, kind[, outcome]]).
    `missing` lists (force, month) pairs the force did not supply; every other force supplies every month."""
    con = database([])
    con.execute(f"CREATE OR REPLACE TABLE crime_window AS SELECT '2026-01' AS first_month, '{window_last}' AS last_month, 4 AS months")
    forces = {force for _, _, force, *_ in points}
    rows = [(force, month, 5) for force in forces for month in ("2026-01", "2026-02", "2026-03", "2026-04") if (force, month) not in set(missing)]
    con.execute("CREATE OR REPLACE TABLE crime_coverage (force VARCHAR, month VARCHAR, records INTEGER)")
    for row in rows:
        con.execute("INSERT INTO crime_coverage VALUES (?, ?, ?)", list(row))
    for code, month, force, count, *rest in points:
        kind = rest[0] if rest else "Other crime"
        outcome = rest[1] if len(rest) > 1 else None
        con.execute("INSERT INTO crime_points (month, force, oa_code, kind, outcome, weight) SELECT ?, ?, ?, ?, ?, 1 FROM range(?)", [month, force, code, kind, outcome, count])
    return con


def trend_row(con, code):
    return con.execute("SELECT level, crimes_recent, crimes_before, rate_recent, rate_before, gaps FROM crime_trend WHERE oa_code = ?", [code]).fetchone()


def test_the_trend_compares_the_latest_months_with_the_ones_before():
    # Two-month periods: Jan-Feb before, Mar-Apr latest.
    con = trend_database([("a", "2026-01", "F", 10), ("a", "2026-02", "F", 10), ("a", "2026-03", "F", 15), ("a", "2026-04", "F", 15),
                          ("d", "2026-02", "F", 1)])
    crime.trend(con, 2, 20, GROUPS)
    assert trend_row(con, "a") == ("oa", 30, 20, 30.0, 20.0, False)


def test_an_area_short_of_crimes_in_either_period_rolls_up():
    con = trend_database([("a", "2026-01", "F", 30), ("a", "2026-03", "F", 5), ("b", "2026-03", "F", 30), ("c", "2026-02", "F", 1)])
    crime.trend(con, 2, 20, GROUPS)
    assert trend_row(con, "a")[:3] == ("lsoa", 35, 31)  # a's latest period has only 5, so its neighbourhood (a, b, c) is used
    assert trend_row(con, "d") == (None, None, None, None, None, None)  # too few crimes at every level


def test_a_force_that_missed_months_is_scaled_up_and_flagged():
    # One month of the latest period is missing for force G: its 15 crimes count as 30.
    con = trend_database([("a", "2026-01", "G", 10), ("a", "2026-02", "G", 10), ("a", "2026-03", "G", 15)], missing=[("G", "2026-04")])
    crime.trend(con, 2, 10, GROUPS)
    assert trend_row(con, "a") == ("oa", 15, 20, 30.0, 20.0, True)


def test_the_trend_lists_the_crimes_of_each_type_biggest_first():
    con = trend_database([("a", "2026-01", "F", 20, "Burglary"), ("a", "2026-01", "F", 5, "Shoplifting"),
                          ("a", "2026-03", "F", 10, "Burglary"), ("a", "2026-03", "F", 30, "Shoplifting")])
    crime.trend(con, 2, 20, GROUPS)
    types = con.execute("SELECT types FROM crime_trend WHERE oa_code = 'a'").fetchone()[0]
    assert json.loads(types) == [{"category": "Shoplifting", "recent": 30, "before": 5}, {"category": "Burglary", "recent": 10, "before": 20}]
    assert con.execute("SELECT types FROM crime_trend WHERE oa_code = 'd'").fetchone()[0] is None  # no trend, so no types


def test_types_follow_the_geography_the_trend_uses():
    con = trend_database([("a", "2026-01", "F", 30, "Burglary"), ("a", "2026-03", "F", 5, "Burglary"), ("b", "2026-03", "F", 30, "Shoplifting")])
    crime.trend(con, 2, 20, GROUPS)
    assert trend_row(con, "a")[0] == "lsoa"
    assert {t["category"]: t["recent"] for t in json.loads(con.execute("SELECT types FROM crime_trend WHERE oa_code = 'a'").fetchone()[0])} == {"Burglary": 5, "Shoplifting": 30}


def test_the_months_are_listed_with_a_gap_where_a_force_supplied_nothing():
    con = trend_database([("a", "2026-01", "G", 10), ("a", "2026-02", "G", 10), ("a", "2026-03", "G", 15)], missing=[("G", "2026-04")])
    crime.trend(con, 2, 10, GROUPS)
    monthly = json.loads(con.execute("SELECT monthly FROM crime_trend WHERE oa_code = 'a'").fetchone()[0])
    assert monthly == {"first": "2026-01", "counts": [10, 10, 15, None]}


def test_a_quiet_month_is_a_zero_not_a_gap():
    con = trend_database([("a", "2026-01", "F", 30), ("a", "2026-03", "F", 30), ("a", "2026-04", "F", 30), ("a", "2026-02", "F", 0)])
    crime.trend(con, 2, 20, GROUPS)
    assert json.loads(con.execute("SELECT monthly FROM crime_trend WHERE oa_code = 'a'").fetchone()[0])["counts"] == [30, 0, 30, 30]


def test_the_rate_is_compared_with_the_council_area_and_england():
    # a, b, c are in council area L; d is in X. Each has 1,000 residents; the latest two months are Mar-Apr.
    con = trend_database([("a", "2026-03", "F", 40), ("b", "2026-03", "F", 20), ("c", "2026-04", "F", 0), ("d", "2026-04", "F", 100),
                          ("a", "2026-01", "F", 30)])
    con.execute("UPDATE areas SET lad_code = 'X' WHERE oa_code = 'd'")
    crime.trend(con, 2, 20, GROUPS)
    row = con.execute("SELECT rate_recent, lad_rate, england_rate FROM crime_trend WHERE oa_code = 'a'").fetchone()
    assert row[1] == 20.0   # council area L: 60 crimes among 3,000 residents
    assert row[2] == 40.0   # England: 160 among 4,000 residents


def test_a_council_area_with_no_crime_data_has_no_rate_and_is_left_out_of_england():
    con = trend_database([("a", "2026-03", "F", 40), ("a", "2026-01", "F", 30), ("d", "2026-03", "F", 0)])
    con.execute("UPDATE areas SET lad_code = 'X' WHERE oa_code = 'd'")
    crime.trend(con, 2, 20, GROUPS)
    assert con.execute("SELECT lad_rate FROM crime_trend WHERE oa_code = 'd'").fetchone()[0] is None
    assert con.execute("SELECT england_rate FROM crime_trend WHERE oa_code = 'a'").fetchone()[0] == 13.3  # 40 among 3,000 residents (not d's 1,000)


def test_outcomes_are_counted_for_the_earlier_period_in_groups():
    con = trend_database([("a", "2026-01", "F", 10, "Other crime", "Local resolution"), ("a", "2026-02", "F", 15, "Other crime", "Investigation complete; no suspect identified"),
                          ("a", "2026-02", "F", 5, "Other crime", None), ("a", "2026-03", "F", 40, "Other crime", "Local resolution")])
    crime.trend(con, 2, 20, GROUPS)
    outcomes = json.loads(con.execute("SELECT outcomes FROM crime_trend WHERE oa_code = 'a'").fetchone()[0])
    assert outcomes == [{"outcome": "Suspect identified", "count": 10}, {"outcome": "No suspect identified", "count": 15}, {"outcome": "Not recorded", "count": 5}]
