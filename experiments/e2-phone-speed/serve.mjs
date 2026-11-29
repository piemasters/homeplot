// Serves only the files listed below, so it is safe to open to the home network.
// node experiments/e2-phone-speed/serve.mjs   (run from the repo root; stop with Ctrl+C)
import http from 'node:http';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const lib = 'experiments/e1-distance/node_modules';
const FILES = {
  '/': ['experiments/e2-phone-speed/index.html', 'text/html'],
  '/areas.pmtiles': ['data/raw/e2/areas.pmtiles', 'application/octet-stream'],
  '/maplibre-gl.mjs': [`${lib}/maplibre-gl/dist/maplibre-gl.mjs`, 'text/javascript'],
  '/maplibre-gl-shared.mjs': [`${lib}/maplibre-gl/dist/maplibre-gl-shared.mjs`, 'text/javascript'],
  '/maplibre-gl-worker.mjs': [`${lib}/maplibre-gl/dist/maplibre-gl-worker.mjs`, 'text/javascript'],
  '/maplibre-gl.css': [`${lib}/maplibre-gl/dist/maplibre-gl.css`, 'text/css'],
  '/pmtiles.js': [`${lib}/pmtiles/dist/pmtiles.js`, 'text/javascript'],
};

export function serve(port = 0, host = '127.0.0.1') {
  const server = http.createServer((req, res) => {
    if (req.method === 'POST' && req.url === '/result') {
      let body = '';
      req.on('data', (c) => { body += c; if (body.length > 20000) req.destroy(); });
      req.on('end', () => {
        try {
          fs.appendFileSync('data/raw/e2/results.jsonl', JSON.stringify(JSON.parse(body)) + '\n');
          console.log('result received');
          res.writeHead(204).end();
        } catch { res.writeHead(400).end(); }
      });
      return;
    }
    const entry = FILES[req.url.split('?')[0]];
    if (req.method !== 'GET' || !entry) return res.writeHead(404).end();
    const [file, type] = entry;
    const size = fs.statSync(file).size;
    const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes' };
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
    const start = range ? Number(range[1]) : 0;
    const end = range && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (range) headers['Content-Range'] = `bytes ${start}-${end}/${size}`;
    headers['Content-Length'] = end - start + 1;
    res.writeHead(range ? 206 : 200, headers);
    fs.createReadStream(file, { start, end }).pipe(res);
  });
  return new Promise((ok) => server.listen(port, host, () => ok(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await serve(8124, '0.0.0.0');
  console.log('listening on port 8124');
}
