import duckdb
import pytest

import amenities
import gate
import schools

WEIGHTS = {"report_card": {"Strong standard": 0.85, "Expected standard": 0.6}, "legacy": {"1": 1.0, "2": 0.75},
           "ungraded": {"School remains Good": 0.75}, "unknown_quality": 0.5}


def database():
    con = duckdb.connect()
    con.execute("INSTALL spatial")
    con.execute("LOAD spatial")
    con.execute("CREATE TABLE areas (oa_code VARCHAR, region_code VARCHAR, centre GEOMETRY)")
    con.execute("INSERT INTO areas VALUES ('near', 'R', ST_Point(0, 0)), ('far', 'R', ST_Point(50000, 0)), ('mid', 'R', ST_Point(1000, 0))")
    return con


def test_case_maps_text_to_numbers():
    assert "WHEN \"Inclusion\" = 'Strong standard' THEN 0.85" in schools.case("Inclusion", {"Strong standard": 0.85})


def test_a_closer_better_school_scores_higher():
    con = database()
    con.execute("CREATE TABLE school_list (urn VARCHAR, name VARCHAR, phase VARCHAR, e DOUBLE, n DOUBLE, quality DOUBLE, basis VARCHAR)")
    con.execute("INSERT INTO school_list VALUES ('1','A','Primary',0,100,1.0,'legacy_overall'), ('2','B','Secondary',0,100,1.0,'legacy_overall')")
    schools.phase_scores(con, [("primary", schools.PRIMARY)], 2000, 1)
    scores = dict(con.execute("SELECT oa_code, score FROM phase_primary").fetchall())
    assert scores["near"] == pytest.approx(0.95)  # 100 m of 2,000 m away
    assert scores["mid"] == pytest.approx(1 - 1000 / 2000 * 1.0, abs=0.06)
    assert "far" not in scores  # nothing within the radius


def test_only_the_best_few_count_and_missing_ones_count_as_zero():
    con = database()
    con.execute("CREATE TABLE school_list (urn VARCHAR, name VARCHAR, phase VARCHAR, e DOUBLE, n DOUBLE, quality DOUBLE, basis VARCHAR)")
    con.execute("INSERT INTO school_list VALUES ('1','A','Primary',0,0,1.0,'x'), ('2','B','Primary',0,0,0.5,'x'), ('3','C','Primary',0,0,0.2,'x')")
    schools.phase_scores(con, [("primary", schools.PRIMARY)], 2000, 2)
    assert con.execute("SELECT score FROM phase_primary WHERE oa_code = 'near'").fetchone()[0] == pytest.approx(0.75)
    schools.phase_scores(con, [("primary", schools.PRIMARY)], 2000, 5)  # five wanted, three found: the rest count as zero
    assert con.execute("SELECT score FROM phase_primary WHERE oa_code = 'near'").fetchone()[0] == pytest.approx(1.7 / 5)


def test_the_first_available_result_counts(tmp_path):
    con = database()
    gias = tmp_path / "gias.csv"
    gias.write_text("URN,EstablishmentName,EstablishmentStatus (name),EstablishmentTypeGroup (name),PhaseOfEducation (name),Easting,Northing\n"
                    "1,Card,Open,Academies,Primary,0,0\n2,Old,Open,Academies,Primary,0,0\n3,None,Open,Academies,Primary,0,0\n"
                    "4,Indep,Open,Independent schools,Primary,0,0\n5,Shut,Closed,Academies,Primary,0,0\n")
    ofsted = tmp_path / "ofsted.csv"
    header = ["URN", "Does the latest full inspection relate to the URN of the current school?", "Safeguarding standards", *schools.CORE_AREAS,
              "Does the latest OEIF graded inspection relate to the URN of the current school?", "Latest OEIF overall effectiveness",
              *schools.LEGACY_AREAS, "Does the ungraded inspection relate to the URN of the current school?", "Ungraded inspection overall outcome"]
    row1 = {"URN": "1", header[1]: "Yes", "Safeguarding standards": "Met", **dict.fromkeys(schools.CORE_AREAS, "Strong standard")}
    row2 = {"URN": "2", header[1]: "NULL", header[9]: "Yes", "Latest OEIF overall effectiveness": "2"}
    lines = [",".join(header)]
    for r in (row1, row2):
        lines.append(",".join(r.get(h, "NULL") for h in header))
    ofsted.write_text("\n".join(lines) + "\n")
    schools.load_schools(con, gias, ofsted, WEIGHTS)
    rows = {r[0]: r[1:] for r in con.execute("SELECT urn, quality, basis FROM school_list").fetchall()}
    assert rows == {"1": (0.85, "report_card"), "2": (0.75, "legacy_overall"), "3": (0.5, "distance_only")}


def test_school_and_amenity_gates():
    con = duckdb.connect()
    con.execute("CREATE TABLE school_list (basis VARCHAR)")
    con.execute("INSERT INTO school_list SELECT 'legacy_overall' FROM range(10)")
    assert gate.check_schools(con, 5, 0.3) == []
    assert gate.check_schools(con, 50, 0.3)
    con.execute("INSERT INTO school_list SELECT 'distance_only' FROM range(10)")
    assert gate.check_schools(con, 5, 0.3)
    con.execute("CREATE TABLE places (category VARCHAR)")
    con.execute("INSERT INTO places SELECT 'cafe' FROM range(10)")
    assert gate.check_amenities(con, 5, {"cafe": {}}) == []
    assert any("pub" in p for p in gate.check_amenities(con, 5, {"cafe": {}, "pub": {}}))


def test_amenities_count_each_category_up_to_the_cap():
    con = database()
    con.execute("CREATE TABLE places (category VARCHAR, e DOUBLE, n DOUBLE)")
    con.execute("INSERT INTO places SELECT 'cafe', 10, 10 FROM range(10)")
    con.execute("INSERT INTO places VALUES ('pub', 20, 20), ('pub', 3000, 0)")
    amenities.amenities(con, {"radius_m": 800, "cap_per_category": 3})
    near = con.execute("SELECT places, kinds FROM amenities WHERE oa_code = 'near'").fetchone()
    assert near == (4, 2)  # three cafes (capped) and one pub within 800 m
    assert con.execute("SELECT places FROM amenities WHERE oa_code = 'far'").fetchone()[0] == 0


def test_the_tag_filter_and_categories():
    categories = {"cafe": {"amenity": ["cafe"]}, "pub": {"amenity": ["pub", "bar"]}, "gym": {"leisure": ["sports_centre"]}}
    assert amenities.tag_filter(categories) == "amenity IN ('cafe') OR amenity IN ('pub', 'bar') OR leisure IN ('sports_centre')"
    con = duckdb.connect()
    sql = amenities.category_sql(categories)
    assert con.execute(f"SELECT {sql} FROM (SELECT 'bar' AS amenity, '' AS leisure)").fetchone()[0] == "pub"
