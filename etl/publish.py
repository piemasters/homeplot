"""Loads the coverage area into Postgres and publishes the map file to R2.

Order matters (§4): the new version is loaded but not current; the map file is uploaded and read back;
only then is the version marked current and `tiles.json` replaced.
"""
import json
import urllib.parse
import urllib.request

import boto3
import psycopg

import build_tiles
import config
import gate

IMMUTABLE = "public, max-age=31536000, immutable"
SHORT = "public, max-age=60"


def manifest(version, bounds, sources, used):
    """The tiles.json content (packages/shared `TilesManifest`)."""
    lines = []
    for key in used:
        lines += [line for line in sources[key]["attribution"] if line not in lines]
    return {
        "dataVersion": version,
        "areas": {"file": f"areas-v{version}.pmtiles", "layer": build_tiles.LAYER, "minZoom": build_tiles.MIN_ZOOM,
                  "maxZoom": build_tiles.MAX_ZOOM, "bounds": bounds},
        "attribution": lines,
    }


def connection_string(url):
    """Drops `pgbouncer`, a hint some connection strings carry for other tools, which psycopg rejects."""
    parts = urllib.parse.urlsplit(url)
    query = [(k, v) for k, v in urllib.parse.parse_qsl(parts.query) if k != "pgbouncer"]
    return urllib.parse.urlunsplit(parts._replace(query=urllib.parse.urlencode(query)))


def database():
    # Session pooler: needed for COPY and migrations (§4).
    return psycopg.connect(connection_string(config.env("DIRECT_DATABASE_URL")), sslmode="require", connect_timeout=30)


def load(con, sources):
    """Inserts a new, not yet current, data version with the coverage area's rows. Returns its id."""
    districts = build_tiles.quoted(config.coverage()["districts"])
    areas = con.execute(f"""
        SELECT oa_code, lsoa_code, msoa_code, lad_code, region_code, ST_AsHEXWKB(geom), ST_AsHEXWKB(centre_lnglat)
        FROM areas WHERE lad_code IN ({districts}) ORDER BY oa_code""").fetchall()
    scores = con.execute(f"""
        SELECT g.oa_code, g.greenspace_pct, g.greenspace_pct_region
        FROM greenspace g JOIN areas a USING (oa_code) WHERE a.lad_code IN ({districts}) ORDER BY g.oa_code""").fetchall()
    record = {key: {"version": str(s["version"]), "sha256": s["sha256"]} for key, s in sources.items()}
    with database() as db, db.cursor() as cur:
        cur.execute("SET search_path = public, extensions")
        cur.execute("INSERT INTO data_versions (sources) VALUES (%s) RETURNING id", (json.dumps(record),))
        version = cur.fetchone()[0]
        cur.execute("""CREATE TEMP TABLE incoming (oa_code text, lsoa_code text, msoa_code text, lad_code text,
                       region_code text, geom text, centroid text) ON COMMIT DROP""")
        with cur.copy("COPY incoming FROM STDIN") as copy:
            for row in areas:
                copy.write_row(row)
        cur.execute("""
            INSERT INTO output_areas (oa_code, lsoa_code, msoa_code, lad_code, region_code, geom, pop_centroid)
            SELECT oa_code, lsoa_code, msoa_code, lad_code, region_code,
                   ST_Multi(ST_SetSRID(ST_GeomFromWKB(decode(geom, 'hex')), 4326)),
                   ST_SetSRID(ST_GeomFromWKB(decode(centroid, 'hex')), 4326)
            FROM incoming
            ON CONFLICT (oa_code) DO UPDATE SET lsoa_code = excluded.lsoa_code, msoa_code = excluded.msoa_code,
                lad_code = excluded.lad_code, region_code = excluded.region_code, geom = excluded.geom,
                pop_centroid = excluded.pop_centroid""")
        with cur.copy("COPY oa_metrics (oa_code, data_version_id, greenspace_pct, greenspace_pct_region) FROM STDIN") as copy:
            for code, national, regional in scores:
                copy.write_row((code, version, national, regional))
        cur.execute("SELECT count(*) FROM oa_metrics WHERE data_version_id = %s", (version,))
        loaded = cur.fetchone()[0]
        cur.execute("SELECT pg_database_size(current_database())")
        size = cur.fetchone()[0]
        problems = gate.check_database(size)
        if loaded != len(areas):
            problems.append(f"loaded {loaded} score rows for {len(areas)} areas")
        if problems:
            raise SystemExit("database check failed: " + "; ".join(problems))  # rolls the load back
    print(f"database: version {version}, {loaded} areas, {size / 1e6:.0f} MB")
    return version


def r2():
    return boto3.client("s3", endpoint_url=f"https://{config.env('R2_ACCOUNT_ID')}.r2.cloudflarestorage.com",
                        aws_access_key_id=config.env("R2_ACCESS_KEY_ID"),
                        aws_secret_access_key=config.env("R2_SECRET_ACCESS_KEY"), region_name="auto")


def readable(name):
    """True if the public address serves byte ranges of an uploaded file."""
    url = f"{config.env('NEXT_PUBLIC_TILES_BASE_URL').rstrip('/')}/{name}"
    request = urllib.request.Request(url, headers={"Range": "bytes=0-6", "User-Agent": "etl-check"})
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.status == 206 and response.read() == b"PMTiles"


def make_current(version):
    with database() as db, db.cursor() as cur:
        cur.execute("UPDATE public.data_versions SET is_current = false WHERE is_current")
        cur.execute("UPDATE public.data_versions SET is_current = true WHERE id = %s", (version,))


def publish(con, built):
    sources = config.load_yaml(config.SOURCES)
    version = load(con, sources)
    data = manifest(version, built["bounds"], sources, list(sources))
    bucket, client = config.env("R2_BUCKET_NAME"), r2()
    name = data["areas"]["file"]
    client.upload_file(str(built["pmtiles"]), bucket, name,
                       ExtraArgs={"ContentType": "application/vnd.pmtiles", "CacheControl": IMMUTABLE})
    if not readable(name):
        raise SystemExit("the uploaded map file can't be read from the public address; nothing was made current")
    make_current(version)
    client.put_object(Bucket=bucket, Key="tiles.json", Body=json.dumps(data, indent=2).encode(),
                      ContentType="application/json", CacheControl=SHORT)
    print(f"published {name} and tiles.json")
