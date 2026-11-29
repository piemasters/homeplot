"""E4: load borough by borough into a temporary `e4` schema, measuring after each.
Usage: python3 -I experiments/e4-db-size/load.py load|drop   (reads .env.local; prints no secrets)"""
import csv, glob, os, pathlib, shutil, subprocess, sys, urllib.parse

LIMIT_MB = 400  # §11.4 budget; loading stops before the next borough would pass it
env = {k: v.strip().strip('"\'') for k, v in (l.strip().split('=', 1) for l in open('.env.local') if '=' in l and not l.startswith('#'))}
u = urllib.parse.urlsplit(env['DIRECT_DATABASE_URL'])
pg = dict(os.environ, PGHOST=u.hostname, PGPORT=str(u.port), PGUSER=urllib.parse.unquote(u.username),
          PGPASSWORD=urllib.parse.unquote(u.password), PGDATABASE=u.path.lstrip('/'), PGSSLMODE='require')
PSQL = shutil.which('psql') or glob.glob('/opt/homebrew/Cellar/*/*/bin/psql')[0]
# The load order matters for foreign keys.
TABLES = ['output_areas', 'streets', 'street_output_areas', 'property_sales', 'crime_oa_month']
SEARCH = 'SET search_path = e4, extensions, public; SET statement_timeout = 0;\n'


def run(sql):
    r = subprocess.run([PSQL, '-XqAt', '-F', '\t', '-v', 'ON_ERROR_STOP=1'], env=pg, input=SEARCH + sql, capture_output=True, text=True, timeout=900)
    if r.returncode:
        sys.exit(r.stderr.replace(u.hostname, '<host>'))
    return [line.split('\t') for line in r.stdout.splitlines() if line]


def db_mb():
    return int(run('SELECT pg_database_size(current_database());')[0][0]) / 1e6


def sizes():
    return run("""SELECT c.relname, pg_relation_size(c.oid), pg_indexes_size(c.oid), pg_total_relation_size(c.oid), c.reltuples
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'e4' AND c.relkind = 'r' ORDER BY 4 DESC;""")


def load():
    if run("SELECT 1 FROM pg_namespace WHERE nspname = 'e4';"):
        sys.exit('schema e4 already exists; run drop first')
    had_postgis = bool(run("SELECT 1 FROM pg_extension WHERE extname = 'postgis';"))
    base = db_mb()
    print(f'before: database {base:.1f} MB, postgis installed: {had_postgis}')
    if not had_postgis:
        run('CREATE EXTENSION postgis WITH SCHEMA extensions;')
    run('CREATE SCHEMA e4;\n' + pathlib.Path('experiments/e4-db-size/schema.sql').read_text() + "\nINSERT INTO data_versions (sources) VALUES ('{}');")
    print(f'empty schema with postgis: database {db_mb():.1f} MB')
    previous, step = db_mb(), 0
    for n in range(1, 13):
        if previous + step * 1.2 > LIMIT_MB:
            print(f'stopping before borough {n}: it could pass {LIMIT_MB} MB')
            break
        script = 'BEGIN;\nCREATE TEMP TABLE new_oa (LIKE output_areas) ON COMMIT DROP;\n'
        for t in TABLES:
            for f in sorted(glob.glob(f'data/raw/e4/stage/{t}/n={n}/*.csv')):
                with open(f, newline='') as fh:
                    cols = ','.join(next(csv.reader(fh)))
                cols = cols.replace('oa_code,lsoa,msoa,lad,rgn,geom,centroid', 'oa_code,lsoa_code,msoa_code,lad_code,region_code,geom,pop_centroid')
                cols = cols.replace('id,price,d,postcode,type,new_build', 'transaction_id,price,transfer_date,postcode,property_type,new_build')
                if t == 'street_output_areas':
                    cols = 'street_id,oa_code,length_share'
                if t == 'streets':
                    cols = 'id,os_road_id,name,town,slug,geom,centroid'
                script += f"\\copy {t} ({cols}) FROM '{f}' WITH (FORMAT csv, HEADER true)\n"
        # Scores for the areas just loaded: placeholder values of realistic size.
        script += """INSERT INTO oa_metrics
          SELECT oa_code, 1, r(),r(),r(),r(),r(),r(), r(),r(),r(),r(),r(),r(), 40, 'lsoa', r(), 'B', 1, 0, false, 640,
            (SELECT jsonb_object_agg(k, jsonb_build_object('median', 525000, 'n', 14, 'level', 'lsoa')) FROM unnest(ARRAY['D','S','T','F']) k),
            (SELECT jsonb_object_agg('census_measure_' || i, round((random() * 100)::numeric, 1)) FROM generate_series(1, 30) i),
            ARRAY['great-high-street','green-and-leafy']
          FROM output_areas o, LATERAL (SELECT 1) x WHERE NOT EXISTS (SELECT 1 FROM oa_metrics m WHERE m.oa_code = o.oa_code);
          COMMIT;"""
        run("CREATE OR REPLACE FUNCTION e4.r() RETURNS real LANGUAGE sql VOLATILE AS 'SELECT (random() * 100)::real';")
        run(script)
        now = db_mb()
        step, previous = now - previous, now
        print(f'borough {n} loaded: database {now:.1f} MB (+{step:.1f})', flush=True)
    run('ANALYZE e4.output_areas; ANALYZE e4.oa_metrics; ANALYZE e4.streets; ANALYZE e4.street_output_areas; ANALYZE e4.property_sales; ANALYZE e4.crime_oa_month;')
    print('table\theap_bytes\tindex_bytes\ttotal_bytes\trows')
    for row in sizes():
        print('\t'.join(row))
    for row in run("""SELECT indexrelname, relname, pg_relation_size(indexrelid) FROM pg_stat_user_indexes WHERE schemaname = 'e4' ORDER BY 3 DESC;"""):
        print('index', *row, sep='\t')
    print(f'final database {db_mb():.1f} MB; before loading {base:.1f} MB')


def drop():
    run('DROP SCHEMA IF EXISTS e4 CASCADE;')
    # The load installs PostGIS if it's missing. Remove it again, so the first migration creates it.
    # Without CASCADE this fails safely if anything else has started using it.
    if not run("SELECT 1 FROM pg_namespace WHERE nspname = 'supabase_migrations';"):
        run('DROP EXTENSION IF EXISTS postgis;')
    print(f'schema e4 dropped: database {db_mb():.1f} MB')


{'load': load, 'drop': drop}[sys.argv[1]]()
