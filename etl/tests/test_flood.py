import duckdb
import pytest

import flood
import gate


def rect(west, south, east, north):
    return f"ST_GeomFromText('POLYGON(({west} {south}, {east} {south}, {east} {north}, {west} {north}, {west} {south}))')"


def con_with(areas, features):
    con = duckdb.connect()
    con.execute("INSTALL spatial")
    con.execute("LOAD spatial")
    con.execute("SET geometry_always_xy = true")
    con.execute("CREATE TABLE areas (oa_code VARCHAR, lad_code VARCHAR, geom GEOMETRY)")
    for code, lad, shape in areas:
        con.execute(f"INSERT INTO areas VALUES ('{code}', '{lad}', {shape})")
    con.execute("CREATE TABLE flood_features (zone VARCHAR, geom GEOMETRY)")
    for zone, shape in features:
        con.execute(f"INSERT INTO flood_features VALUES ('{zone}', {shape})")
    return con


# Four areas side by side, each about 70 m wide.
A, B, C, D = (rect(-0.100, 51.500, -0.099, 51.501), rect(-0.098, 51.500, -0.097, 51.501),
              rect(-0.096, 51.500, -0.095, 51.501), rect(-0.094, 51.500, -0.093, 51.501))
AREAS = [("A", "L1", A), ("B", "L1", B), ("C", "L1", C), ("D", "L1", D), ("OUT", "L2", rect(-0.1, 51.5, -0.099, 51.501))]
FEATURES = [
    ("FZ3", rect(-0.1005, 51.4995, -0.0985, 51.5015)),    # all of A
    ("FZ3", rect(-0.098, 51.4995, -0.09795, 51.5015)),    # 5% of B
    ("FZ2", rect(-0.098, 51.4995, -0.0975, 51.5015)),     # half of B
    ("FZ3", rect(-0.094, 51.4995, -0.09385, 51.5015)),   # 15% of D
]


def zones_of(con):
    return dict(con.execute("SELECT oa_code, flood_zone FROM flood").fetchall())


def test_an_area_is_in_the_highest_zone_covering_more_than_a_tenth_of_it():
    con = con_with(AREAS, FEATURES)
    flood.zones(con, "'L1'", 0.1)
    assert zones_of(con) == {"A": 3, "B": 2, "C": 1, "D": 3}


def test_a_small_share_of_zone_3_does_not_make_an_area_zone_3_but_the_shares_are_kept():
    con = con_with(AREAS, FEATURES)
    flood.zones(con, "'L1'", 0.1)
    share3, share23 = con.execute("SELECT share_zone3, share_zone2_or_3 FROM flood WHERE oa_code = 'B'").fetchone()
    assert 0.03 < share3 < 0.07
    assert 0.45 < share23 < 0.55   # zone 3 and zone 2 overlap in the strip: counted once


def test_the_threshold_comes_from_the_settings():
    con = con_with(AREAS, FEATURES)
    flood.zones(con, "'L1'", 0.2)
    assert zones_of(con)["D"] == 1   # 15% of zone 3 is under the 20% threshold
    flood.zones(con, "'L1'", 0.01)
    assert zones_of(con)["B"] == 3


def test_only_covered_districts_are_worked_out():
    con = con_with(AREAS, FEATURES)
    flood.zones(con, "'L1'", 0.1)
    assert "OUT" not in zones_of(con)


# The publish gate.
def gate_con(zones=(1, 2, 3), kinds=("FZ2", "FZ3")):
    con = duckdb.connect()
    con.execute("INSTALL spatial")
    con.execute("LOAD spatial")
    con.execute("CREATE TABLE areas (oa_code VARCHAR, lad_code VARCHAR, geom GEOMETRY)")
    con.execute("CREATE TABLE flood (oa_code VARCHAR, flood_zone INTEGER)")
    for i, zone in enumerate(zones):
        con.execute(f"INSERT INTO areas VALUES ('A{i}', 'L1', {rect(-0.1 + i * 0.01, 51.5, -0.09 + i * 0.01, 51.51)})")
        con.execute("INSERT INTO flood VALUES (?, ?)", [f"A{i}", zone])
    con.execute("CREATE TABLE flood_features (zone VARCHAR, geom GEOMETRY)")
    con.execute("CREATE TABLE flood_checks (shapes_read BIGINT)")
    con.execute(f"INSERT INTO flood_checks VALUES ({len(kinds)})")
    for kind in kinds:
        con.execute(f"INSERT INTO flood_features VALUES ('{kind}', {rect(0, 0, 1, 1)})")
    return con


BOX = [-0.2, 51.4, 0.1, 51.6]


def test_good_flood_data_passes_the_gate():
    assert gate.check_flood(gate_con(), ["L1"], BOX) == []


@pytest.mark.parametrize("make,fragment", [
    (lambda: gate_con(zones=(1, 2, None)), "without a zone"),
    (lambda: gate_con(zones=(1, 2, 4)), "without a zone"),
    (lambda: gate_con(zones=(1, 1, 1)), "expected all of 1, 2 and 3"),
    (lambda: gate_con(kinds=("FZ3",)), "no FZ2"),
    (lambda: gate_con(kinds=()), "no FZ3"),
])
def test_bad_flood_data_fails_the_gate(make, fragment):
    assert any(fragment in p for p in gate.check_flood(make(), ["L1"], BOX))


def test_districts_outside_the_requested_box_fail_the_gate():
    assert any("outside the box" in p for p in gate.check_flood(gate_con(), ["L1"], [-0.09, 51.4, 0.1, 51.6]))


def test_a_missing_area_fails_the_gate():
    con = gate_con()
    con.execute("DELETE FROM flood WHERE oa_code = 'A0'")
    assert any("2 rows for 3 covered areas" in p for p in gate.check_flood(con, ["L1"], BOX))


def test_shapes_that_cant_be_used_fail_the_gate_when_there_are_too_many():
    con = gate_con()
    con.execute("UPDATE flood_checks SET shapes_read = 1000")
    assert any("couldn't be used" in p for p in gate.check_flood(con, ["L1"], BOX))


def test_an_invalid_shape_is_repaired_when_loaded(tmp_path):
    # A "bow tie": its ring crosses itself, so it's invalid until repaired.
    bow = '{"type":"Feature","properties":{"flood_zone":"FZ3","flood_source":"river"},"geometry":{"type":"Polygon","coordinates":[[[0,0],[2,2],[2,0],[0,2],[0,0]]]}}'
    fine = '{"type":"Feature","properties":{"flood_zone":"FZ2","flood_source":"sea"},"geometry":{"type":"Polygon","coordinates":[[[5,5],[6,5],[6,6],[5,6],[5,5]]]}}'
    other = '{"type":"Feature","properties":{"flood_zone":"FZ1","flood_source":"sea"},"geometry":{"type":"Polygon","coordinates":[[[5,5],[6,5],[6,6],[5,6],[5,5]]]}}'
    path = tmp_path / "f.geojsonl"
    flat = '{"type":"Feature","properties":{"flood_zone":"FZ2","flood_source":"river"},"geometry":{"type":"Polygon","coordinates":[[[0,0],[1,0],[2,0],[0,0]]]}}'
    path.write_text(f"{bow}\n{fine}\n{other}\n{flat}\n")
    con = con_with([], [])
    flood.load_features(con, str(path))
    assert con.execute("SELECT zone, ST_IsValid(geom) FROM flood_features ORDER BY zone").fetchall() == [("FZ2", True), ("FZ3", True)]
    # The flat one has no area, so it's read but not kept.
    assert con.execute("SELECT shapes_read FROM flood_checks").fetchone() == (3,)
