"""Builds the areas map file for the coverage area, from the scored tables (§6.2, §15.3).

Three sets of shapes share one file, each for its own zoom levels (settings in `metrics.yaml`, `tiles`): MSOA when
zoomed out, LSOA in between, Output Areas up close. Every feature carries the same short properties.
"""
import gzip
import re
import sqlite3
import subprocess

import config

LOW_DETAIL = 11  # coarser shapes below the closest zoom, to stay within the tile budget (§15.2)
LEVEL = {"oa": ("oa_code", "E00"), "lsoa": ("lsoa_code", "E01"), "msoa": ("msoa_code", "E02")}
LEVEL_LETTER = "CASE {col} WHEN 'oa' THEN 'o' WHEN 'lsoa' THEN 'l' WHEN 'msoa' THEN 'm' END"


def quoted(values):
    return ", ".join("'" + v.replace("'", "''") + "'" for v in values)


def settings():
    return config.metrics()["tiles"]


def zoom_range():
    layers = settings()["layers"]
    return min(layer["min_zoom"] for layer in layers), max(layer["max_zoom"] for layer in layers)


def price_columns():
    """SELECT parts for the four house types: median in thousands, sales (at most 99), and the geography letter."""
    parts = []
    for name in settings()["prices"].values():
        alias = f"p_{name}"
        parts.append(f"CAST(round({alias}.median / 1000.0) AS INTEGER) AS {name}")
        parts.append(f"least({alias}.n, 99) AS {name}_n")
        parts.append(f"{LEVEL_LETTER.format(col=f'{alias}.level')} AS {name}_l")
    return ", ".join(parts)


def price_joins(table, key, source):
    return " ".join(
        f"LEFT JOIN {table} p_{name} ON p_{name}.{key} = {source} AND p_{name}.property_type = '{kind}'"
        for kind, name in settings()["prices"].items())


def layer_tables(con, districts):
    """Tables `tile_oa`, `tile_lsoa` and `tile_msoa`: one row per area, with its shape and the map file's properties."""
    props = settings()["properties"]
    names = {key: props[key] for key in props}
    covered = quoted(districts)
    base = f"""
        FROM areas a
        JOIN census_totals t USING (oa_code) JOIN greenspace g USING (oa_code) JOIN flood f USING (oa_code)
        JOIN surface_water s USING (oa_code)
        WHERE a.lad_code IN ({covered})"""
    con.execute(f"""
        CREATE OR REPLACE TABLE tile_oa AS
        SELECT a.oa_code AS code, a.lsoa_code, a.msoa_code, a.geom, t.residents AS {names['population']},
               g.greenspace_pct AS {names['greenspace']}, g.greenspace_pct_region AS {names['greenspace_region']},
               f.flood_zone AS {names['flood_zone']}, s.surface_water_risk AS {names['surface_water_risk']}
        {base}""")
    # Larger areas: shapes joined up, scores averaged by population, the worst flood and surface-water value.
    for level, table in (("lsoa", "lsoa_medians"), ("msoa", "msoa_medians")):
        key = LEVEL[level][0]
        con.execute(f"""
            CREATE OR REPLACE TABLE tile_{level} AS
            SELECT a.{key} AS code, ST_Union_Agg(a.geom) AS geom, CAST(sum(t.residents) AS INTEGER) AS {names['population']},
                   CAST(round(sum(g.greenspace_pct * t.residents) / nullif(sum(t.residents), 0)) AS INTEGER) AS {names['greenspace']},
                   CAST(round(sum(g.greenspace_pct_region * t.residents) / nullif(sum(t.residents), 0)) AS INTEGER) AS {names['greenspace_region']},
                   max(f.flood_zone) AS {names['flood_zone']}, max(s.surface_water_risk) AS {names['surface_water_risk']}
            {base}
            GROUP BY a.{key}""")
        con.execute(f"""
            CREATE OR REPLACE TABLE tile_{level}_final AS
            SELECT x.*, {price_columns()} FROM tile_{level} x {price_joins(table, key, 'x.code')}""")
        con.execute(f"DROP TABLE tile_{level}")
        con.execute(f"ALTER TABLE tile_{level}_final RENAME TO tile_{level}")
    con.execute(f"""
        CREATE OR REPLACE TABLE tile_oa_final AS
        SELECT x.* EXCLUDE (lsoa_code, msoa_code), {price_columns()}
        FROM tile_oa x {price_joins('price_medians', 'oa_code', 'x.code')}""")
    con.execute("DROP TABLE tile_oa")
    con.execute("ALTER TABLE tile_oa_final RENAME TO tile_oa")


def export_layer(con, level, path):
    path.unlink(missing_ok=True)
    con.execute(f"""
        COPY (SELECT * FROM tile_{level} ORDER BY code)
        TO '{str(path).replace("'", "''")}' WITH (FORMAT gdal, DRIVER 'GeoJSONSeq')""")


def tile_layer(features, layer, mbtiles):
    """One layer, for its own zoom levels. No features may be dropped or turned into squares."""
    first, last = layer["min_zoom"], layer["max_zoom"]
    subprocess.run(["tippecanoe", "-q", "-f", "-o", str(mbtiles), "-l", layer["id"], f"-Z{first}", f"-z{last}",
                    "--no-feature-limit", "--no-tile-size-limit", "--no-tiny-polygon-reduction", "--detect-shared-borders",
                    f"--low-detail={LOW_DETAIL}", str(features)], check=True)


def tile(parts, mbtiles, pmtiles):
    """`parts` is a list of (features file, layer settings). Joins the layers into one file."""
    pieces = []
    for features, layer in parts:
        piece = features.with_suffix(".mbtiles")
        tile_layer(features, layer, piece)
        pieces.append(str(piece))
    subprocess.run(["tile-join", "-q", "-f", "-o", str(mbtiles), "--no-tile-size-limit", *pieces], check=True)
    subprocess.run(["pmtiles", "convert", str(mbtiles), str(pmtiles), "--force"], check=True, capture_output=True)


def tile_sizes(mbtiles):
    """(compressed size, zoom) for every tile."""
    with sqlite3.connect(mbtiles) as db:
        return db.execute("SELECT length(tile_data), zoom_level FROM tiles").fetchall()


def codes_in_tiles(mbtiles, zoom, level):
    """Area codes of one level present at one zoom, to prove none were dropped."""
    prefix = LEVEL[level][1].encode()
    pattern = re.compile(re.escape(prefix) + rb"\d{6}")
    found = set()
    with sqlite3.connect(mbtiles) as db:
        for (data,) in db.execute("SELECT tile_data FROM tiles WHERE zoom_level = ?", (zoom,)):
            found.update(m.decode() for m in pattern.findall(gzip.decompress(data)))
    return found


def build(con):
    districts = list(config.coverage()["districts"])
    layer_tables(con, districts)
    parts = []
    for layer in settings()["layers"]:
        path = config.STAGE / f"areas-{layer['id']}.geojsonl"
        export_layer(con, layer["id"], path)
        parts.append((path, layer))
    mbtiles, pmtiles = config.STAGE / "areas.mbtiles", config.STAGE / "areas.pmtiles"
    tile(parts, mbtiles, pmtiles)
    bounds = con.execute(f"""
        SELECT ST_XMin(e), ST_YMin(e), ST_XMax(e), ST_YMax(e)
        FROM (SELECT ST_Extent_Agg(geom) AS e FROM areas WHERE lad_code IN ({quoted(districts)}))""").fetchone()
    counts = {level: con.execute(f"SELECT count(*) FROM tile_{level}").fetchone()[0] for level in LEVEL}
    return {"bounds": [round(v, 5) for v in bounds], "mbtiles": mbtiles, "pmtiles": pmtiles, "counts": counts}
