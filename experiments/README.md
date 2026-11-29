# Experiments (phase 0b)

Throwaway code that answers the §12.3 questions. Results are recorded in [PROGRESS.md](../PROGRESS.md). Nothing here is used by the product, and downloads go in the git-ignored `data/raw/`.

Run commands from the repo root.

## E1: distance filter on area shapes

Needs in `data/raw/e1-oa/`:
- `oa.geojson`: ONS Output Areas (December 2021), generalised clipped, from the Open Geography Portal service `OA_2021_EW_BGC_V2_RUC`, with `OA21CD`, `LAT` and `LONG`, for the box `-0.35,51.27,0.05,51.46` (7,168 areas). Source: Office for National Statistics, Open Government Licence v3.0.
- `oa.pmtiles`, built with:
  `tippecanoe -f -o data/raw/e1-oa/oa.pmtiles -l oa -Z8 -z14 --no-tile-size-limit --no-feature-limit --no-tiny-polygon-reduction data/raw/e1-oa/oa.geojson`

```sh
duckdb < experiments/e1-distance/truth.sql
cd experiments/e1-distance && npm install && npx playwright install chromium && node run.mjs
```

To try it by hand, run this and open <http://127.0.0.1:8123/experiments/e1-distance/index.html>:

```sh
node -e "import('./experiments/e1-distance/serve.mjs').then(m => m.serve(process.cwd(), 8123))"
```

## E6: Ofsted report-card data

Needs in `data/raw/e6-ofsted/`:
- `latest.csv`: Ofsted "State-funded school inspections and outcomes: management information", latest inspections as at 31 October 2026 (from GOV.UK)
- `gias.csv`: Get Information About Schools, all establishment data, 29 November 2026

```sh
python3 -I experiments/e6-ofsted/coverage.py data/raw/e6-ofsted
```

## E3: map files read from R2

Needs `.env.local` (R2 values), E1's `oa.pmtiles` and E1's installed packages. The bucket's CORS list must allow `http://localhost:3000`, and port 3000 must be free.

```sh
python3 -I experiments/e3-r2/upload.py data/raw/e1-oa/oa.pmtiles experiments/e3/oa.pmtiles
R2_TEST_URL=<tiles base URL>/experiments/e3/oa.pmtiles node experiments/e3-r2/run.mjs
```

## E4: database size

Downloads about 2.5 GB into `data/raw/e4/` (inputs and licence in [sources.json](e4-db-size/sources.json)). `load.py` works in a temporary `e4` schema through `DIRECT_DATABASE_URL`, stops before passing 400 MB, and `drop` removes it all. Don't run it once the project holds real data without checking the free space first.

```sh
python3 -I experiments/e4-db-size/fetch.py price_paid onspd boundaries open_roads police
unzip -o -j data/raw/e4/onspd/onspd.zip Data/ONSPD_AUG_2026_UK.csv -d data/raw/e4/onspd
duckdb data/raw/e4/e4.duckdb < experiments/e4-db-size/prepare.sql
python3 -I experiments/e4-db-size/load.py load
python3 -I experiments/e4-db-size/load.py drop
```
