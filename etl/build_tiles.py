"""Builds the areas map file for the coverage area, from the scored tables."""
import gzip
import sqlite3
import subprocess

import config

LAYER = "areas"
MIN_ZOOM, MAX_ZOOM = 10, 14
LOW_DETAIL = 11  # coarser shapes below the closest zoom, to stay within the tile budget (§15.2)


def quoted(values):
    return ", ".join("'" + v.replace("'", "''") + "'" for v in values)


def export_features(con, districts, path):
    """One GeoJSON line per covered area, carrying only what the map uses (§15.3).

    Area centre points (§6.2) join in phase 4, with the "near places" filter. With them the widest zoom
    is over the tile budget until phase 3 adds larger areas for low zooms.
    """
    path.unlink(missing_ok=True)
    con.execute(f"""
        COPY (
            SELECT a.oa_code, g.greenspace_pct AS greenspace, g.greenspace_pct_region AS greenspace_region,
                   a.geom
            FROM areas a JOIN greenspace g USING (oa_code)
            WHERE a.lad_code IN ({quoted(districts)})
            ORDER BY a.oa_code
        ) TO '{str(path).replace("'", "''")}' WITH (FORMAT gdal, DRIVER 'GeoJSONSeq')""")
    return con.execute(f"""
        SELECT ST_XMin(e), ST_YMin(e), ST_XMax(e), ST_YMax(e)
        FROM (SELECT ST_Extent_Agg(geom) AS e FROM areas WHERE lad_code IN ({quoted(districts)}))""").fetchone()


def tile(features, mbtiles, pmtiles):
    # No features may be dropped or turned into squares: every area must be there at every zoom.
    subprocess.run(["tippecanoe", "-q", "-f", "-o", str(mbtiles), "-l", LAYER, f"-Z{MIN_ZOOM}", f"-z{MAX_ZOOM}",
                    "--no-feature-limit", "--no-tile-size-limit", "--no-tiny-polygon-reduction", "--detect-shared-borders",
                    f"--low-detail={LOW_DETAIL}",
                    str(features)], check=True)
    subprocess.run(["pmtiles", "convert", str(mbtiles), str(pmtiles), "--force"], check=True, capture_output=True)


def tile_sizes(mbtiles):
    """(compressed size, zoom) for every tile."""
    with sqlite3.connect(mbtiles) as db:
        return db.execute("SELECT length(tile_data), zoom_level FROM tiles").fetchall()


def codes_in_tiles(mbtiles, zoom):
    """Area codes present at one zoom level, to prove none were dropped."""
    import re
    found = set()
    with sqlite3.connect(mbtiles) as db:
        for (data,) in db.execute("SELECT tile_data FROM tiles WHERE zoom_level = ?", (zoom,)):
            found.update(m.decode() for m in re.findall(rb"E00\d{6}", gzip.decompress(data)))
    return found


def build(con):
    districts = list(config.coverage()["districts"])
    features = config.STAGE / "areas.geojsonl"
    mbtiles, pmtiles = config.STAGE / "areas.mbtiles", config.STAGE / "areas.pmtiles"
    bounds = export_features(con, districts, features)
    tile(features, mbtiles, pmtiles)
    return {"bounds": [round(v, 5) for v in bounds], "mbtiles": mbtiles, "pmtiles": pmtiles}
