#!/bin/sh
# E5: INSPIRE GML for two councils -> GeoJSONSeq (with plot area) -> z16 tiles. Run from the repo root.
set -eu
D=data/raw/e5-inspire
rm -f $D/plots.geojsonl $D/plots.mbtiles $D/plots.pmtiles
for council in Croydon Sutton; do
  # Area is measured in British National Grid, before reprojecting. The schema download is skipped (it hangs).
  ogr2ogr --config GML_DOWNLOAD_SCHEMA NO -f GeoJSONSeq /vsistdout/ $D/$council/Land_Registry_Cadastral_Parcels.gml \
    -dialect SQLite -sql 'SELECT CAST(INSPIREID AS INTEGER) AS inspire_id, CAST(ROUND(ST_Area(GEOMETRY)) AS INTEGER) AS area_m2, GEOMETRY FROM PREDEFINED' \
    -s_srs EPSG:27700 -t_srs EPSG:4326 -lco COORDINATE_PRECISION=7 >> $D/plots.geojsonl
  echo "$council converted"
done
wc -l $D/plots.geojsonl
for out in mbtiles pmtiles; do
  # No size or feature limits and no polygon reduction, so the true size of every plot is measured.
  tippecanoe -q -f -o $D/plots.$out -l plots -Z16 -z16 --no-tile-size-limit --no-feature-limit --no-tiny-polygon-reduction $D/plots.geojsonl
done
ls -l $D/plots.*
