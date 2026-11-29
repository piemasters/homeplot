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
