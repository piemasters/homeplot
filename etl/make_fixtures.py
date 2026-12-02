"""Makes the small, made-up map files the browser tests use (apps/web/public/tiles/fixtures). Run it again, and
commit the result, whenever the shape of the real map files changes (metrics.yaml `tiles`).

    uv run python make_fixtures.py

One square area sits in the middle of the map, in all three layers, scored 72 (England) and 40 (region), with prices for
terraced houses and flats, flood zone 3 and surface water risk 1. The basemap has land, a lake, a road and one place name.
"""
import json
import subprocess
import tempfile
from pathlib import Path

import config

OUT = config.ROOT / "apps" / "web" / "public" / "tiles" / "fixtures"
CENTRE = (0.0, 51.3)
BOUNDS = [-0.1, 51.2, 0.1, 51.4]


def square(half_width, half_height):
    x, y = CENTRE
    ring = [[x - half_width, y - half_height], [x + half_width, y - half_height], [x + half_width, y + half_height],
            [x - half_width, y + half_height], [x - half_width, y - half_height]]
    return {"type": "Polygon", "coordinates": [ring]}


def lines(features):
    return "".join(json.dumps({"type": "Feature", "properties": p, "geometry": g}) + "\n" for p, g in features)


def areas(tmp):
    props = {"greenspace": 72, "greenspace_region": 40, "fz": 3, "sw": 1, "pop": 300,
             "pt": 450, "pt_n": 12, "pt_l": "l", "pf": 250, "pf_n": 99, "pf_l": "o"}
    tiles = config.metrics()["tiles"]
    codes = {"msoa": "E02000001", "lsoa": "E01000001", "oa": "E00000001"}
    pieces = []
    for layer in tiles["layers"]:
        path = tmp / f"{layer['id']}.geojsonl"
        path.write_text(lines([({"code": codes[layer["id"]], **props}, square(0.03, 0.03))]))
        piece = tmp / f"{layer['id']}.mbtiles"
        subprocess.run(["tippecanoe", "-q", "-f", "-o", str(piece), "-l", layer["id"], f"-Z{layer['min_zoom']}", f"-z{layer['max_zoom']}",
                        "--no-feature-limit", "--no-tile-size-limit", str(path)], check=True)
        pieces.append(str(piece))
    joined = tmp / "areas.mbtiles"
    subprocess.run(["tile-join", "-q", "-f", "-o", str(joined), "--no-tile-size-limit", *pieces], check=True)
    subprocess.run(["pmtiles", "convert", str(joined), str(OUT / "areas-v0.pmtiles"), "--force"], check=True, capture_output=True)


def basemap(tmp):
    x, y = CENTRE
    layers = {
        "earth": [({"kind": "earth"}, square(0.2, 0.2))],
        "water": [({"kind": "lake"}, {"type": "Polygon", "coordinates": [[[x + 0.05, y + 0.05], [x + 0.09, y + 0.05], [x + 0.09, y + 0.09], [x + 0.05, y + 0.09], [x + 0.05, y + 0.05]]]})],
        "roads": [({"kind": "major_road", "kind_detail": "primary"}, {"type": "LineString", "coordinates": [[x - 0.1, y - 0.05], [x + 0.1, y - 0.05]]})],
        "places": [({"name": "Testville", "kind": "locality", "min_zoom": 8}, {"type": "Point", "coordinates": [x - 0.06, y + 0.06]})],
    }
    args = []
    for name, features in layers.items():
        path = tmp / f"{name}.geojsonl"
        path.write_text(lines(features))
        args += ["-L", f"{name}:{path}"]
    mbtiles = tmp / "basemap.mbtiles"
    subprocess.run(["tippecanoe", "-q", "-f", "-o", str(mbtiles), "-Z0", "-z15", "--no-feature-limit", "--no-tile-size-limit", *args], check=True)
    subprocess.run(["pmtiles", "convert", str(mbtiles), str(OUT / "basemap-v0.pmtiles"), "--force"], check=True, capture_output=True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as folder:
        tmp = Path(folder)
        areas(tmp)
        basemap(tmp)
    layers = [{"id": layer["id"], "minZoom": layer["min_zoom"], "maxZoom": layer["max_zoom"]} for layer in config.metrics()["tiles"]["layers"]]
    manifest = {"dataVersion": 0, "areas": {"file": "areas-v0.pmtiles", "layers": layers, "bounds": BOUNDS},
                "basemap": {"file": "basemap-v0.pmtiles", "maxZoom": 15}, "attribution": ["Made-up test data"]}
    (OUT / "tiles.json").write_text(json.dumps(manifest, indent=2) + "\n")
    for path in sorted(OUT.iterdir()):
        print(path.name, path.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
