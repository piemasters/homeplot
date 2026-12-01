import { clientAddress, secondsToWait, type Limiter } from '@app/shared';
import { NextResponse, type NextRequest } from 'next/server';
import { stage } from '@/lib/config';
import { upstashLimiter } from '@/lib/limiter';

// Runs before every API route (Next.js calls middleware "proxy"). A new route is covered automatically.
let limiter: Limiter | undefined;

export async function proxy(request: NextRequest) {
  if (!stage.rateLimitEnabled) return NextResponse.next();
  // Missing settings stop the request here, so a limit that was meant to be on is never silently off.
  limiter ??= upstashLimiter();
  // Signed-in users will be counted by their account instead, once sign-in exists.
  const wait = await secondsToWait(request.nextUrl.pathname, clientAddress(request.headers), limiter);
  if (wait === null) return NextResponse.next();
  return NextResponse.json({ error: 'too_many_requests' }, { status: 429, headers: { 'Retry-After': String(wait) } });
}

export const config = { matcher: '/api/:path*' };
