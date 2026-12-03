import duckdb

import gate
import tags

METRICS = {"a": {"default_weight": 1}, "b": {"default_weight": 3}, "c": {"default_weight": 0}}
GRADES = {"A": 80, "B": 65, "C": 50, "D": 35, "E": 0}


def test_overall_is_a_weighted_mean_that_skips_missing_scores():
    con = duckdb.connect()
    con.execute("CREATE TABLE a AS SELECT * FROM (VALUES ('x', 80), ('y', 80), ('z', NULL)) t(oa_code, a_pct)")
    con.execute("CREATE TABLE b AS SELECT * FROM (VALUES ('x', 40), ('y', NULL), ('z', 60)) t(oa_code, b_pct)")
    con.execute("CREATE TABLE c AS SELECT * FROM (VALUES ('x', 0), ('y', 0), ('z', 0)) t(oa_code, c_pct)")
    sql = tags.overall_sql(METRICS, ["a", "b", "c"])
    rows = dict(con.execute(f"SELECT a.oa_code, {sql} FROM a JOIN b USING (oa_code) JOIN c USING (oa_code)").fetchall())
    assert rows == {"x": 50.0, "y": 80.0, "z": 60.0}  # c has no weight; y and z lack one score


def test_grades_follow_the_lowest_score_of_each():
    con = duckdb.connect()
    sql = tags.grade_sql("s", GRADES)
    got = [con.execute(f"SELECT {sql} FROM (SELECT {s} AS s)").fetchone()[0] for s in ("100", "80", "79.9", "65", "50", "35", "0", "NULL")]
    assert got == ["A", "A", "B", "B", "C", "D", "E", None]


def test_tag_rules():
    con = duckdb.connect()
    con.execute("CREATE TABLE areas AS SELECT * FROM (VALUES ('x'), ('y'), ('z')) t(oa_code)")
    con.execute("CREATE TABLE flood AS SELECT * FROM (VALUES ('x', 3), ('y', 1), ('z', 1)) t(oa_code, flood_zone)")
    con.execute("CREATE TABLE surface_water AS SELECT * FROM (VALUES ('x', 0), ('y', 0), ('z', 0)) t(oa_code, surface_water_risk)")
    con.execute("CREATE TABLE a AS SELECT * FROM (VALUES ('x', 90), ('y', 60), ('z', NULL)) t(oa_code, a_pct)")
    con.execute("CREATE TABLE census_totals AS SELECT * FROM (VALUES ('x', 1), ('y', 1), ('z', 1)) t(oa_code, residents)")
    con.execute("CREATE TABLE census_tenure AS SELECT * FROM (VALUES ('x', 30.0, 40.0), ('y', 10.0, 10.0), ('z', 50.0, 20.0)) t(oa_code, owned_outright, mortgage)")
    settings = {
        "metrics": {"a": {"default_weight": 1}}, "overall": {"grades": GRADES},
        "tag_measures": {"owner": {"group": "tenure", "parts": ["owned_outright", "mortgage"]}},
        "tags": {"top": {"all": [{"metric": "a", "at_least": 70}]}, "flood": {"all": [{"measure": "flood_zone", "at_least": 3}]},
                 "owners": {"all": [{"census": "owner", "at_least": 0.65}]}, "most": {"all": [{"census": "owner", "top_share": 0.34}]}},
    }
    original = tags.config.built_metrics
    tags.config.built_metrics = lambda: ["a"]
    try:
        tags.build_tags(con, settings)
    finally:
        tags.config.built_metrics = original
    rows = {r[0]: sorted(r[1]) for r in con.execute("SELECT oa_code, tags FROM area_tags").fetchall()}
    assert rows == {"x": ["flood", "most", "owners", "top"], "y": [], "z": ["most", "owners"]}


def test_the_tag_gate():
    con = duckdb.connect()
    con.execute("CREATE TABLE areas AS SELECT * FROM (VALUES ('x', 'L'), ('y', 'L')) t(oa_code, lad_code)")
    con.execute("CREATE TABLE area_tags AS SELECT * FROM (VALUES ('x', 90.0, 'A', ['t']), ('y', 40.0, 'D', []::VARCHAR[])) t(oa_code, overall_score, grade, tags)")
    assert gate.check_tags(con, ["L"], {"t": {}}, {"A": 80, "D": 35}) == []
    assert any("no area has grade B" in p for p in gate.check_tags(con, ["L"], {"t": {}}, {"A": 80, "B": 65}))
    assert any("no covered area has the tag u" in p for p in gate.check_tags(con, ["L"], {"u": {}}, {"A": 80}))


def test_the_tile_figures_gate():
    con = duckdb.connect()
    properties = {"lat": "lat", "lng": "lng", "name": "nm", "nearest_station_m": "st", "in_conservation_area": "cv",
                  "street": "sn", "flood_zone": "fz", "surface_water_risk": "sw", "a": "a", "a_region": "a_region", "flood_zone_best": "fzb",
                  "surface_water_risk_best": "swb", "nearest_station_best_m": "stb", "in_conservation_area_best": "cvb"}
    for level in ("oa", "lsoa", "msoa"):
        con.execute(f"""CREATE TABLE tile_{level} AS SELECT 51.4 AS lat, -0.1 AS lng, 'Place' AS nm, 'Road' AS sn, 500 AS st, 0 AS cv, 1 AS fz,
                        0 AS sw, 50 AS a, 40 AS a_region, 1 AS fzb, 0 AS swb, 300 AS stb, 0 AS cvb FROM range(10)""")
    assert gate.check_tile_figures(con, properties, ["a"], {}) == []
    con.execute("UPDATE tile_oa SET a = NULL WHERE rowid < 2")
    assert any("have no value" in p for p in gate.check_tile_figures(con, properties, ["a"], {}))
    assert gate.check_tile_figures(con, properties, ["a"], {"a": 0.5}) == []
    con.execute("UPDATE tile_oa SET nm = NULL WHERE rowid = 5")
    assert any("no name" in p for p in gate.check_tile_figures(con, properties, ["a"], {"a": 0.5}))
    con.execute("ALTER TABLE tile_lsoa DROP COLUMN nm")
    assert any("no nm property" in p for p in gate.check_tile_figures(con, properties, ["a"], {"a": 0.5}))
