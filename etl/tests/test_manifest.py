import config
import download
import publish


def test_every_source_has_a_licence_and_attribution():
    assert download.check_manifest(config.load_yaml(config.SOURCES)) == []


def test_a_source_without_a_licence_is_rejected():
    assert download.check_manifest({"x": {"name": "n"}})
    sources = config.load_yaml(config.SOURCES)
    sources["os_open_greenspace"]["licence"] = "unknown"
    assert any("unknown" in p for p in download.check_manifest(sources))


def test_manifest_lists_each_credit_once_and_names_the_version():
    sources = config.load_yaml(config.SOURCES)
    bands = {"dstf": [0, 300, 400, 550, 800]}
    data = publish.manifest(7, [0, 1, 2, 3], sources, ["oa_boundaries", "os_open_greenspace", "basemap"], bands)
    assert data["shading"] == {"prices": bands}
    assert data["areas"]["file"] == "areas-v7.pmtiles"
    assert [layer["id"] for layer in data["areas"]["layers"]] == ["msoa", "lsoa", "oa"]
    assert data["basemap"]["file"] == f"basemap-{sources['basemap']['version']}.pmtiles"
    assert len(data["attribution"]) == len(set(data["attribution"]))
    assert data["attribution"]


def test_coverage_is_the_decided_twelve_districts():
    assert len(config.coverage()["districts"]) == 12


def test_page_size_never_exceeds_what_the_service_allows():
    assert download.page_size({"maxRecordCount": 1000}) == 1000
    assert download.page_size({"maxRecordCount": 32000}) == download.PAGE
    assert download.page_size({}) == 1000


def test_connection_string_drops_the_pooler_hint_and_keeps_the_rest():
    base = "postgresql://user:p%40ss@host:5432/postgres"
    assert publish.connection_string(base + "?pgbouncer=true") == base
    assert publish.connection_string(base) == base
    assert publish.connection_string(base + "?pgbouncer=true&connect_timeout=5") == base + "?connect_timeout=5"
