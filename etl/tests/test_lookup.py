import json

import duckdb

import build
import download


def write(path, rows):
    path.write_text("".join(json.dumps(row) + "\n" for row in rows))
    return str(path)


def test_lookup_joins_the_two_official_tables(tmp_path):
    small = write(tmp_path / "a.jsonl", [{"OA21CD": "E00000001", "LSOA21CD": "L1", "MSOA21CD": "M1"}])
    wide = write(tmp_path / "b.jsonl", [{"OA21CD": "E00000001", "LAD25CD": "D1", "RGN25CD": "R1"}])
    con = duckdb.connect()
    build.areas_lookup(con, small, wide)
    assert con.execute("SELECT * FROM lookup").fetchall() == [("E00000001", "L1", "M1", "D1", "R1")]


def test_table_records_keep_only_the_listed_columns():
    source = {"format": "arcgis_table", "fields": ["OA21CD"]}
    assert download.record({"attributes": {"OA21CD": "E1", "Extra": 1}}, source) == {"OA21CD": "E1"}


def test_map_records_keep_their_shape():
    source = {"format": "arcgis", "fields": ["CODE"]}
    shape = {"type": "Point", "coordinates": [0, 0]}
    assert download.record({"properties": {"CODE": "E1"}, "geometry": shape}, source)["geometry"] == shape
