import duckdb
import pytest

import scoring

METHOD = {"radius_m": 500, "park_search_m": 3000, "area_functions": ["Public Park Or Garden", "Playing Field"],
          "park_functions": ["Public Park Or Garden"], "weights": {"area": 0.5, "nearest_park": 0.5}}


def square(x, y, side):
    return f"ST_GeomFromText('POLYGON(({x} {y}, {x + side} {y}, {x + side} {y + side}, {x} {y + side}, {x} {y}))')"


def run(areas, sites, method=METHOD):
    con = duckdb.connect()
    con.execute("INSTALL spatial")
    con.execute("LOAD spatial")
    con.execute("CREATE TABLE areas (oa_code VARCHAR, region_code VARCHAR, centre GEOMETRY)")
    for code, region, x, y in areas:
        con.execute(f"INSERT INTO areas VALUES ('{code}', '{region}', ST_Point({x}, {y}))")
    con.execute("CREATE TABLE sites (function VARCHAR, geom GEOMETRY)")
    for function, geom in sites:
        con.execute(f"INSERT INTO sites VALUES ('{function}', {geom})")
    scoring.greenspace(con, method)
    rows = con.execute("SELECT oa_code, area_m2, park_m, greenspace_pct, greenspace_pct_region FROM greenspace").fetchall()
    return {row[0]: row[1:] for row in rows}


# Two regions, far apart. In each, one area has a park beside it, one is further off, one has none.
AREAS = [("a_near", "north", 0, 0), ("a_mid", "north", 1000, 0), ("a_none", "north", 20000, 0),
         ("b_near", "south", 0, 100000), ("b_none", "south", 20000, 100000)]
SITES = [("Public Park Or Garden", square(100, 0, 200)), ("Public Park Or Garden", square(100, 100000, 100))]


def test_closer_and_more_green_space_scores_higher():
    result = run(AREAS, SITES)
    assert result["a_near"][2] > result["a_mid"][2] > result["a_none"][2]
    assert result["a_near"][2] == 100
    assert result["a_none"][2] == 0


def test_no_green_space_counts_as_zero_and_the_search_limit():
    area, park, *_ = run(AREAS, SITES)["a_none"]
    assert area == 0
    assert park == METHOD["park_search_m"]


def test_overlapping_sites_are_counted_once():
    sites = [("Public Park Or Garden", square(100, 0, 100)), ("Playing Field", square(100, 0, 100))]
    assert run(AREAS, sites)["a_near"][0] == pytest.approx(10000)


def test_only_listed_site_types_count():
    result = run(AREAS, SITES + [("Golf Course", square(19900, 0, 200))])
    assert result["a_none"][0] == 0


def test_regional_scores_rank_within_the_region():
    result = run(AREAS, SITES)
    # The smaller southern park is the best in its own region, but not the best nationally.
    assert result["b_near"][3] == 100
    assert result["b_near"][2] < result["a_near"][2]
    assert result["b_none"][3] == 0


# Percentile maths, shared by every score.
def percentiles(rows, higher_is_better=True):
    con = duckdb.connect()
    con.execute("CREATE TABLE t (oa_code VARCHAR, region_code VARCHAR, v DOUBLE)")
    con.executemany("INSERT INTO t VALUES (?, ?, ?)", rows)
    national = scoring.percentile_national("v", higher_is_better)
    regional = scoring.percentile_regional("v", higher_is_better)
    return {row[0]: row[1:] for row in con.execute(f"SELECT oa_code, {national}, {regional} FROM t").fetchall()}


def test_the_best_area_scores_100_and_the_worst_0():
    result = percentiles([("a", "R", 1), ("b", "R", 2), ("c", "R", 3), ("d", "R", 4), ("e", "R", 5)])
    assert result["e"][0] == 100 and result["a"][0] == 0
    assert [result[k][0] for k in "abcde"] == [0, 25, 50, 75, 100]


def test_lower_is_better_reverses_the_order():
    result = percentiles([("a", "R", 1), ("b", "R", 2), ("c", "R", 3)], higher_is_better=False)
    assert (result["a"][0], result["b"][0], result["c"][0]) == (100, 50, 0)


def test_equal_values_get_equal_percentiles():
    result = percentiles([("a", "R", 1), ("b", "R", 5), ("c", "R", 5), ("d", "R", 9)])
    assert result["b"] == result["c"]
    assert result["a"][0] < result["b"][0] < result["d"][0]


def test_regional_percentiles_rank_within_the_region_only():
    result = percentiles([("n1", "north", 10), ("n2", "north", 20), ("s1", "south", 100), ("s2", "south", 200)])
    assert result["n2"] == (33, 100)     # best in its region, second of four in England
    assert result["s1"][1] == 0          # worst in its region, though better than the north nationally
    assert result["s1"][0] > result["n2"][0]


def test_percentiles_are_whole_numbers_from_0_to_100():
    result = percentiles([(f"a{i}", "R", i * i) for i in range(37)])
    for national, regional in result.values():
        assert isinstance(national, int) and 0 <= national <= 100 and 0 <= regional <= 100
