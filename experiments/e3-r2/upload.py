"""E3: upload one .pmtiles file to the R2 bucket. Reads .env.local; prints no secrets."""
import pathlib, subprocess, sys

env = {k: v.strip().strip('"\'') for k, v in (l.strip().split('=', 1) for l in open('.env.local') if '=' in l and not l.startswith('#'))}
src, key = pathlib.Path(sys.argv[1]), sys.argv[2]
url = f"https://{env['R2_ACCOUNT_ID']}.r2.cloudflarestorage.com/{env['R2_BUCKET_NAME']}/{key}"
config = f'user = "{env["R2_ACCESS_KEY_ID"]}:{env["R2_SECRET_ACCESS_KEY"]}"\n'  # via stdin, not the process list
r = subprocess.run(['curl', '-sS', '-K', '-', '--aws-sigv4', 'aws:amz:auto:s3', '-H', 'x-amz-content-sha256: UNSIGNED-PAYLOAD',
                    '-H', 'Content-Type: application/vnd.pmtiles', '-T', str(src), '-w', '\n%{http_code}', url],
                   input=config, capture_output=True, text=True, timeout=300)
body, _, code = r.stdout.rpartition('\n')
print('upload', key, 'HTTP', code, body[:300], r.stderr[:200])
sys.exit(code != '200')
