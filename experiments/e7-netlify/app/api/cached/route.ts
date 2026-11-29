// A route cached by Next.js and rebuilt at most every 30 seconds.
export const dynamic = 'force-static';
export const revalidate = 30;
export function GET() {
  return Response.json({ at: Date.now() });
}
