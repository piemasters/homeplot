// A route that asks the host's CDN to cache it, by header.
export const dynamic = 'force-dynamic';
export function GET() {
  return Response.json({ at: Date.now() }, { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=60' } });
}
