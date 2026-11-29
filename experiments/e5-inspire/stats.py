"""E5: tile sizes, and whether every plot survived tiling. Usage: python3 -I stats.py data/raw/e5-inspire"""
import gzip, json, sqlite3, subprocess, sys

d = sys.argv[1]
rows = sqlite3.connect(f'{d}/plots.mbtiles').execute('SELECT zoom_level, tile_column, tile_row, tile_data FROM tiles').fetchall()
for label, sizes in (('compressed', [len(r[3]) for r in rows]), ('uncompressed', [len(gzip.decompress(r[3])) for r in rows])):
    s = sorted(sizes)
    print(f'{label}: tiles {len(s)}, median {s[len(s) // 2] / 1000:.1f} KB, 99th {s[int(len(s) * 0.99)] / 1000:.1f} KB, '
          f'max {s[-1] / 1000:.1f} KB, total {sum(s) / 1e6:.1f} MB')

ids, areas, duplicates = set(), [], 0
for line in open(f'{d}/plots.geojsonl'):
    p = json.loads(line)['properties']
    duplicates += p['inspire_id'] in ids
    ids.add(p['inspire_id'])
    areas.append(p['area_m2'])
areas.sort()
tiled = set()
proc = subprocess.Popen(['tippecanoe-decode', '-c', f'{d}/plots.mbtiles'], stdout=subprocess.PIPE, text=True)
for line in proc.stdout:
    i = line.find('"inspire_id": ')
    if i >= 0:
        tiled.add(int(line[i + 14:].split(',')[0].split(' ')[0].rstrip('}')))
print(f'plots {len(areas)}, distinct ids {len(ids)}, repeated ids {duplicates}, missing from tiles {len(ids - tiled)}')
print(f'area m2: smallest {areas[0]}, median {areas[len(areas) // 2]}, largest {areas[-1]}; under 1 m2: {sum(a < 1 for a in areas)}')
