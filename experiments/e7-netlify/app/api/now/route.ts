// A server route that must run on every request.
export const dynamic = 'force-dynamic';
export function GET() {
  return Response.json({ at: Date.now(), region: process.env.AWS_REGION ?? null }, { headers: { 'Cache-Control': 'no-store' } });
}
