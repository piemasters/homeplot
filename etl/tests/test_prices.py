import datetime

import duckdb
import pytest

import config
import download
import gate
import prices
import publish


def con_with(areas, sales):
    """`areas`: (oa, lsoa, msoa). `sales`: (oa, type, price, date)."""
    con = duckdb.connect()
    con.execute("CREATE TABLE areas (oa_code VARCHAR, lsoa_code VARCHAR, msoa_code VARCHAR)")
    con.executemany("INSERT INTO areas VALUES (?, ?, ?)", areas)
    con.execute("CREATE TABLE sales (oa_code VARCHAR, property_type VARCHAR, price INTEGER, transfer_date DATE)")
    con.executemany("INSERT INTO sales VALUES (?, ?, ?, ?)", [(o, t, p, datetime.date.fromisoformat(d)) for o, t, p, d in sales])
    return con


def result(con, oa, kind):
    return con.execute("SELECT median, n, level FROM price_medians WHERE oa_code = ? AND property_type = ?", [oa, kind]).fetchone()


# Two neighbourhoods in one wider area: L1 holds A1 and A2, L2 holds A3, and M1 covers all three.
AREAS = [("A1", "L1", "M1"), ("A2", "L1", "M1"), ("A3", "L2", "M1")]


def sold(oa, kind, count, price=100_000, date="2026-06-15"):
    return [(oa, kind, price + 1000 * i, date) for i in range(count)]


def test_an_area_with_enough_sales_uses_its_own():
    con = con_with(AREAS, sold("A1", "T", 5, 100_000) + sold("A2", "T", 5, 900_000))
    prices.medians(con, 24, 5)
    assert result(con, "A1", "T") == (102_000, 5, "oa")


def test_too_few_sales_use_the_neighbourhood_then_the_wider_area():
    con = con_with(AREAS, sold("A1", "T", 3, 100_000) + sold("A2", "T", 3, 200_000) + sold("A3", "T", 3, 300_000))
    prices.medians(con, 24, 5)
    # A1 has 3, its neighbourhood L1 has 6.
    median, n, level = result(con, "A1", "T")
    assert (n, level) == (6, "lsoa")
    assert 100_000 < median < 202_000
    # A3 has 3 and its neighbourhood has only those, so it uses the wider area's 9.
    assert result(con, "A3", "T")[1:] == (9, "msoa")


def test_not_enough_even_in_the_wider_area_is_null_not_zero():
    con = con_with(AREAS, sold("A1", "T", 2))
    prices.medians(con, 24, 5)
    assert result(con, "A1", "T") == (None, None, None)


def test_every_area_has_all_four_house_types_and_types_are_kept_apart():
    con = con_with(AREAS, sold("A1", "F", 6, 200_000) + sold("A1", "D", 6, 800_000))
    prices.medians(con, 24, 5)
    assert con.execute("SELECT count(*) FROM price_medians").fetchone()[0] == 12
    assert result(con, "A1", "F")[0] < 210_000 < result(con, "A1", "D")[0]
    assert result(con, "A1", "S")[0] is None


def test_only_the_last_window_of_months_counts():
    old = sold("A1", "T", 6, 900_000, "2024-01-10")
    new = sold("A1", "T", 6, 100_000, "2026-10-01")
    con = con_with(AREAS, old + new)
    prices.medians(con, 24, 5)
    assert result(con, "A1", "T")[1:] == (6, "oa")
    assert result(con, "A1", "T")[0] < 110_000
    # 24 calendar months ending with the latest sale's month: Nov 2024 to Oct 2026.
    con = con_with(AREAS, sold("A1", "T", 6, 100_000, "2024-11-01") + sold("A1", "T", 6, 500_000, "2024-10-31") + new)
    prices.medians(con, 24, 5)
    assert result(con, "A1", "T")[1] == 12


def test_the_even_median_is_a_whole_pound_figure():
    con = con_with(AREAS, [("A1", "T", price, "2026-06-01") for price in (100_001, 100_002, 100_004, 100_005, 100_006, 100_007)])
    prices.medians(con, 24, 5)
    assert isinstance(result(con, "A1", "T")[0], int)


def test_the_small_numbers_rule_is_at_least_eight_sales():
    assert config.metrics()["prices"]["min_sales"] >= 8


PPD = ['"{{{id}}}","{price}","{date} 00:00","{postcode}","{type}","{new}","F","1","","HIGH STREET","","TOWN","D","C","{cat}","A"']


def ppd_row(id, postcode, date="2026-06-15", price=250000, type="T", new="N", cat="A"):
    return PPD[0].format(id=id, price=price, date=date, postcode=postcode, type=type, new=new, cat=cat)


def test_loading_sales_keeps_standard_house_sales_in_english_areas(tmp_path):
    files = tmp_path / "pp-2026.csv"
    files.write_text("\n".join([
        ppd_row("AAAA-1", "AB1 1AA", new="Y"),
        ppd_row("AAAA-2", "AB1 1AA", cat="B"),             # not a standard sale
        ppd_row("AAAA-3", "AB1 1AA", type="O"),            # not one of the four house types
        ppd_row("AAAA-4", "CF1 1AA"),                      # Wales
        ppd_row("AAAA-5", "ZZ9 9ZZ"),                      # not in the postcode directory
        ppd_row("AAAA-6", "AB1 1AA", date="2020-01-01"),   # before the stored period
        ppd_row("AAAA-7", "AB1 2BB", price=150000),
    ]) + "\n")
    postcodes = tmp_path / "onspd.csv"
    postcodes.write_text("pcds,oa21cd,lat,long\nAB1 1AA,E00000001,51.5,-0.1\nAB1 2BB,E00000001,51.6,-0.2\nCF1 1AA,W00000001,51.4,-3.2\n")
    con = duckdb.connect()
    con.execute("CREATE TABLE areas (oa_code VARCHAR)")
    con.execute("INSERT INTO areas VALUES ('E00000001')")
    prices.load_sales(con, str(files), str(postcodes), stored_months=12)
    rows = con.execute("SELECT transaction_id, new_build, oa_code, lat FROM sales ORDER BY transaction_id").fetchall()
    assert rows == [("AAAA-1", True, "E00000001", 51.5), ("AAAA-7", False, "E00000001", 51.6)]
    in_period, unplaced = con.execute("SELECT in_period, no_postcode FROM sales_checks").fetchone()
    assert (in_period, unplaced) == (4, 1)  # AAAA-1, AAAA-4, AAAA-5 and AAAA-7; only the unknown postcode is unplaced


def test_median_json_has_every_house_type_with_its_basis():
    text = publish.json_text([("D", None, None, None), ("F", 250000, 14, "lsoa"), ("S", None, None, None), ("T", 400000, 9, "oa")])
    assert text == '{"D":null,"S":null,"T":{"median":400000,"n":9,"level":"oa"},"F":{"median":250000,"n":14,"level":"lsoa"}}'


def test_yearly_files_come_from_the_template(tmp_path, monkeypatch):
    source = {"format": "csv_by_year", "version": "v", "url_template": "https://h/pp-{year}.csv", "years": [2025, 2026]}
    monkeypatch.setattr(config, "RAW", tmp_path)
    files = download.year_files("price_paid", source)
    assert [url for url, _ in files] == ["https://h/pp-2025.csv", "https://h/pp-2026.csv"]
    assert [path.name for _, path in files] == ["pp-2025.csv", "pp-2026.csv"]
    assert download.target("price_paid", source) == tmp_path / "price_paid" / "v" / "files"


def test_the_combined_checksum_changes_with_any_file_or_name():
    base = download.combined_checksum({"a": "1", "b": "2"})
    assert base == download.combined_checksum({"b": "2", "a": "1"})
    assert base != download.combined_checksum({"a": "1", "b": "3"})
    assert base != download.combined_checksum({"a": "1", "c": "2"})


def test_a_source_needs_an_address_but_a_template_will_do():
    full = {"name": "n", "publisher": "p", "version": "1", "format": "f", "licence": "l", "licence_url": "u", "attribution": ["a"]}
    assert download.check_manifest({"x": full})
    assert download.check_manifest({"x": {**full, "url_template": "u/{year}", "years": [2026]}}) == []
    assert download.check_manifest({"x": {**full, "url": "u"}}) == []


# The publish gate, price checks.
def gate_con(rows, sales=(1000, 3)):
    con = duckdb.connect()
    con.execute("CREATE TABLE areas (oa_code VARCHAR)")
    con.execute("INSERT INTO areas VALUES ('A')")
    con.execute("CREATE TABLE price_medians (oa_code VARCHAR, property_type VARCHAR, level VARCHAR, median INTEGER, n INTEGER)")
    con.executemany("INSERT INTO price_medians VALUES ('A', ?, ?, ?, ?)", rows)
    con.execute("CREATE TABLE sales_checks (in_period BIGINT, no_postcode BIGINT)")
    con.execute("INSERT INTO sales_checks VALUES (?, ?)", list(sales))
    return con


GOOD = [("D", None, None, None), ("S", "msoa", 500000, 12), ("T", "lsoa", 400000, 8), ("F", "oa", 250000, 20)]
LEVELS = ["oa", "lsoa", "msoa"]


def test_good_prices_pass_the_gate():
    assert gate.check_prices(gate_con(GOOD), 8, LEVELS) == []


@pytest.mark.parametrize("rows,fragment", [
    ([("D", None, None, None), ("S", "msoa", 500000, 7), ("T", None, None, None), ("F", None, None, None)], "fewer than 8"),
    ([("D", "oa", 100, 9), ("S", None, None, None), ("T", None, None, None)], "3 house types"),
    ([("D", "street", 100, 9), ("S", "oa", 1, 9), ("T", "oa", 1, 9), ("F", "oa", 1, 9)], "unknown geography"),
    ([("D", None, 100, 9), ("S", "oa", 1, 9), ("T", "oa", 1, 9), ("F", "oa", 1, 9)], "unknown geography"),
    ([("D", "oa", 0, 9), ("S", "oa", 1, 9), ("T", "oa", 1, 9), ("F", "oa", 1, 9)], "unknown geography"),
    ([("D", None, None, None), ("S", None, None, None), ("T", None, None, None), ("F", None, None, None)], "no area has a median"),
])
def test_bad_prices_fail_the_gate(rows, fragment):
    assert any(fragment in p for p in gate.check_prices(gate_con(rows), 8, LEVELS))


def test_too_many_unplaced_sales_fail_the_gate():
    assert gate.check_prices(gate_con(GOOD, (1000, 20)), 8, LEVELS) == []
    assert gate.check_prices(gate_con(GOOD, (1000, 21)), 8, LEVELS)
    assert gate.check_prices(gate_con(GOOD, (0, 0)), 8, LEVELS)


def test_row_counts_must_stay_within_ten_percent_of_the_last_version():
    assert gate.check_counts({"sales": 1000}, {"sales": 1100}) == []
    assert gate.check_counts({"sales": 1000}, {"sales": 900}) == []
    assert gate.check_counts({"sales": 1000}, {"sales": 1101})
    assert gate.check_counts({"sales": 1000}, {"sales": 899})
    assert gate.check_counts({}, {"sales": 5}) == []
    assert gate.check_counts({"sales": 0}, {"sales": 5}) == []


def test_archive_members_are_chosen_by_pattern_and_only_the_latest_months_kept():
    names = [f"{m}/{m}-{force}-street.csv" for m in ("2026-07", "2026-08", "2026-09") for force in ("surrey", "avon-and-somerset")]
    names += ["2026-09/2026-09-surrey-outcomes.csv", "README.txt"]
    source = {"members_regex": r"^(\d{4}-\d{2})/\1-[a-z-]+-street\.csv$", "keep_latest_months": 2}
    chosen = download.members_to_extract(names, source)
    assert len(chosen) == 4 and all("-street.csv" in n for n in chosen)
    assert {n[:7] for n in chosen} == {"2026-08", "2026-09"}
    assert len(download.members_to_extract(names, {**source, "keep_latest_months": None})) == 6


def test_a_single_member_still_works_with_or_without_a_leading_star():
    names = ["Data/ONSPD_AUG_2026_UK.csv", "Data/other.csv"]
    assert download.members_to_extract(names, {"member": "*_UK.csv"}) == ["Data/ONSPD_AUG_2026_UK.csv"]
    assert download.members_to_extract(names, {"member": "Data/other.csv"}) == ["Data/other.csv"]


def test_a_single_file_is_kept_under_its_filename(tmp_path, monkeypatch):
    monkeypatch.setattr(config, "RAW", tmp_path)
    source = {"format": "file", "version": "1", "filename": "Stops.csv"}
    assert download.target("naptan", source) == tmp_path / "naptan" / "1" / "Stops.csv"
