import duckdb
import pytest

import census
import config
import download
import gate

HEADER = '"date","geography","geography code","Cars: Total: All households","Cars: None","Cars: 1, or more (see note)","Cars: 2","Cars: 3 or more"'
ROWS = [
    '"2021","E00000001","E00000001",100,40,30,20,10',
    '"2021","E00000002","E00000002",50,0,25,15,10',
    '"2021","W00000001","W00000001",80,10,10,10,50',
    '"2021","E00000003","E00000003",0,0,0,0,0',
]
GROUP = {"source": "census_x", "total": "Cars: Total: All households",
         "parts": {"none": ["Cars: None"], "one_or_two": ["Cars: 1, or more (see note)", "Cars: 2"], "many": ["Cars: 3 or more"]}}


def run(tmp_path, group, rows=ROWS, header=HEADER):
    path = tmp_path / "census2021-x-oa.csv"
    path.write_text(header + "\n" + "\n".join(rows) + "\n")
    con = duckdb.connect()
    census.read_table(con, "raw", str(path), census.group_sql("x", census.read_header(path), group))
    return con, path


def test_headings_ignore_the_measure_suffix_and_extra_spaces():
    assert census.clean("Cars: Total; measures: Value") == "Cars: Total"
    assert census.clean("Cars:\n  None") == "Cars: None"


def test_each_part_is_a_sum_of_its_columns_and_commas_in_headings_are_fine(tmp_path):
    con, _ = run(tmp_path, GROUP)
    assert con.execute("SELECT base, none, one_or_two, many FROM raw WHERE oa_code = 'E00000001'").fetchone() == (100, 40, 50, 10)


def test_a_part_can_be_the_rest(tmp_path):
    group = {**GROUP, "parts": {"none": ["Cars: None"], "others": "rest"}}
    con, _ = run(tmp_path, group)
    assert con.execute("SELECT none, others FROM raw WHERE oa_code = 'E00000001'").fetchone() == (40, 60)


def test_a_heading_that_is_not_in_the_file_stops_the_run(tmp_path):
    group = {**GROUP, "parts": {"none": ["Cars: Nothing at all"]}}
    with pytest.raises(SystemExit, match="Nothing at all"):
        run(tmp_path, group)


def test_percentages_and_english_areas_only(tmp_path, monkeypatch):
    path = tmp_path / "files" / "census2021-x-oa.csv"
    path.parent.mkdir()
    path.write_text(HEADER + "\n" + "\n".join(ROWS) + "\n")
    monkeypatch.setattr(download, "target", lambda key, source: path)
    settings = {"residents": {"source": "census_x", "total": "Cars: Total: All households"}, "groups": {"cars": GROUP}}
    con = duckdb.connect()
    census.build_census(con, {"census_x": {}}, settings)
    assert con.execute("SELECT oa_code, residents FROM census_totals ORDER BY 1").fetchall() == [("E00000001", 100), ("E00000002", 50), ("E00000003", 0)]
    assert con.execute("SELECT base, none, one_or_two, many FROM census_cars WHERE oa_code = 'E00000001'").fetchone() == (100, 40.0, 50.0, 10.0)
    # An area with nobody counted has no percentages rather than an error.
    assert con.execute("SELECT none FROM census_cars WHERE oa_code = 'E00000003'").fetchone() == (None,)
    assert con.execute("SELECT count(*) FROM census_cars WHERE oa_code LIKE 'W%'").fetchone() == (0,)


@pytest.mark.parametrize("source", ["census_ts021", "census_ts030", "census_ts012"])
def test_ethnicity_religion_and_country_of_birth_are_never_read(source):
    settings = {"residents": {"source": "census_ts001", "total": "x"}, "groups": {"g": {"source": source, "total": "x", "parts": {}}}}
    with pytest.raises(SystemExit, match="protected"):
        census.build_census(duckdb.connect(), {}, settings)


def test_the_declared_census_settings_use_only_declared_sources_and_no_protected_tables():
    settings = config.metrics()["census"]
    sources = config.load_yaml(config.SOURCES)
    used = [settings["residents"]["source"]] + [g["source"] for g in settings["groups"].values()]
    assert set(used) <= set(sources)
    assert not any(code in source for source in used for code in census.PROTECTED)
    for name, group in settings["groups"].items():
        assert group["parts"], name


# What is stored in the database, and the publish gate.
SETTINGS = {"residents": {"source": "r", "total": "t"},
            "groups": {"cars": {"source": "s", "total": "t", "parts": {"none": ["a"], "many": ["b"]}}}}


def tables(areas=("A", "B"), residents=(100, 200), cars=((50, 25.0, 75.0), (40, 50.0, 50.0))):
    con = duckdb.connect()
    con.execute("CREATE TABLE areas (oa_code VARCHAR, lad_code VARCHAR)")
    con.execute("CREATE TABLE census_totals (oa_code VARCHAR, residents INTEGER)")
    con.execute("CREATE TABLE census_cars (oa_code VARCHAR, base INTEGER, none DOUBLE, many DOUBLE)")
    for code, people, (base, none, many) in zip(areas, residents, cars):
        con.execute("INSERT INTO areas VALUES (?, 'L1')", [code])
        con.execute("INSERT INTO census_totals VALUES (?, ?)", [code, people])
        con.execute("INSERT INTO census_cars VALUES (?, ?, ?, ?)", [code, base, none, many])
    return con


def test_the_stored_figures_hold_the_residents_and_each_groups_base_and_percentages():
    stored = census.demographics(tables(), {"groups": {"cars": {"parts": {"none": 0, "many": 0}}}}, "'L1'")
    assert stored["A"] == '{"residents":100,"cars":{"n":50,"pct":{"none":25.0,"many":75.0}}}'
    assert set(stored) == {"A", "B"}


def test_only_the_covered_districts_are_stored():
    con = tables()
    con.execute("UPDATE areas SET lad_code = 'L2' WHERE oa_code = 'B'")
    assert set(census.demographics(con, {"groups": {"cars": {"parts": {"none": 0, "many": 0}}}}, "'L1'")) == {"A"}


def test_good_census_figures_pass_the_gate():
    assert gate.check_census(tables(), SETTINGS) == []


@pytest.mark.parametrize("change,fragment", [
    ("DELETE FROM census_totals WHERE oa_code = 'B'", "1 rows for 2 areas"),
    ("UPDATE census_totals SET residents = 0 WHERE oa_code = 'B'", "no residents"),
    ("DELETE FROM census_cars WHERE oa_code = 'B'", "census cars: 1 rows"),
    ("UPDATE census_cars SET base = 0 WHERE oa_code = 'B'", "nobody to count"),
    ("UPDATE census_cars SET many = 110, none = -10 WHERE oa_code = 'B'", "outside 0 to 100"),
    ("UPDATE census_cars SET many = 40 WHERE oa_code = 'B'", "don't add up"),
])
def test_broken_census_figures_fail_the_gate(change, fragment):
    con = tables()
    con.execute(change)
    assert any(fragment in problem for problem in gate.check_census(con, SETTINGS))
