import duckdb
import pytest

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
    assert gate.check_tiles([1000] * 9 + [gate.TILE_MAX_BYTES]) == []
    assert any("average" in p for p in gate.check_tiles([gate.TILE_AVERAGE_BYTES + 1] * 3))
    assert gate.check_tiles([gate.TILE_MAX_BYTES + 1])
    assert gate.check_tiles([])
    assert gate.check_database(gate.DATABASE_MAX_BYTES + 1)


def spot_tables():
    con = duckdb.connect()
    con.execute("CREATE TABLE postcodes (postcode VARCHAR, oa_code VARCHAR)")
    con.execute("INSERT INTO postcodes VALUES ('AB1 1AA', 'A')")
    con.execute("CREATE TABLE greenspace (oa_code VARCHAR, greenspace_pct INTEGER)")
    con.execute("INSERT INTO greenspace VALUES ('A', 95)")
    con.execute("CREATE TABLE price_medians (oa_code VARCHAR, property_type VARCHAR, median INTEGER)")
    con.execute("INSERT INTO price_medians VALUES ('A', 'F', 300000), ('A', 'D', NULL)")
    con.execute("CREATE TABLE flood (oa_code VARCHAR, flood_zone INTEGER)")
    con.execute("INSERT INTO flood VALUES ('A', 3)")
    con.execute("CREATE TABLE surface_water (oa_code VARCHAR, surface_water_risk INTEGER)")
    con.execute("INSERT INTO surface_water VALUES ('A', 2)")
    return con


SPOT = {"place": "Somewhere", "postcode": "AB1 1AA", "greenspace_pct": [90, 100], "prices": {"F": [200000, 400000]}, "flood_zone": [3, 3], "surface_water_risk": [2, 3]}


def test_a_place_inside_its_bands_passes():
    assert gate.check_spot_checks(spot_tables(), [SPOT]) == []


def test_places_outside_their_bands_or_missing_fail():
    con = spot_tables()
    assert any("green space score is 95" in p for p in gate.check_spot_checks(con, [{**SPOT, "greenspace_pct": [0, 50]}]))
    assert any("type F is 300000" in p for p in gate.check_spot_checks(con, [{**SPOT, "prices": {"F": [1, 2]}}]))
    assert any("no median price for type D" in p for p in gate.check_spot_checks(con, [{**SPOT, "prices": {"D": [1, 2]}}]))
    assert any("surface water risk is 2" in p for p in gate.check_spot_checks(con, [{**SPOT, "surface_water_risk": [0, 1]}]))
    assert any("flood zone is 3" in p for p in gate.check_spot_checks(con, [{**SPOT, "flood_zone": [1, 1]}]))
    assert any("isn't in the directory" in p for p in gate.check_spot_checks(con, [{**SPOT, "postcode": "ZZ9 9ZZ"}]))


def test_the_real_spot_checks_are_well_formed():
    import config

    spots = config.load_yaml(config.ETL / "spot_checks.yaml")
    assert len(spots) >= 5
    for spot in spots:
        assert spot["place"] and spot["postcode"]
        bands = [spot.get("greenspace_pct"), spot.get("flood_zone"), spot.get("surface_water_risk"), *spot.get("prices", {}).values()]
        for band in filter(None, bands):
            assert len(band) == 2 and band[0] <= band[1]


def test_old_data_versions_are_pruned_but_never_the_current_one():
    import config
    import publish

    assert publish.versions_to_prune([1, 3, 7, 9, 10], current=10, keep=2) == [1, 3, 7]
    assert publish.versions_to_prune([9, 10], current=10, keep=2) == []
    assert publish.versions_to_prune([10], current=10, keep=2) == []
    assert publish.versions_to_prune([1, 3, 7, 9, 10], current=10, keep=3) == [1, 3]
    # A current version that isn't the newest is kept, and the newest others after it.
    assert publish.versions_to_prune([4, 5, 6, 7], current=5, keep=2) == [4, 6]
    assert config.coverage()["versions_kept"] >= 2


def test_keeping_fewer_than_two_versions_is_refused():
    import publish

    with pytest.raises(ValueError):
        publish.versions_to_prune([1, 2], current=2, keep=1)
