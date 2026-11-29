# E7: Next.js on Netlify free

A throwaway app with the features the product relies on: a server route, cached routes and a page, `proxy.ts` (Next.js middleware), and a map page that reads a file from R2 (finishes E3).

## Run locally

Needs E1's `oa.pmtiles` uploaded to R2 (E3) and E1's packages for the browser check.

```sh
cd experiments/e7-netlify
npm install
NEXT_PUBLIC_TILES_BASE_URL=<tiles base URL> npm run build && npm start
node check.mjs http://localhost:3000
```

`/api/cdn` relies on a CDN, so that one check fails locally.

## Deploy

Netlify site settings:

- Base directory: `experiments/e7-netlify`
- Build command and publish directory: from `netlify.toml`
- Environment variable: `NEXT_PUBLIC_TILES_BASE_URL`. No secrets.
- The site's address must be in the R2 bucket's CORS list.

Then run `node check.mjs <site address>`.
