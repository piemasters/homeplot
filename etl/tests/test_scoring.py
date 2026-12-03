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


# Deprivation.
METHOD_DEP = {"lsoa_column": "LSOA code (2021)", "score_column": "Index of Multiple Deprivation (IMD) Score"}


def deprivation_scores(tmp_path, rows, areas):
    path = tmp_path / "imd.csv"
    path.write_text('"LSOA code (2021)","LSOA name (2021)","Index of Multiple Deprivation (IMD) Score"\n' + "".join(f'"{c}","x",{s}\n' for c, s in rows))
    con = duckdb.connect()
    con.execute("CREATE TABLE areas (oa_code VARCHAR, lsoa_code VARCHAR, region_code VARCHAR)")
    con.executemany("INSERT INTO areas VALUES (?, ?, ?)", areas)
    scoring.deprivation(con, path, METHOD_DEP)
    return {r[0]: r[1:] for r in con.execute("SELECT oa_code, imd_score, deprivation_pct, deprivation_pct_region FROM deprivation").fetchall()}


def test_a_less_deprived_neighbourhood_scores_higher(tmp_path):
    result = deprivation_scores(
        tmp_path, [("L1", 5.0), ("L2", 20.0), ("L3", 45.0)],
        [("a", "L1", "R"), ("b", "L2", "R"), ("c", "L3", "R")])
    assert result["a"][1] == 100 and result["c"][1] == 0
    assert result["a"][1] > result["b"][1] > result["c"][1]


def test_every_area_takes_its_neighbourhoods_score_and_equal_scores_tie(tmp_path):
    result = deprivation_scores(
        tmp_path, [("L1", 10.0), ("L2", 30.0)],
        [("a", "L1", "R"), ("b", "L1", "R"), ("c", "L2", "R")])
    assert result["a"] == result["b"]
    assert result["a"][0] == 10.0


def test_deprivation_is_ranked_within_the_region_too(tmp_path):
    result = deprivation_scores(
        tmp_path, [("N1", 8.0), ("N2", 12.0), ("S1", 30.0), ("S2", 40.0)],
        [("n1", "N1", "north"), ("n2", "N2", "north"), ("s1", "S1", "south"), ("s2", "S2", "south")])
    assert result["n2"][2] == 0      # the more deprived of the north's two
    assert result["s1"][2] == 100    # the less deprived of the south's two, though more deprived than any northern one
    assert result["s1"][1] < result["n2"][1]


def test_an_area_whose_neighbourhood_is_missing_has_no_score(tmp_path):
    result = deprivation_scores(tmp_path, [("L1", 10.0), ("L2", 20.0)], [("a", "L1", "R"), ("b", "L2", "R"), ("c", "NOPE", "R")])
    assert result["c"] == (None, None, None)


def test_an_area_with_no_value_doesnt_change_anyone_elses_percentile():
    with_gap = percentiles([("a", "R", 1), ("b", "R", 2), ("c", "R", 3), ("gap", "R", None)])
    without = percentiles([("a", "R", 1), ("b", "R", 2), ("c", "R", 3)])
    assert with_gap["gap"] == (None, None)
    assert {k: v for k, v in with_gap.items() if k != "gap"} == without


# Transport.
TRANSPORT = {"rail_types": ["RSE"], "bus_types": ["BCT"], "rail_search_m": 5000, "bus_radius_m": 400, "weights": {"rail": 0.5, "bus": 0.5}}


def transport_scores(tmp_path, areas, stops, method=TRANSPORT):
    path = tmp_path / "stops.csv"
    path.write_text("StopType,Easting,Northing,Status\n" + "".join(f"{k},{e},{n},{s}\n" for k, e, n, s in stops))
    con = duckdb.connect()
    con.execute("INSTALL spatial")
    con.execute("LOAD spatial")
    con.execute("CREATE TABLE areas (oa_code VARCHAR, region_code VARCHAR, centre GEOMETRY)")
    for code, region, x, y in areas:
        con.execute(f"INSERT INTO areas VALUES ('{code}', '{region}', ST_Point({x}, {y}))")
    scoring.transport(con, path, method)
    return {r[0]: r[1:] for r in con.execute("SELECT oa_code, rail_m, bus_stops, transport_pct, transport_pct_region FROM transport").fetchall()}


AREAS_T = [("near", "R", 100000, 100000), ("mid", "R", 102000, 100000), ("far", "R", 150000, 100000)]


def test_the_nearer_a_station_and_the_more_bus_stops_the_higher_the_score(tmp_path):
    stops = [("RSE", 100300, 100000, "active")] + [("BCT", 100000 + i * 20, 100100, "active") for i in range(6)] + [("BCT", 102000, 100300, "active")]
    result = transport_scores(tmp_path, AREAS_T, stops)
    assert result["near"][0] == 300
    assert result["near"][2] > result["mid"][2] > result["far"][2]
    assert result["near"][2] == 100 and result["far"][2] == 0


def test_distances_and_counts_are_exact_and_capped(tmp_path):
    stops = [("RSE", 100300, 100000, "active"), ("RSE", 103000, 100000, "active")] + [("BCT", 100100, 100000, "active"), ("BCT", 100500, 100000, "active")]
    result = transport_scores(tmp_path, AREAS_T, stops)
    assert result["near"][:2] == (300, 1)        # the nearest of two stations, and only the bus stop within 400 m
    assert result["mid"][0] == 1000              # the station at 103000 is 1,000 m from 102000
    assert result["far"][:2] == (5000, 0)        # no station within the search, so the cap; no bus stops


def test_only_active_stops_of_the_listed_types_count(tmp_path):
    stops = [("RSE", 100300, 100000, "inactive"), ("BCS", 100100, 100000, "active"), ("RLY", 100200, 100000, "active"), ("BCT", 100100, 100000, "inactive")]
    result = transport_scores(tmp_path, AREAS_T, stops)
    assert result["near"][:2] == (5000, 0)


def test_stops_just_over_the_edge_of_a_square_are_still_found(tmp_path):
    # Squares are as wide as the radius, so a stop in the next square over is within reach of an area near the edge.
    stops = [("BCT", 100399, 100000, "active"), ("BCT", 99601, 100000, "active"), ("BCT", 100000, 100399, "active"), ("BCT", 100000, 99601, "active")]
    assert transport_scores(tmp_path, [("a", "R", 100000, 100000)], stops)["a"][1] == 4
    assert transport_scores(tmp_path, [("a", "R", 100000, 100000)], [("BCT", 100401, 100000, "active")])["a"][1] == 0
