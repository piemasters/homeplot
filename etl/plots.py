"""Property boundaries (§2): HM Land Registry's INSPIRE outlines for the covered councils, as their own map file.

Each council's zip holds one GML file of freehold outlines. They are read with DuckDB, given their area in square metres
(worked out in British National Grid), reprojected to longitude and latitude and tiled at one zoom level. They are
indicative general boundaries only. Nothing here goes into the database. Writes tables:
  plots         inspire_id, area_m2, council (the zip's name), geom (EPSG:4326)
  plot_checks   one row per zip: council, plots read
and the file data/stage/plots.pmtiles.
"""
import os
import re
import subprocess
import zipfile

import config
import download

ZOOM = 16
os.environ.setdefault("GML_DOWNLOAD_SCHEMA", "NO")  # otherwise GDAL tries to fetch the schema from the web, and hangs


def sql_text(value):
    return str(value).replace("'", "''")


def unpack(zip_path, folder):
    """The GML file inside one council's zip, unpacked into the folder."""
    with zipfile.ZipFile(zip_path) as archive:
        names = [n for n in archive.namelist() if n.lower().endswith(".gml")]
        if len(names) != 1:
            raise SystemExit(f"{zip_path.name}: expected one .gml file, found {len(names)}")
        archive.extract(names[0], folder)
    return folder / names[0]


def load_plots(con, zips, folder):
    """Tables `plots` and `plot_checks`. A plot that appears in two councils' files is kept once."""
    con.execute("CREATE OR REPLACE TABLE plots_raw (inspire_id BIGINT, council VARCHAR, geom GEOMETRY)")
    con.execute("CREATE OR REPLACE TABLE plot_checks (council VARCHAR, plots BIGINT)")
    for path in zips:
        council = re.sub(r"\.zip$", "", path.name)
        gml = unpack(path, folder / council)
        con.execute(f"""
            INSERT INTO plots_raw SELECT CAST(INSPIREID AS BIGINT), '{sql_text(council)}', GEOMETRY
            FROM ST_Read('{sql_text(gml)}')""")
        con.execute("INSERT INTO plot_checks SELECT ?, count(*) FROM plots_raw WHERE council = ?", [council, council])
    con.execute("""
        CREATE OR REPLACE TABLE plots AS
        SELECT inspire_id, council, CAST(greatest(1, round(ST_Area(geom))) AS INTEGER) AS area_m2,
               ST_Transform(geom, 'EPSG:27700', 'EPSG:4326') AS geom
        FROM (SELECT *, row_number() OVER (PARTITION BY inspire_id ORDER BY council) AS r FROM plots_raw) WHERE r = 1 AND geom IS NOT NULL""")
    con.execute("DROP TABLE plots_raw")


def tile_plots(con, features, mbtiles, pmtiles):
    """Writes the plots as one layer at a single zoom level. No plot may be dropped or simplified."""
    features.unlink(missing_ok=True)
    con.execute(f"""
        COPY (SELECT inspire_id, area_m2, geom FROM plots ORDER BY inspire_id)
        TO '{sql_text(features)}' WITH (FORMAT gdal, DRIVER 'GeoJSONSeq')""")
    subprocess.run(["tippecanoe", "-q", "-f", "-o", str(mbtiles), "-l", "plots", f"-Z{ZOOM}", f"-z{ZOOM}", "--no-feature-limit",
                    "--no-tile-size-limit", "--no-tiny-polygon-reduction", str(features)], check=True)
    subprocess.run(["pmtiles", "convert", str(mbtiles), str(pmtiles), "--force"], check=True, capture_output=True)


def build_plots(con, sources):
    """Builds `plots-<yyyymm>.pmtiles` in the stage folder. Returns what publishing needs."""
    source = sources["inspire"]
    stage = config.STAGE / "plots"
    stage.mkdir(parents=True, exist_ok=True)
    zips = sorted(download.target("inspire", source).glob(source["glob"]))
    load_plots(con, zips, stage / "gml")
    name = f"plots-{str(source['version']).replace('-', '')}.pmtiles"
    pmtiles = stage / name
    tile_plots(con, stage / "plots.geojsonl", stage / "plots.mbtiles", pmtiles)
    count = con.execute("SELECT count(*) FROM plots").fetchone()[0]
    return {"zoom": ZOOM, "pmtiles": pmtiles, "mbtiles": stage / "plots.mbtiles", "name": name, "count": count,
            "attribution": list(source["attribution"])}


def main():
    import build  # here, not at the top, to keep imports in one direction

    sources = config.load_yaml(config.SOURCES)
    con = build.connect()
    print("plots", flush=True)
    built = build_plots(con, sources)
    print(built["name"], f"{built['count']:,} plots", f"{built['pmtiles'].stat().st_size / 1e6:.1f} MB")
    print(con.execute("SELECT * FROM plot_checks").fetchall())
    print(con.execute("SELECT min(area_m2), median(area_m2), max(area_m2), min(ST_XMin(geom)), max(ST_XMax(geom)), min(ST_YMin(geom)) FROM plots").fetchone())
    con.close()


if __name__ == "__main__":
    main()
