import duckdb
import pytest

import gate
import surface_water

BANDS = {"High": 3, "Medium": 2, "Low": 1}


def rect(west, south, east, north):
    return f"ST_GeomFromText('POLYGON(({west} {south}, {east} {south}, {east} {north}, {west} {north}, {west} {south}))')"


def con_with(areas, features):
    """Areas are in longitude and latitude, shapes in British National Grid, as the real data is."""
    con = duckdb.connect()
    con.execute("INSTALL spatial")
    con.execute("LOAD spatial")
    con.execute("SET geometry_always_xy = true")
    con.execute("CREATE TABLE areas (oa_code VARCHAR, lad_code VARCHAR, geom GEOMETRY)")
    for code, lad, shape in areas:
        con.execute(f"INSERT INTO areas VALUES ('{code}', '{lad}', {shape})")
    con.execute("CREATE TABLE sw_features (band VARCHAR, geom GEOMETRY)")
    for band, shape in features:
        con.execute(f"INSERT INTO sw_features VALUES ('{band}', ST_Transform({shape}, 'EPSG:4326', 'EPSG:27700'))")
    return con


A, B, C, D, E = (rect(-0.100, 51.500, -0.099, 51.501), rect(-0.098, 51.500, -0.097, 51.501),
                 rect(-0.096, 51.500, -0.095, 51.501), rect(-0.094, 51.500, -0.093, 51.501),
                 rect(-0.092, 51.500, -0.091, 51.501))
AREAS = [("A", "L1", A), ("B", "L1", B), ("C", "L1", C), ("D", "L1", D), ("E", "L1", E), ("OUT", "L2", rect(-0.2, 51.5, -0.199, 51.501))]
FEATURES = [
    ("High", rect(-0.1005, 51.4995, -0.0985, 51.5015)),      # all of A
    ("Medium", rect(-0.098, 51.4995, -0.0975, 51.5015)),     # half of B
    ("Low", rect(-0.096, 51.4995, -0.0955, 51.5015)),        # half of C
    ("High", rect(-0.094, 51.4995, -0.09385, 51.5015)),      # 15% of D
]


def risks(con):
    return dict(con.execute("SELECT oa_code, surface_water_risk FROM surface_water").fetchall())


def test_an_area_takes_the_worst_level_covering_more_than_a_tenth_of_it():
    con = con_with(AREAS, FEATURES)
    surface_water.risk(con, "'L1'", 0.1, BANDS)
    assert risks(con) == {"A": 3, "B": 2, "C": 1, "D": 3, "E": 0}


def test_worse_bands_count_towards_the_lower_levels_too():
    # Half of B is Medium and a sliver is High: High alone is under a tenth, but High and Medium together are half.
    features = FEATURES + [("High", rect(-0.098, 51.4995, -0.09795, 51.5015))]
    con = con_with(AREAS, features)
    surface_water.risk(con, "'L1'", 0.1, BANDS)
    assert risks(con)["B"] == 2
    high, medium_up, any_level = con.execute(
        "SELECT share_level_3_or_worse, share_level_2_or_worse, share_level_1_or_worse FROM surface_water WHERE oa_code = 'B'").fetchone()
    assert high < 0.1 < medium_up and 0.45 < medium_up < 0.6 and any_level == medium_up


def test_the_threshold_is_a_setting_and_only_covered_districts_are_worked_out():
    con = con_with(AREAS, FEATURES)
    surface_water.risk(con, "'L1'", 0.2, BANDS)
    assert risks(con)["D"] == 0 and "OUT" not in risks(con)


def test_shapes_are_read_from_the_real_layout_repaired_and_counted(tmp_path):
    path = tmp_path / "rofsw.gpkg"
    writer = duckdb.connect()
    writer.execute("INSTALL spatial")
    writer.execute("LOAD spatial")
    writer.execute("SET geometry_always_xy = true")
    bow = "ST_GeomFromText('MULTIPOLYGON(((0 0, 2 2, 2 0, 0 2, 0 0)))')"   # its ring crosses itself: invalid until repaired
    square = "ST_GeomFromText('MULTIPOLYGON(((5 5, 6 5, 6 6, 5 6, 5 5)))')"
    writer.execute(f"""COPY (SELECT 'g1' AS gml_id, 'High' AS risk_band, {bow} AS shape UNION ALL
                              SELECT 'g2', 'Low', {square} UNION ALL SELECT 'g3', 'Unknown', {square})
                       TO '{path}' WITH (FORMAT GDAL, DRIVER 'GPKG', SRS 'EPSG:27700', LAYER_CREATION_OPTIONS 'GEOMETRY_NAME=shape')""")
    con = con_with([], [])
    surface_water.load_features(con, str(path), BANDS)
    assert con.execute("SELECT band, ST_IsValid(geom) FROM sw_features ORDER BY band").fetchall() == [("High", True), ("Low", True)]
    assert con.execute("SELECT shapes_read FROM sw_checks").fetchone() == (2,)   # a band that isn't one of ours is ignored


# The publish gate.
def gate_con(risks=(0, 1, 2, 3), bands=("High", "Medium", "Low")):
    con = duckdb.connect()
    con.execute("CREATE TABLE areas (oa_code VARCHAR, lad_code VARCHAR)")
    con.execute("CREATE TABLE surface_water (oa_code VARCHAR, surface_water_risk INTEGER)")
    for i, risk in enumerate(risks):
        con.execute("INSERT INTO areas VALUES (?, 'L1')", [f"A{i}"])
        con.execute("INSERT INTO surface_water VALUES (?, ?)", [f"A{i}", risk])
    con.execute("CREATE TABLE sw_features (band VARCHAR)")
    for band in bands:
        con.execute("INSERT INTO sw_features VALUES (?)", [band])
    con.execute("CREATE TABLE sw_checks (shapes_read BIGINT)")
    con.execute(f"INSERT INTO sw_checks VALUES ({len(bands)})")
    return con


def test_good_surface_water_passes_the_gate():
    assert gate.check_surface_water(gate_con(), ["L1"], BANDS) == []


@pytest.mark.parametrize("make,fragment", [
    (lambda: gate_con(risks=(0, 1, None, 3)), "without a risk"),
    (lambda: gate_con(risks=(0, 1, 2, 5)), "without a risk"),
    (lambda: gate_con(risks=(0, 0, 0, 0)), "at least 0 and 3"),
    (lambda: gate_con(bands=("High", "Low")), "no Medium"),
])
def test_bad_surface_water_fails_the_gate(make, fragment):
    assert any(fragment in p for p in gate.check_surface_water(make(), ["L1"], BANDS))


def test_missing_areas_and_lost_shapes_fail_the_gate():
    con = gate_con()
    con.execute("DELETE FROM surface_water WHERE oa_code = 'A0'")
    assert any("3 rows for 4 covered areas" in p for p in gate.check_surface_water(con, ["L1"], BANDS))
    con = gate_con()
    con.execute("UPDATE sw_checks SET shapes_read = 1000")
    assert any("couldn't be used" in p for p in gate.check_surface_water(con, ["L1"], BANDS))
