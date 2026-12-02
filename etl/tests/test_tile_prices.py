import duckdb
import pytest

import build_tiles
import gate
import prices


def test_there_are_fifteen_choices_of_house_types_in_a_fixed_order():
    keys = prices.subsets()
    assert len(keys) == 15 and len(set(keys)) == 15
    assert {"d", "s", "t", "f", "ds", "dstf", "stf"} <= set(keys)
    assert all(key == "".join(c for c in "dstf" if c in key) for key in keys)  # always in the order d, s, t, f


def test_property_names_follow_the_settings():
    assert build_tiles.price_names("t") == ("pt", "pt_n", "pt_l")
    assert build_tiles.price_names("dstf") == ("pdstf", "pdstf_n", "pdstf_l")


def sales_table():
    """Areas A1 and A2 in neighbourhood L1; each type has a different price."""
    con = duckdb.connect()
    con.execute("CREATE TABLE areas (oa_code VARCHAR, lsoa_code VARCHAR, msoa_code VARCHAR)")
    con.execute("INSERT INTO areas VALUES ('A1', 'L1', 'M1'), ('A2', 'L1', 'M1')")
    con.execute("CREATE TABLE sales (oa_code VARCHAR, property_type VARCHAR, price INTEGER, transfer_date DATE)")
    rows = [("A1", "D", 800_000 + i * 1000) for i in range(6)] + [("A1", "F", 200_000 + i * 1000) for i in range(6)]
    rows += [("A2", "T", 500_000 + i * 1000) for i in range(3)]
    con.executemany("INSERT INTO sales VALUES (?, ?, ?, DATE '2026-06-01')", rows)
    return con


def stat(con, level, code, subset):
    return con.execute("SELECT n, m FROM price_stats WHERE level = ? AND code = ? AND subset = ?", [level, code, subset]).fetchone()


def test_a_choice_of_types_has_the_median_of_all_their_sales_together_not_an_average_of_medians():
    con = sales_table()
    prices.medians(con, 24, 8)
    n, median = stat(con, "oa", "A1", "df")
    assert n == 12
    # Six flats near 200k and six detached near 800k: the middle of the twelve is the average of the 6th and 7th, which
    # is 502,500 (a second test makes the two ways of working it out differ).
    assert median == pytest.approx((205_000 + 800_000) / 2, abs=1)
    assert stat(con, "oa", "A1", "d") == (6, pytest.approx(802_500))
    assert stat(con, "oa", "A1", "ds") == (6, pytest.approx(802_500))   # no semi-detached sales, so the same as detached


def test_every_size_of_area_has_statistics_and_a_choice_with_no_sales_has_none():
    con = sales_table()
    prices.medians(con, 24, 8)
    assert stat(con, "lsoa", "L1", "dstf")[0] == 15
    assert stat(con, "msoa", "M1", "dstf")[0] == 15
    assert stat(con, "oa", "A2", "d") is None
    assert stat(con, "oa", "A2", "dt")[0] == 3


def test_shading_bands_are_a_fifth_of_the_areas_each_rounded_and_always_rising():
    assert build_tiles.rising_edges([100, 200, 300, 400], 10) == [0, 100, 200, 300, 400]
    assert build_tiles.rising_edges([104, 196, 306, 399], 10) == [0, 100, 200, 310, 400]
    # Edges that would round to the same value are pushed apart, so every band exists.
    assert build_tiles.rising_edges([100, 101, 102, 103], 10) == [0, 100, 110, 120, 130]
    assert build_tiles.rising_edges([4, 8, 12, 16], 10) == [0, 10, 20, 30, 40]
    # No medians at all still gives usable bands.
    assert build_tiles.rising_edges([], 10) == [0, 10, 20, 30, 40]


def tile_table(rows):
    con = duckdb.connect()
    con.execute("CREATE TABLE tile_oa (pt INTEGER, pt_n INTEGER, pt_l VARCHAR)")
    con.executemany("INSERT INTO tile_oa VALUES (?, ?, ?)", rows)
    for level in ("lsoa", "msoa"):
        con.execute(f"CREATE TABLE tile_{level} AS SELECT * FROM tile_oa")
    return con


NAMES = lambda key: (f"p{key}", f"p{key}_n", f"p{key}_l")


def test_tile_prices_must_rest_on_enough_sales_and_be_whole():
    assert gate.check_tile_prices(tile_table([(450, 8, "o"), (None, None, None)]), NAMES, ["t"], 8) == []
    assert any("fewer than 8" in p for p in gate.check_tile_prices(tile_table([(450, 7, "o")]), NAMES, ["t"], 8))
    assert any("only in part" in p for p in gate.check_tile_prices(tile_table([(450, 9, None)]), NAMES, ["t"], 8))
    assert any("only in part" in p for p in gate.check_tile_prices(tile_table([(None, 9, "o")]), NAMES, ["t"], 8))


def test_price_bands_need_every_choice_and_five_rising_edges():
    good = {"d": [0, 100, 200, 300, 400], "t": [0, 10, 20, 30, 40]}
    assert gate.check_price_bands(good, ["d", "t"]) == []
    assert any("no price bands for s" in p for p in gate.check_price_bands(good, ["d", "s", "t"]))
    assert gate.check_price_bands({"d": [0, 100, 100, 300, 400]}, ["d"])
    assert gate.check_price_bands({"d": [10, 100, 200, 300, 400]}, ["d"])
    assert gate.check_price_bands({"d": [0, 100, 200, 300]}, ["d"])


def test_a_choice_follows_where_the_sales_are_not_the_average_of_the_types():
    con = duckdb.connect()
    con.execute("CREATE TABLE areas (oa_code VARCHAR, lsoa_code VARCHAR, msoa_code VARCHAR)")
    con.execute("INSERT INTO areas VALUES ('A1', 'L1', 'M1')")
    con.execute("CREATE TABLE sales (oa_code VARCHAR, property_type VARCHAR, price INTEGER, transfer_date DATE)")
    rows = [("A1", "D", 800_000 + i * 1000) for i in range(9)] + [("A1", "F", 200_000 + i * 1000) for i in range(3)]
    con.executemany("INSERT INTO sales VALUES (?, ?, ?, DATE '2026-06-01')", rows)
    prices.medians(con, 24, 8)
    n, median = stat(con, "oa", "A1", "df")
    assert n == 12
    # Nine of the twelve sales are detached, so the middle is a detached price. Averaging the two types' medians
    # (804,000 and 201,000) would give 502,500, which no home sold near.
    assert median == pytest.approx(802_500)


def one_area(**sales):
    """A statistics table for one neighbourhood-sized row, with the number of sales for some choices of types."""
    con = duckdb.connect()
    columns = []
    for key in prices.subsets():
        columns += [f"CAST({sales.get(key, 'NULL')} AS BIGINT) AS n_{key}", f"CAST({1000 * (len(key) + 1) * 100} AS DOUBLE) AS m_{key}"]
    con.execute(f"CREATE TABLE ps_oa AS SELECT 'A' AS code, {', '.join(columns)}")
    return con


def tile_row(con, min_sales=8):
    sql = build_tiles.price_sql([("po", "o")], min_sales)
    cursor = con.execute(f"SELECT {sql} FROM ps_oa po")
    return {column[0]: row for column, row in zip(cursor.description, cursor.fetchone(), strict=True)}


def test_an_area_without_enough_sales_has_no_median_no_count_and_no_geography():
    row = tile_row(one_area(t=5))
    assert (row["pt"], row["pt_n"], row["pt_l"]) == (None, None, None)
    # A choice with no sales at all behaves the same way.
    assert (row["pd"], row["pd_n"], row["pd_l"]) == (None, None, None)


def test_an_area_with_enough_sales_has_all_three_and_the_count_is_capped_at_99():
    row = tile_row(one_area(t=8, f=250))
    assert (row["pt_n"], row["pt_l"]) == (8, "o")
    assert row["pf_n"] == 99
    assert row["pt"] == round(1000 * 2 * 100 / 1000)
