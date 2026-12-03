import zipfile

import duckdb
import pytest

import gate
import plots


def database(rows, checks):
    con = duckdb.connect()
    con.execute("CREATE TABLE plots (inspire_id BIGINT, area_m2 INTEGER)")
    con.execute("CREATE TABLE plot_checks (council VARCHAR, plots BIGINT)")
    for row in rows:
        con.execute("INSERT INTO plots VALUES (?, ?)", row)
    for row in checks:
        con.execute("INSERT INTO plot_checks VALUES (?, ?)", row)
    return con


def test_unpack_finds_the_one_gml_file(tmp_path):
    path = tmp_path / "Council.zip"
    with zipfile.ZipFile(path, "w") as archive:
        archive.writestr("Land_Registry_Cadastral_Parcels.gml", "<x/>")
        archive.writestr("licence.pdf", "x")
    assert plots.unpack(path, tmp_path / "out").name == "Land_Registry_Cadastral_Parcels.gml"
    with zipfile.ZipFile(tmp_path / "Empty.zip", "w") as archive:
        archive.writestr("licence.pdf", "x")
    with pytest.raises(SystemExit):
        plots.unpack(tmp_path / "Empty.zip", tmp_path / "out2")


def test_the_plot_gate():
    good = database([(1, 100), (2, 50)], [("A", 5000), ("B", 7000)])
    assert gate.check_plots(good, [1000, 2000], 2) == []
    assert any("expected 3" in p for p in gate.check_plots(good, [1000], 3))
    assert any("over" in p for p in gate.check_plots(good, [600_000], 2))
    assert any("no tiles" in p for p in gate.check_plots(good, [], 2))
    assert any("only 10 plots" in p for p in gate.check_plots(database([(1, 1)], [("A", 10), ("B", 7000)]), [1], 2))
    assert any("different IDs" in p for p in gate.check_plots(database([(1, 100), (1, 100)], [("A", 5000)]), [1], 1))
    assert any("no area" in p for p in gate.check_plots(database([(1, 0)], [("A", 5000)]), [1], 1))
