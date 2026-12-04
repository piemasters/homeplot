"""Makes the small, made-up map files the browser tests use (apps/web/public/tiles/fixtures). Run it again, and
commit the result, whenever the shape of the real map files changes (metrics.yaml `tiles`).

    uv run python make_fixtures.py

Three square Output Areas sit side by side, and the middle one is also the only neighbourhood and wider neighbourhood. The
middle one has green space 72 (England) and 40 (region), prices for every choice of house types except detached, semi-detached
and the two together (so "not enough sales" can be tested), flood zone 3 and surface water risk 1; the others differ in every
figure so filters and the ranked list can be tested (see AREAS). Prices are the average of the types' made-up medians.
The basemap has land, a lake, a road and one place name.
"""
import json
import subprocess
import tempfile
from pathlib import Path

import config
import prices

OUT = config.ROOT / "apps" / "web" / "public" / "tiles" / "fixtures"
CENTRE = (0.0, 51.3)
BOUNDS = [-0.1, 51.2, 0.1, 51.4]


def square(half_width, half_height, centre=CENTRE):
    x, y = centre
    ring = [[x - half_width, y - half_height], [x + half_width, y - half_height], [x + half_width, y + half_height],
            [x - half_width, y + half_height], [x - half_width, y - half_height]]
    return {"type": "Polygon", "coordinates": [ring]}


def lines(features):
    return "".join(json.dumps({"type": "Feature", "properties": p, "geometry": g}) + "\n" for p, g in features)


# Three Output Areas side by side (the middle one is also the only neighbourhood and wider neighbourhood), each with its own
# scores (England, region), flood and surface-water figures, distance to a station, conservation area and house prices (£ thousands).
AREAS = [
    {"code": "E00000001", "name": "Middleton", "street": "High Street", "x": 0.0, "scores": {"schools": (80, 70), "safety": (60, 55), "transport": (90, 85), "amenities": (40, 35),
     "greenspace": (72, 40), "deprivation": (30, 20)}, "fz": 3, "sw": 1, "st": 650, "cv": 0, "prices": {"d": 800, "s": 600, "t": 450, "f": 250}},
    {"code": "E00000002", "name": "Eastbourne Park", "street": "Park Road", "x": 0.011, "scores": {"schools": (95, 90), "safety": (85, 80), "transport": (50, 45), "amenities": (70, 60),
     "greenspace": (90, 80), "deprivation": (70, 60)}, "fz": 1, "sw": 0, "st": 300, "cv": 0, "prices": {"d": 500, "s": 400, "t": 300, "f": 200}},
    {"code": "E00000003", "name": "Westfold", "street": "Mill Lane", "x": -0.011, "scores": {"schools": (20, 30), "safety": (25, 30), "transport": (15, 20), "amenities": (10, 15),
     "greenspace": (30, 50), "deprivation": (20, 25)}, "fz": 2, "sw": 3, "st": 4000, "cv": 1, "prices": {"d": 1200, "s": 900, "t": 700, "f": 400}},
]


def properties(area):
    props = {"fz": area["fz"], "sw": area["sw"], "pop": 300, "st": area["st"], "cv": area["cv"], "lat": CENTRE[1], "lng": area["x"], "nm": area["name"], "sn": area["street"]}
    for metric, (england, region) in area["scores"].items():
        props.update({metric: england, f"{metric}_region": region})
    for key in prices.subsets():
        if area["name"] == "Middleton" and key in ("d", "s", "ds"):
            continue  # the middle area has no detached or semi-detached figure, so "not enough sales" can be tested
        sales, level = {"f": (99, "o"), "dstf": (40, "o")}.get(key, (12, "l"))
        props.update({f"p{key}": round(sum(area["prices"][k] for k in key) / len(key)), f"p{key}_n": sales, f"p{key}_l": level})
    return props


def areas(tmp):
    tiles = config.metrics()["tiles"]
    middle = AREAS[0]
    pieces = []
    for layer in tiles["layers"]:
        path = tmp / f"{layer['id']}.geojsonl"
        # Only the closest zoom has the three areas; the larger shapes are the middle one.
        used = AREAS if layer["id"] == "oa" else [{**middle, "code": {"msoa": "E02000001", "lsoa": "E01000001"}[layer["id"]]}]
        # A larger area also carries its best case: somewhere inside is in flood zone 1, with no surface water, near a station, outside a
        # conservation area, so with those filters on it is coloured (with a note) instead of greyed out.
        best = {} if layer["id"] == "oa" else {"fzb": 1, "swb": 0, "stb": 300, "cvb": 0, "sn": None}
        path.write_text(lines([({"code": a["code"], **properties(a), **best}, square(0.005 if layer["id"] == "oa" else 0.03, 0.01 if layer["id"] == "oa" else 0.03, (a["x"], CENTRE[1]))) for a in used]))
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


# Three made-up plots in the middle area, at the one zoom the real plots file is built at. Their sizes are made up too.
PLOTS = [(0.0, 420), (0.001, 1800), (-0.001, 95)]


def plots(tmp):
    path = tmp / "plots.geojsonl"
    path.write_text(lines([({"inspire_id": 90000 + i, "area_m2": area}, square(0.0003, 0.0002, (x, CENTRE[1]))) for i, (x, area) in enumerate(PLOTS)]))
    mbtiles = tmp / "plots.mbtiles"
    subprocess.run(["tippecanoe", "-q", "-f", "-o", str(mbtiles), "-l", "plots", "-Z16", "-z16", "--no-feature-limit", "--no-tile-size-limit",
                    "--no-tiny-polygon-reduction", str(path)], check=True)
    subprocess.run(["pmtiles", "convert", str(mbtiles), str(OUT / "plots-v0.pmtiles"), "--force"], check=True, capture_output=True)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as folder:
        tmp = Path(folder)
        areas(tmp)
        basemap(tmp)
        plots(tmp)
    layers = [{"id": layer["id"], "minZoom": layer["min_zoom"], "maxZoom": layer["max_zoom"]} for layer in config.metrics()["tiles"]["layers"]]
    manifest = {"dataVersion": 0, "areas": {"file": "areas-v0.pmtiles", "layers": layers, "bounds": BOUNDS},
                "basemap": {"file": "basemap-v0.pmtiles", "maxZoom": 15},
                "shading": {"prices": {key: [0, 200, 300, 450, 700] for key in prices.subsets()}}, "attribution": ["Made-up test data"],
                "plots": {"file": "plots-v0.pmtiles", "minZoom": 16, "maxZoom": 16, "attribution": ["Made-up plot outlines for tests"]}}
    (OUT / "tiles.json").write_text(json.dumps(manifest, indent=2) + "\n")
    for path in sorted(OUT.iterdir()):
        print(path.name, path.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
