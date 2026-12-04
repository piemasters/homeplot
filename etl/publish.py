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
import census
import config
import download
import gate

IMMUTABLE = "public, max-age=31536000, immutable"
SHORT = "public, max-age=60"


def manifest(version, bounds, sources, used, price_bands, plots=None):
    """The tiles.json content (packages/shared `TilesManifest`)."""
    layers = [{"id": layer["id"], "minZoom": layer["min_zoom"], "maxZoom": layer["max_zoom"]} for layer in build_tiles.settings()["layers"]]
    lines = []
    for key in used:
        lines += [line for line in sources[key]["attribution"] if line not in lines]
    return {
        "dataVersion": version,
        "areas": {"file": f"areas-v{version}.pmtiles", "layers": layers, "bounds": bounds},
        "basemap": {"file": f"basemap-{sources['basemap']['version']}.pmtiles", "maxZoom": sources["basemap"]["maxzoom"]},
        "shading": {"prices": price_bands},
        "attribution": lines,
        **({"plots": {"file": plots["name"], "minZoom": plots["zoom"], "maxZoom": plots["zoom"], "attribution": plots["attribution"]}}
           if plots else {}),
    }


def connection_string(url):
    """Drops `pgbouncer`, a hint some connection strings carry for other tools, which psycopg rejects."""
    parts = urllib.parse.urlsplit(url)
    query = [(k, v) for k, v in urllib.parse.parse_qsl(parts.query) if k != "pgbouncer"]
    return urllib.parse.urlunsplit(parts._replace(query=urllib.parse.urlencode(query)))


def database():
    # Session pooler: needed for COPY and migrations (§4).
    return psycopg.connect(connection_string(config.env("DIRECT_DATABASE_URL")), sslmode="require", connect_timeout=30)


def json_text(medians):
    """`oa_metrics.median_price` (§5): per house type the median, its sample size and geography, or null."""
    kinds = {kind: None for kind in gate.HOUSE_TYPES}
    for kind, median, n, level in medians:
        if median is not None:
            kinds[kind] = {"median": median, "n": n, "level": level}
    return json.dumps(kinds, separators=(",", ":"))


def table_sizes(cur):
    cur.execute("""SELECT c.relname, pg_total_relation_size(c.oid) FROM pg_class c
                   WHERE c.relkind = 'r' AND c.relnamespace = 'public'::regnamespace ORDER BY 2 DESC""")
    return cur.fetchall()


def load(con, sources, keep=True):
    """Inserts a new, not yet current, data version with the coverage area's rows. Returns its id.

    Everything happens in one transaction: any failed check rolls the whole load back. With `keep=False` it is
    always rolled back at the end, to rehearse a load."""
    districts = build_tiles.quoted(config.coverage()["districts"])
    prices = config.metrics()["prices"]
    areas = con.execute(f"""
        SELECT a.oa_code, a.lsoa_code, a.msoa_code, a.lad_code, a.region_code, ST_AsHEXWKB(a.geom), ST_AsHEXWKB(a.centre_lnglat),
               t.residents
        FROM areas a JOIN census_totals t USING (oa_code) WHERE a.lad_code IN ({districts}) ORDER BY a.oa_code""").fetchall()
    demographics = census.demographics(con, config.metrics()["census"], districts)
    metric_ids = config.built_metrics()
    score_columns = [f"{m}_pct" for m in metric_ids] + [f"{m}_pct_region" for m in metric_ids]
    scores = con.execute(f"""
        SELECT a.oa_code, {", ".join(score_columns)}
        FROM areas a {" ".join(f"JOIN {m} USING (oa_code)" for m in metric_ids)}
        WHERE a.lad_code IN ({districts}) ORDER BY a.oa_code""").fetchall()
    medians = {}
    for code, kind, median, n, level in con.execute(f"""
            SELECT m.oa_code, m.property_type, m.median, m.n, m.level FROM price_medians m JOIN areas a USING (oa_code)
            WHERE a.lad_code IN ({districts}) ORDER BY m.oa_code, m.property_type""").fetchall():
        medians.setdefault(code, []).append((kind, median, n, level))
    extras = {code: (rail, inside, crimes, level, overall, grade, tags) for code, rail, inside, crimes, level, overall, grade, tags in con.execute(
        "SELECT t.oa_code, t.rail_m, c.in_conservation_area, s.crimes, s.level, g.overall_score, g.grade, g.tags FROM transport t "
        "JOIN conservation c USING (oa_code) JOIN safety s USING (oa_code) JOIN area_tags g USING (oa_code)").fetchall()}
    flood = dict(con.execute("SELECT oa_code, flood_zone FROM flood").fetchall())
    surface = dict(con.execute("SELECT oa_code, surface_water_risk FROM surface_water").fetchall())
    index = con.execute("SELECT area_code, month, property_type, index_value, average_price, sales_volume, provisional FROM hpi").fetchall()
    trends = con.execute(f"""
        SELECT t.oa_code, t.level, t.crimes_recent, t.crimes_before, t.residents, t.rate_recent, t.rate_before, t.gaps, CAST(t.types AS VARCHAR), CAST(t.monthly AS VARCHAR), t.lad_rate, t.england_rate, CAST(t.outcomes AS VARCHAR)
        FROM crime_trend t JOIN areas a USING (oa_code) WHERE a.lad_code IN ({districts}) ORDER BY t.oa_code""").fetchall()
    shapes = con.execute("SELECT kind, ST_AsHEXWKB(geom) FROM flood_shapes ORDER BY kind").fetchall()
    sales = con.execute(f"""
        SELECT s.transaction_id, s.price, s.transfer_date, s.postcode, s.property_type, s.new_build, s.tenure, s.paon, s.saon,
               s.street, s.oa_code, CASE WHEN s.lng IS NULL THEN NULL ELSE ST_AsHEXWKB(ST_Point(s.lng, s.lat)) END
        FROM sales s JOIN areas a USING (oa_code) WHERE a.lad_code IN ({districts}) ORDER BY s.transaction_id""").fetchall()
    record = {key: {"version": str(s["version"]), "sha256": s["sha256"]} for key, s in sources.items() if "sha256" in s}  # sources not downloaded yet have none
    # What the uploaded flood shapes were made from: if it hasn't changed, they aren't uploaded again.
    record["ea_flood_zones"]["shape_tolerance"] = config.metrics()["measures"]["flood_zone"]["shape_tolerance_degrees"]
    counts = {"output_areas": len(areas), "oa_metrics": len(scores), "property_sales": len(sales), "flood_shapes": len(shapes), "uk_hpi": len(index), "crime_trend": len(trends)}
    with database() as db, db.cursor() as cur:
        cur.execute("SET search_path = public, extensions")
        cur.execute("SET LOCAL statement_timeout = '30min'")  # a large upload can take longer than the default
        cur.execute("SELECT row_counts, sources FROM data_versions WHERE is_current")
        before = cur.fetchone()
        problems = gate.check_counts(before[0] if before else {}, counts)
        cur.execute("SELECT count(*) FROM flood_areas")
        shapes_unchanged = bool(before) and cur.fetchone()[0] > 0 and before[1].get("ea_flood_zones") == record["ea_flood_zones"]
        cur.execute("SELECT count(*) FROM property_sales")
        problems += gate.check_counts({"property_sales": cur.fetchone()[0]}, {"property_sales": len(sales)})
        if problems:
            raise SystemExit("row count check failed: " + "; ".join(problems))
        cur.execute("INSERT INTO data_versions (sources, row_counts) VALUES (%s, %s) RETURNING id",
                    (json.dumps(record), json.dumps(counts)))
        version = cur.fetchone()[0]
        cur.execute("""CREATE TEMP TABLE incoming (oa_code text, lsoa_code text, msoa_code text, lad_code text,
                       region_code text, geom text, centroid text, population integer) ON COMMIT DROP""")
        with cur.copy("COPY incoming FROM STDIN") as copy:
            for row in areas:
                copy.write_row(row)
        cur.execute("""
            INSERT INTO output_areas (oa_code, lsoa_code, msoa_code, lad_code, region_code, geom, pop_centroid, population)
            SELECT oa_code, lsoa_code, msoa_code, lad_code, region_code,
                   ST_Multi(ST_SetSRID(ST_GeomFromWKB(decode(geom, 'hex')), 4326)),
                   ST_SetSRID(ST_GeomFromWKB(decode(centroid, 'hex')), 4326), population
            FROM incoming
            ON CONFLICT (oa_code) DO UPDATE SET lsoa_code = excluded.lsoa_code, msoa_code = excluded.msoa_code,
                lad_code = excluded.lad_code, region_code = excluded.region_code, geom = excluded.geom,
                pop_centroid = excluded.pop_centroid, population = excluded.population""")
        columns = ", ".join(["oa_code", "data_version_id", *score_columns, "median_price", "demographics", "flood_zone", "surface_water_risk", "nearest_station_m", "in_conservation_area", "crime_count_24m", "crime_level", "overall_score", "grade", "tags"])
        with cur.copy(f"COPY oa_metrics ({columns}) FROM STDIN") as copy:
            for code, *values in scores:
                copy.write_row((code, version, *values, json_text(medians.get(code, [])), demographics[code], flood[code], surface[code], *extras[code]))
        if not shapes_unchanged:
            # Replaced as a whole. Cut into small pieces so a point lookup reads little.
            cur.execute("CREATE TEMP TABLE incoming_flood (kind text, geom text) ON COMMIT DROP")
            with cur.copy("COPY incoming_flood FROM STDIN") as copy:
                for row in shapes:
                    copy.write_row(row)
            cur.execute("DELETE FROM flood_areas")
            cur.execute("""
                INSERT INTO flood_areas (kind, geom)
                SELECT kind, (ST_Dump(ST_CollectionExtract(ST_Subdivide(ST_MakeValid(shape), 256), 3))).geom
                FROM (SELECT kind, ST_SetSRID(ST_GeomFromWKB(decode(geom, 'hex')), 4326) AS shape FROM incoming_flood) s""")
        with cur.copy("COPY uk_hpi (area_code, month, property_type, index_value, average_price, sales_volume, provisional, data_version_id) FROM STDIN") as copy:
            for row in index:
                copy.write_row((*row, version))
        with cur.copy("COPY crime_trend (oa_code, level, crimes_recent, crimes_before, residents, rate_recent, rate_before, gaps, types, monthly, lad_rate, england_rate, outcomes, data_version_id) FROM STDIN") as copy:
            for row in trends:
                copy.write_row((*row, version))
        cur.execute("SELECT count(*) FROM flood_areas")
        pieces = cur.fetchone()[0]
        cur.execute("""CREATE TEMP TABLE incoming_sales (transaction_id uuid, price integer, transfer_date date, postcode text,
                       property_type text, new_build boolean, tenure text, paon text, saon text, street text, oa_code text,
                       geom text) ON COMMIT DROP""")
        with cur.copy("COPY incoming_sales FROM STDIN") as copy:
            for row in sales:
                copy.write_row(row)
        # Sales are facts, so they're updated in place. Any no longer in the data (corrections, sales that have aged
        # out of the stored period) are removed.
        cur.execute("""
            INSERT INTO property_sales (transaction_id, price, transfer_date, postcode, property_type, new_build, tenure, paon,
                                        saon, street, oa_code, geom)
            SELECT transaction_id, price, transfer_date, postcode, property_type, new_build, tenure, paon, saon, street, oa_code,
                   CASE WHEN geom IS NULL THEN NULL ELSE ST_SetSRID(ST_GeomFromWKB(decode(geom, 'hex')), 4326) END
            FROM incoming_sales
            ON CONFLICT (transaction_id) DO UPDATE SET price = excluded.price, transfer_date = excluded.transfer_date,
                postcode = excluded.postcode, property_type = excluded.property_type, new_build = excluded.new_build,
                tenure = excluded.tenure, paon = excluded.paon, saon = excluded.saon, street = excluded.street,
                oa_code = excluded.oa_code, geom = excluded.geom""")
        cur.execute("DELETE FROM property_sales p WHERE NOT EXISTS (SELECT 1 FROM incoming_sales i WHERE i.transaction_id = p.transaction_id)")
        cur.execute("SELECT count(*) FROM oa_metrics WHERE data_version_id = %s", (version,))
        loaded = cur.fetchone()[0]
        cur.execute("SELECT count(*) FROM property_sales")
        stored = cur.fetchone()[0]
        # The small-numbers rule (§6.1), checked on what was loaded: no median may rest on too few sales.
        cur.execute("""SELECT count(*) FROM oa_metrics m, jsonb_each(m.median_price) e
                       WHERE m.data_version_id = %s AND jsonb_typeof(e.value) = 'object' AND (e.value->>'n')::int < %s""",
                    (version, prices["min_sales"]))
        small = cur.fetchone()[0]
        cur.execute("SELECT pg_database_size(current_database())")
        size = cur.fetchone()[0]
        problems = gate.check_database(size)
        if loaded != len(areas):
            problems.append(f"loaded {loaded} score rows for {len(areas)} areas")
        if pieces == 0:
            problems.append("no flood shapes were stored")
        if stored != len(sales):
            problems.append(f"stored {stored} sales, expected {len(sales)}")
        if small:
            problems.append(f"{small} loaded medians use fewer than {prices['min_sales']} sales")
        if problems:
            raise SystemExit("database check failed: " + "; ".join(problems))  # rolls the load back
        sizes = table_sizes(cur)
        if not keep:
            db.rollback()
    print(f"{'database' if keep else 'rehearsal, rolled back'}: version {version}, {loaded} areas, {stored} sales, {pieces} flood pieces, {size / 1e6:.0f} MB of {gate.DATABASE_MAX_BYTES / 1e6:.0f} MB")
    for name, bytes_ in sizes:
        print(f"  {name}: {bytes_ / 1e6:.1f} MB")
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


def exists(client, bucket, key):
    try:
        client.head_object(Bucket=bucket, Key=key)
        return True
    except client.exceptions.ClientError:
        return False


def versions_to_prune(ids, current, keep):
    """The data versions to delete: all but the current one and the `keep - 1` newest others. Never the current one."""
    if keep < 2:
        raise ValueError("keep at least the current version and the one before it")
    others = sorted((i for i in ids if i != current), reverse=True)
    return sorted(others[keep - 1:])


def prune_versions(keep):
    """Deletes the scores of old data versions, then reclaims their space. Returns the versions removed."""
    with database() as db, db.cursor() as cur:
        cur.execute("SELECT id, is_current FROM public.data_versions")
        rows = cur.fetchall()
        current = next((i for i, is_current in rows if is_current), None)
        if current is None:
            return []
        old = versions_to_prune([i for i, _ in rows], current, keep)
        if old:
            cur.execute("DELETE FROM public.oa_metrics WHERE data_version_id = ANY(%s)", (old,))
            cur.execute("DELETE FROM public.data_versions WHERE id = ANY(%s)", (old,))
    if old:
        # Plain VACUUM can't run inside a transaction. It makes the freed space reusable by the next version.
        with psycopg.connect(connection_string(config.env("DIRECT_DATABASE_URL")), sslmode="require", autocommit=True) as db:
            db.execute("VACUUM public.oa_metrics")
            db.execute("VACUUM public.data_versions")
    return old


def make_current(version):
    with database() as db, db.cursor() as cur:
        cur.execute("UPDATE public.data_versions SET is_current = false WHERE is_current")
        cur.execute("UPDATE public.data_versions SET is_current = true WHERE id = %s", (version,))


def publish(con, built):
    sources = config.load_yaml(config.SOURCES)
    version = load(con, sources)
    data = manifest(version, built["bounds"], sources, [key for key, s in sources.items() if s.get("in_map_file")], built["price_bands"], built.get("plots"))
    bucket, client = config.env("R2_BUCKET_NAME"), r2()
    name = data["areas"]["file"]
    uploads = [(built["pmtiles"], name)]
    basemap_name = data["basemap"]["file"]
    if not exists(client, bucket, basemap_name):  # named for its version, so only uploaded once
        uploads.append((download.target("basemap", sources["basemap"]), basemap_name))
    if built.get("plots") and not exists(client, bucket, built["plots"]["name"]):  # named for its version, so only uploaded once
        uploads.append((built["plots"]["pmtiles"], built["plots"]["name"]))
    for path, key in uploads:
        client.upload_file(str(path), bucket, key, ExtraArgs={"ContentType": "application/vnd.pmtiles", "CacheControl": IMMUTABLE})
        if not readable(key):
            raise SystemExit(f"{key} can't be read from the public address; nothing was made current")
    make_current(version)
    client.put_object(Bucket=bucket, Key="tiles.json", Body=json.dumps(data, indent=2).encode(),
                      ContentType="application/json", CacheControl=SHORT)
    print(f"published {name} and tiles.json")
    try:
        removed = prune_versions(config.coverage()["versions_kept"])
        print(f"removed old data versions: {removed or 'none'}")
    except (psycopg.Error, OSError) as error:  # the new version is already live, so a failed tidy-up mustn't look like a failed publish
        print(f"couldn't remove old data versions ({type(error).__name__}); they stay until the next publish")
