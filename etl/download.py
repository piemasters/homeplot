"""Downloads every source declared in sources.yaml (§2.1) and records its checksum."""
import concurrent.futures
import datetime
import fcntl
import hashlib
import json
import pathlib
import re
import shutil
import subprocess
import sys
import time
import urllib.parse
import urllib.request
import zipfile

from ruamel.yaml import YAML

import config

PAGE = 2000  # the most asked for at once; services may allow fewer
ARCGIS = ("arcgis", "arcgis_table")
OGC = "ogc_features"  # an OGC API Features service, asked for the coverage box only
FILE = "file"  # one file from one address, kept under `filename`
EXTRACT = "pmtiles_extract"  # the coverage box cut out of a large PMTiles file with `pmtiles extract`
REQUIRED = ("name", "publisher", "version", "format", "licence", "licence_url", "attribution")
FOLDER = "folder"  # several files saved by hand into one folder, `expected_files` of them matching `glob`
BY_YEAR = "csv_by_year"  # one file a year, from `url_template` and `years`


def check_manifest(sources):
    """Every source needs a licence, licence URL and attribution (§2.1)."""
    problems = [f"{key}: missing {field}" for key, source in sources.items() for field in REQUIRED if not source.get(field)]
    problems += [f"{key}: needs a url (or a url_template and years)" for key, source in sources.items()
                 if not source.get("url") and not (source.get("url_template") and source.get("years"))]
    problems += [f"{key}: licence is unknown" for key, source in sources.items() if source.get("licence") == "unknown"]
    return problems


def folder(key, source):
    return config.RAW / key / str(source["version"])


def target(key, source):
    """The file the ETL reads for a source."""
    if source["format"] in ARCGIS:
        return folder(key, source) / f"{key}.{'geojsonl' if source['format'] == 'arcgis' else 'jsonl'}"
    if source["format"] == OGC:
        return folder(key, source) / f"{key}.geojsonl"
    if source["format"] == EXTRACT:
        return folder(key, source) / f"{key}.pmtiles"
    if source["format"] == BY_YEAR:
        return folder(key, source) / "files"  # a folder, with one file for each year
    if source["format"] == FILE:
        return folder(key, source) / source["filename"]
    if source["format"] == FOLDER:
        return folder(key, source) / "files"
    if source.get("members_regex"):
        return folder(key, source) / "files"  # a folder, with every member that matched
    member = source["member"]
    if "*" in member:
        matches = sorted((folder(key, source) / "files").rglob(member))
        return matches[0] if matches else folder(key, source) / "files" / member
    return folder(key, source) / "files" / member


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for block in iter(lambda: handle.read(1 << 20), b""):
            digest.update(block)
    return digest.hexdigest()


def year_files(key, source):
    """Each year's address and where its file is kept."""
    return [(source["url_template"].format(year=year), target(key, source) / pathlib.PurePosixPath(source["url_template"].format(year=year)).name)
            for year in source["years"]]


def combined_checksum(checksums):
    """One checksum for a set of files, from each file's name and checksum."""
    return hashlib.sha256("\n".join(f"{name} {digest}" for name, digest in sorted(checksums.items())).encode()).hexdigest()


def fetch_json(url):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(url, timeout=120) as response:
                return json.load(response)
        except (OSError, ValueError):
            if attempt == 4:
                raise
            time.sleep(5 * (attempt + 1))


def get_json(url, params):
    for attempt in range(5):
        try:
            with urllib.request.urlopen(f"{url}?{urllib.parse.urlencode(params)}", timeout=120) as response:
                data = json.load(response)
            if "error" in data:
                raise OSError(data["error"])
            return data
        except (OSError, ValueError):
            if attempt == 4:
                raise
            time.sleep(5 * (attempt + 1))


def page_size(layer):
    """Asking for more than a service allows returns short pages, and records would be skipped."""
    return min(PAGE, int(layer.get("maxRecordCount") or 1000))


def record(feature, source):
    """One output line: GeoJSON for map layers, plain columns for lookup tables."""
    values = feature["attributes" if source["format"] == "arcgis_table" else "properties"]
    properties = {field: values[field] for field in source["fields"]}
    if source["format"] == "arcgis_table":
        return properties
    return {"type": "Feature", "properties": properties, "geometry": feature["geometry"]}


def download_arcgis(source, destination):
    """Pages through an ArcGIS feature service, ordered so repeated runs give the same file."""
    count = get_json(source["url"], {"where": source["where"], "returnCountOnly": "true", "f": "json"})["count"]
    key = source["fields"][0]
    layer = get_json(source["url"].removesuffix("/query"), {"f": "json"})
    size = page_size(layer)

    def page(offset):
        params = {"where": source["where"], "outFields": ",".join(source["fields"]), "outSR": 4326,
                  "f": "json" if source["format"] == "arcgis_table" else "geojson",
                  "orderByFields": key, "resultOffset": offset, "resultRecordCount": size}
        return get_json(source["url"], params)["features"]

    part = destination.with_suffix(".part")
    written = 0
    with concurrent.futures.ThreadPoolExecutor(4) as pool, open(part, "w") as out:
        for features in pool.map(page, range(0, count, size)):
            for feature in features:
                out.write(json.dumps(record(feature, source), separators=(",", ":")) + "\n")
                written += 1
    if written != count:
        raise SystemExit(f"expected {count} features, got {written}")
    part.rename(destination)


def download_ogc(source, destination):
    """Pages through an OGC API Features service for the coverage box. Lines are sorted so repeated runs give the same file."""
    bbox = config.coverage()["bbox"] if source["bbox"] == "coverage" else source["bbox"]
    query = urllib.parse.urlencode({"f": "json", "limit": 1000, "bbox": ",".join(str(v) for v in bbox),
                                    "bbox-crs": "http://www.opengis.net/def/crs/OGC/1.3/CRS84"})
    url, lines, matched = f"{source['url']}?{query}", [], None
    while url:
        page = fetch_json(url)
        matched = page.get("numberMatched", matched)
        for feature in page["features"]:
            properties = {field: feature["properties"][field] for field in source["fields"]}
            # "type" comes first: the geometry reader tells a file of lines from one big document by it.
            lines.append(json.dumps({"type": "Feature", "properties": properties, "geometry": feature["geometry"]},
                                    separators=(",", ":")))
        url = next((link["href"] for link in page.get("links", []) if link.get("rel") == "next"), None)
    if matched is not None and len(lines) != matched:
        raise SystemExit(f"expected {matched} features, got {len(lines)}")
    part = destination.with_suffix(".part")
    part.write_text("\n".join(sorted(lines)) + "\n")
    part.rename(destination)


def download_extract(source, destination):
    """Cuts the coverage box out of a planet-sized PMTiles file, reading only the tiles needed."""
    west, south, east, north = config.coverage()["bbox"]
    part = destination.with_suffix(".part")
    part.unlink(missing_ok=True)
    subprocess.run(["pmtiles", "extract", source["url"], str(part), f"--bbox={west},{south},{east},{north}",
                    f"--maxzoom={source['maxzoom']}"], check=True)
    part.rename(destination)


def download_file(url, destination):
    part = destination.with_suffix(destination.suffix + ".part")
    # curl resumes a partial file and retries stalled transfers.
    subprocess.run(["curl", "-sSfL", "-C", "-", "--retry", "30", "--retry-all-errors", "--connect-timeout", "30",
                    "--speed-limit", "1000", "--speed-time", "60", "-o", str(part), url], check=True)
    part.rename(destination)


class ManualDownload(Exception):
    """A source that has to be fetched by hand and isn't in its place yet."""


def members_to_extract(names, source):
    """The archive members to unpack: the one `member` (with an optional * at its start), or every one matching
    `members_regex`, keeping only the latest `keep_latest_months` of them when each name starts with its month."""
    if not source.get("members_regex"):
        return [n for n in names if n == source["member"] or ("*" in source["member"] and n.endswith(source["member"].lstrip("*")))]
    pattern = re.compile(source["members_regex"])
    found = [(m.group(1), n) for n in names if (m := pattern.search(n))]
    keep = source.get("keep_latest_months")
    if keep:
        months = sorted({month for month, _ in found})[-int(keep):]
        found = [(month, n) for month, n in found if month in months]
    return [n for _, n in found]


def fetch_folder(key, source):
    """A folder of files saved by hand: all of them must be there. Returns one checksum for the set."""
    files = target(key, source)
    files.mkdir(parents=True, exist_ok=True)
    found = sorted(files.glob(source["glob"]))
    if len(found) < int(source["expected_files"]):
        raise ManualDownload(f"{key}: {len(found)} of {source['expected_files']} files are in {files}. Download the rest by hand "
                             f"into that folder.\n{source['notes']}")
    checksum = combined_checksum({path.name: sha256(path) for path in found})
    if source.get("sha256") and source["sha256"] != checksum:
        raise SystemExit(f"{key}: the files differ from the recorded checksum. Check the source, then update its version.")
    return checksum


def fetch(key, source):
    directory = folder(key, source)
    directory.mkdir(parents=True, exist_ok=True)
    if source["format"] == FOLDER:
        return fetch_folder(key, source)
    if source.get("manual_download"):
        expected = target(key, source) if source["format"] == FILE else directory / f"{key}.zip"
        if not expected.exists():
            raise ManualDownload(f"{key}: download this by hand, then save it as {expected}.\n{source['notes']}")
    if source["format"] == BY_YEAR:
        target(key, source).mkdir(parents=True, exist_ok=True)
        files = year_files(key, source)
        for url, path in files:
            if not path.exists():
                download_file(url, path)
        checksum = combined_checksum({path.name: sha256(path) for _, path in files})
        if source.get("sha256") and source["sha256"] != checksum:
            raise SystemExit(f"{key}: the files differ from the recorded checksum. Check the source, then update its version.")
        return checksum
    if source["format"] == FILE:
        downloaded = target(key, source)
        if not downloaded.exists():
            download_file(source["url"], downloaded)
    elif source["format"] in ARCGIS or source["format"] in (OGC, EXTRACT):
        downloaded = target(key, source)
        if not downloaded.exists():
            {OGC: download_ogc, EXTRACT: download_extract}.get(source["format"], download_arcgis)(source, downloaded)
    else:
        downloaded = directory / f"{key}.zip"
        if not downloaded.exists():
            download_file(source["url"], downloaded)
    checksum = sha256(downloaded)
    if source.get("sha256") and source["sha256"] != checksum:
        raise SystemExit(f"{key}: the file differs from the recorded checksum. Check the source, then update its version.")
    if source["format"] == "zip" and not target(key, source).exists():
        files = directory / "files"
        with zipfile.ZipFile(downloaded) as archive:
            names = archive.namelist()
            wanted = members_to_extract(names, source)
            if not wanted:
                raise SystemExit(f"{key}: nothing in the archive matches {source.get('members_regex') or source['member']}")
            for name in wanted:
                archive.extract(name, files)  # zipfile strips unsafe paths
    return checksum


def lock():
    """Only one download at a time: two runs writing the same partly downloaded file corrupt it (it happened once)."""
    config.RAW.mkdir(parents=True, exist_ok=True)
    handle = open(config.RAW / ".download.lock", "w")  # noqa: SIM115 (kept open for the length of the run)
    try:
        fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        sys.exit("another download is running: wait for it to finish")
    return handle


def main(keys=()):
    held = lock()  # noqa: F841
    yaml = YAML()
    yaml.preserve_quotes = True
    yaml.width = 4096
    yaml.indent(mapping=2, sequence=4, offset=2)
    sources = yaml.load(config.SOURCES.read_text())
    problems = check_manifest(sources)
    if problems:
        sys.exit("\n".join(problems))
    if shutil.which("curl") is None:
        sys.exit("curl is needed")
    unknown = [key for key in keys if key not in sources]
    if unknown:
        sys.exit(f"not in sources.yaml: {', '.join(unknown)}")
    waiting = []
    for key, source in sources.items():
        if keys and key not in keys:
            continue
        print(f"{key} ({source['version']})", flush=True)
        try:
            checksum = fetch(key, source)
        except ManualDownload as message:
            print(f"  waiting: {message}", flush=True)
            waiting.append(key)
            continue
        if not source.get("sha256"):
            source["sha256"] = checksum
            source["downloaded_at"] = datetime.date.today().isoformat()
            with open(config.SOURCES, "w") as handle:
                yaml.dump(sources, handle)
    print("all sources ready" if not waiting else f"waiting for a hand download: {', '.join(waiting)}")


if __name__ == "__main__":
    main(sys.argv[1:])
