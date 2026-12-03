"""Builds the areas map file for the coverage area, from the scored tables (§6.2, §15.3).

Three sets of shapes share one file, each for its own zoom levels (settings in `metrics.yaml`, `tiles`): MSOA when
zoomed out, LSOA in between, Output Areas up close. Every feature carries the same short properties.
"""
import gzip
import re
import sqlite3
import subprocess

import config
import prices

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


def price_names(key):
    """The map file's three property names for a choice of house types: median, sales and geography."""
    name = f"{settings()['price_property_prefix']}{key}"
    return name, f"{name}_n", f"{name}_l"


def first_with_enough(levels, key, column, min_sales):
    """SQL for the value of `column` from the first size of area with at least `min_sales` sales for this choice of types."""
    return "CASE " + " ".join(f"WHEN {alias}.n_{key} >= {min_sales} THEN {alias}.{column}_{key}" for alias, _ in levels) + " END"


def price_sql(levels, min_sales):
    """SELECT parts for every choice of house types. `levels` are the statistics tables to try, own area first, as pairs of
    (alias, geography letter): the first with enough sales is used, so a small area borrows its neighbours' (§6.1)."""
    parts = []
    for key in prices.subsets():
        median, sales, level = price_names(key)
        letters = "CASE " + " ".join(f"WHEN {alias}.n_{key} >= {min_sales} THEN '{letter}'" for alias, letter in levels) + " END"
        parts.append(f"CAST(round({first_with_enough(levels, key, 'm', min_sales)} / 1000.0) AS INTEGER) AS {median}")
        # `least` ignores an empty value, so the cap is applied inside each branch: no median means no sales count either.
        capped = "CASE " + " ".join(f"WHEN {alias}.n_{key} >= {min_sales} THEN least({alias}.n_{key}, 99)" for alias, _ in levels) + " END"
        parts.append(f"{capped} AS {sales}")
        parts.append(f"{letters} AS {level}")
    return ", ".join(parts)


def statistics_tables(con, covered):
    """Tables `ps_oa`, `ps_lsoa` and `ps_msoa`: for the covered areas, one row each, with the number of sales (n_*) and the
    median (m_*) for every choice of house types, from the long table `price_stats`."""
    for level, column in (("oa", "oa_code"), ("lsoa", "lsoa_code"), ("msoa", "msoa_code")):
        columns = ", ".join(
            f"max(CASE WHEN subset = '{key}' THEN n END) AS n_{key}, max(CASE WHEN subset = '{key}' THEN m END) AS m_{key}"
            for key in prices.subsets())
        con.execute(f"""
            CREATE OR REPLACE TEMP TABLE ps_{level} AS
            SELECT code, {columns} FROM price_stats
            WHERE level = '{level}' AND code IN (SELECT {column} FROM areas WHERE lad_code IN ({covered}))
            GROUP BY code""")


def layer_tables(con, districts):
    """Tables `tile_oa`, `tile_lsoa` and `tile_msoa`: one row per area, with its shape and the map file's properties."""
    names = settings()["properties"]
    covered = quoted(districts)
    min_sales = config.metrics()["prices"]["min_sales"]
    statistics_tables(con, covered)
    metric_ids = config.built_metrics()
    base = f"""
        FROM areas a
        JOIN census_totals t USING (oa_code) {" ".join(f"JOIN {m} USING (oa_code)" for m in metric_ids)} JOIN flood f USING (oa_code)
        JOIN surface_water s USING (oa_code) JOIN conservation cons USING (oa_code)
        WHERE a.lad_code IN ({covered})"""
    # Each score travels as its own short property, and a second one for the comparison within its region.
    own = ", ".join(f"{m}.{m}_pct AS {m}, {m}.{m}_pct_region AS {m}_region" for m in metric_ids)
    average = ", ".join(
        f"CAST(round(sum({m}.{m}_pct * t.residents) / nullif(sum(CASE WHEN {m}.{m}_pct IS NOT NULL THEN t.residents END), 0)) AS INTEGER) AS {m}, "
        f"CAST(round(sum({m}.{m}_pct_region * t.residents) / nullif(sum(CASE WHEN {m}.{m}_pct_region IS NOT NULL THEN t.residents END), 0)) AS INTEGER) AS {m}_region" for m in metric_ids)
    # Output Areas try their own sales, then their neighbourhood's, then the wider neighbourhood's; larger areas the same
    # from their own size up (§6.1).
    plans = {"oa": [("po", "o"), ("pl", "l"), ("pm", "m")], "lsoa": [("pl", "l"), ("pm", "m")], "msoa": [("pm", "m")]}
    joins = {
        "oa": "LEFT JOIN ps_oa po ON po.code = x.code LEFT JOIN ps_lsoa pl ON pl.code = x.lsoa_code LEFT JOIN ps_msoa pm ON pm.code = x.msoa_code",
        "lsoa": "LEFT JOIN ps_lsoa pl ON pl.code = x.code LEFT JOIN ps_msoa pm ON pm.code = x.msoa_code",
        "msoa": "LEFT JOIN ps_msoa pm ON pm.code = x.code",
    }
    con.execute(f"""
        CREATE OR REPLACE TABLE x_oa AS
        SELECT a.oa_code AS code, a.lsoa_code, a.msoa_code, a.geom, t.residents AS {names['population']},
               {own},
               f.flood_zone AS {names['flood_zone']}, s.surface_water_risk AS {names['surface_water_risk']},
               transport.rail_m AS {names['nearest_station_m']}, CAST(cons.in_conservation_area AS INTEGER) AS {names['in_conservation_area']},
               round(ST_Y(a.centre_lnglat), 4) AS {names['lat']}, round(ST_X(a.centre_lnglat), 4) AS {names['lng']},
               (SELECT name FROM area_names WHERE level = 'oa' AND code = a.oa_code) AS {names['name']},
               (SELECT street FROM area_names WHERE level = 'oa' AND code = a.oa_code) AS {names['street']}
        {base}""")
    # Larger areas: shapes joined up, scores averaged by population, the worst flood and surface-water value.
    for level in ("lsoa", "msoa"):
        key = LEVEL[level][0]
        con.execute(f"""
            CREATE OR REPLACE TABLE x_{level} AS
            SELECT a.{key} AS code, any_value(a.msoa_code) AS msoa_code, ST_Union_Agg(a.geom) AS geom,
                   CAST(sum(t.residents) AS INTEGER) AS {names['population']},
                   {average},
                   min(f.flood_zone) AS {names['flood_zone_best']}, min(s.surface_water_risk) AS {names['surface_water_risk_best']},
                   min(transport.rail_m) AS {names['nearest_station_best_m']},
                   CAST(min(CAST(cons.in_conservation_area AS INTEGER)) AS INTEGER) AS {names['in_conservation_area_best']},
                   max(f.flood_zone) AS {names['flood_zone']}, max(s.surface_water_risk) AS {names['surface_water_risk']},
                   CASE WHEN count(transport.rail_m) < count(*) THEN NULL ELSE max(transport.rail_m) END AS {names['nearest_station_m']},
                   CAST(max(CAST(cons.in_conservation_area AS INTEGER)) AS INTEGER) AS {names['in_conservation_area']},
                   round(sum(ST_Y(a.centre_lnglat) * t.residents) / nullif(sum(t.residents), 0), 4) AS {names['lat']},
                   round(sum(ST_X(a.centre_lnglat) * t.residents) / nullif(sum(t.residents), 0), 4) AS {names['lng']},
                   (SELECT name FROM area_names WHERE level = '{level}' AND code = a.{key}) AS {names['name']}
            {base}
            GROUP BY a.{key}""")
    leave_out = {"oa": "lsoa_code, msoa_code", "lsoa": "msoa_code", "msoa": None}
    for level in ("oa", "lsoa", "msoa"):
        kept = f"x.* EXCLUDE ({leave_out[level]})" if leave_out[level] else "x.*"
        con.execute(f"""
            CREATE OR REPLACE TABLE tile_{level} AS
            SELECT {kept}, {price_sql(plans[level], min_sales)}
            FROM x_{level} x {joins[level]}""")
        con.execute(f"DROP TABLE x_{level}")


def price_bands(con):
    """The lower edges (in thousands of pounds) of the five shading bands for each choice of house types: a fifth of the
    Output Areas' medians fall in each band, rounded to `shading_round_k`. Strictly rising, starting at 0."""
    step = config.metrics()["prices"]["shading_round_k"]
    bands = {}
    for key in prices.subsets():
        column = price_names(key)[0]
        row = con.execute(f"SELECT quantile_cont({column}, [0.2, 0.4, 0.6, 0.8]) FROM tile_oa WHERE {column} IS NOT NULL").fetchone()[0]
        bands[key] = rising_edges(row or [], step)
    return bands


def rising_edges(quantiles, step):
    """[0, then four edges] from quantiles, each rounded to `step` and kept above the one before."""
    edges = [0]
    for value in quantiles or [step * (i + 1) for i in range(4)]:
        edges.append(max(round(value / step) * step, edges[-1] + step))
    return edges[:5]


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
    return {"bounds": [round(v, 5) for v in bounds], "mbtiles": mbtiles, "pmtiles": pmtiles, "counts": counts, "price_bands": price_bands(con)}
