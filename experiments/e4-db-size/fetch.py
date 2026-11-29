"""E4: download the inputs into data/raw/e4/<name>/. Large zips are read by byte range,
so only the members that are needed get downloaded."""
import io, json, pathlib, re, shutil, subprocess, sys, urllib.parse, urllib.request, zipfile

SRC = json.loads(pathlib.Path(__file__).with_name('sources.json').read_text())
OUT = pathlib.Path('data/raw/e4')


def out(name):
    d = OUT / name
    d.mkdir(parents=True, exist_ok=True)
    return d


def download(url, dest):
    if dest.exists():
        return
    part = dest.with_suffix(dest.suffix + '.part')
    # curl resumes a partial file and retries stalled transfers.
    subprocess.run(['curl', '-sSfL', '-C', '-', '--retry', '30', '--retry-all-errors', '--connect-timeout', '30',
                    '--speed-limit', '1000', '--speed-time', '60', '-o', str(part), url], check=True)
    part.rename(dest)
    print(dest, dest.stat().st_size, flush=True)


class RemoteFile(io.RawIOBase):
    def __init__(self, url):
        with urllib.request.urlopen(urllib.request.Request(url, headers={'Range': 'bytes=0-0'}), timeout=120) as r:
            self.url = r.url
            self.size = int(r.headers['Content-Range'].split('/')[1])
        self.pos = 0

    def seekable(self):
        return True

    def readable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, offset, whence=0):
        self.pos = offset + (0 if whence == 0 else self.pos if whence == 1 else self.size)
        return self.pos

    def readinto(self, b):
        if self.pos >= self.size:
            return 0
        end = min(self.pos + len(b), self.size) - 1
        for attempt in range(4):
            try:
                req = urllib.request.Request(self.url, headers={'Range': f'bytes={self.pos}-{end}'})
                with urllib.request.urlopen(req, timeout=120) as r:
                    data = r.read()
                break
            except OSError:
                if attempt == 3:
                    raise
        b[:len(data)] = data
        self.pos += len(data)
        return len(data)


def members(url, wanted, dest):
    z = zipfile.ZipFile(io.BufferedReader(RemoteFile(url), 4 << 20))
    for info in wanted(z.infolist()):
        target = dest / pathlib.PurePosixPath(info.filename).name
        if not target.exists():
            with z.open(info) as r, open(target.with_suffix('.part'), 'wb') as f:
                shutil.copyfileobj(r, f, 4 << 20)
            target.with_suffix('.part').rename(target)
            print(target, info.file_size, flush=True)


def price_paid():
    for year in SRC['price_paid']['years']:
        download(SRC['price_paid']['url_template'].format(year=year), out('ppd') / f'pp-{year}.csv')


def onspd():
    download(SRC['onspd']['url'], out('onspd') / 'onspd.zip')


def boundaries():
    cfg, dest = SRC['oa_boundaries'], out('boundaries') / 'oa.geojson'
    features, offset = [], 0
    while True:
        q = dict(where='1=1', geometry=','.join(map(str, cfg['bbox'])), geometryType='esriGeometryEnvelope', inSR=4326,
                 outSR=4326, spatialRel='esriSpatialRelIntersects', outFields='OA21CD,LAT,LONG', orderByFields='OA21CD',
                 resultOffset=offset, resultRecordCount=2000, f='geojson')
        with urllib.request.urlopen(cfg['url'] + '?' + urllib.parse.urlencode(q), timeout=120) as r:
            page = json.load(r)['features']
        if not page:
            break
        features += page
        offset += len(page)
    dest.write_text(json.dumps({'type': 'FeatureCollection', 'features': features}))
    print(dest, len(features), 'areas', flush=True)


def open_roads():
    cfg = SRC['open_roads']
    pat = re.compile(rf'(^|/){cfg["grid_square"]}_RoadLink\.(shp|shx|dbf|prj|cpg)$')
    members(cfg['url'], lambda infos: [i for i in infos if pat.search(i.filename)], out('openroads'))


def police():
    cfg = SRC['police']
    pat = re.compile(rf'(\d{{4}}-\d{{2}})/\1-({"|".join(cfg["forces"])})-street\.csv$')

    def wanted(infos):
        found = [(m.group(1), i) for i in infos if (m := pat.search(i.filename))]
        months = sorted({m for m, _ in found})[-cfg['months']:]
        print('police months', months[0], 'to', months[-1], len([1 for m, _ in found if m in months]), 'files', flush=True)
        return [i for m, i in found if m in months]

    members(cfg['url'], wanted, out('police'))


for step in sys.argv[1:]:
    globals()[step]()
    print('done', step, flush=True)
