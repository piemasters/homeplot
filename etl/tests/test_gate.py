import duckdb

import gate


def tables(rows):
    con = duckdb.connect()
    con.execute("CREATE TABLE areas (oa_code VARCHAR, lad_code VARCHAR, region_code VARCHAR)")
    con.execute("CREATE TABLE greenspace (oa_code VARCHAR, greenspace_pct INTEGER, greenspace_pct_region INTEGER)")
    for code, national, regional in rows:
        con.execute("INSERT INTO areas VALUES (?, 'L1', 'R1')", [code])
        con.execute("INSERT INTO greenspace VALUES (?, ?, ?)", [code, national, regional])
    return con


GOOD = [("a", 0, 10), ("b", 100, 90)]


def test_good_data_passes():
    assert gate.check_scores(tables(GOOD), 2, ["L1"]) == []


def test_wrong_area_count_and_missing_district_fail():
    problems = gate.check_scores(tables(GOOD), 3, ["L1", "L2"])
    assert any("expected 3" in p for p in problems)
    assert any("L2" in p for p in problems)


def test_empty_constant_and_out_of_range_scores_fail():
    assert gate.check_scores(tables([("a", None, 10), ("b", 1, 20)]), 2, ["L1"])
    assert gate.check_scores(tables([("a", 5, 10), ("b", 5, 20)]), 2, ["L1"])
    assert gate.check_scores(tables([("a", -1, 10), ("b", 101, 20)]), 2, ["L1"])


def test_an_area_without_a_region_fails():
    con = tables(GOOD)
    con.execute("UPDATE areas SET region_code = NULL WHERE oa_code = 'a'")
    assert any("no district or region" in p for p in gate.check_scores(con, 2, ["L1"]))


def test_size_limits():
    assert gate.check_tiles([1000, gate.TILE_MAX_BYTES]) == []
    assert gate.check_tiles([gate.TILE_MAX_BYTES + 1])
    assert gate.check_tiles([])
    assert gate.check_database(gate.DATABASE_MAX_BYTES + 1)
