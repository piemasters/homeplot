// Next 16 calls middleware "proxy". The product will rate-limit /api/* here.
import { NextResponse, type NextRequest } from 'next/server';
export function proxy(request: NextRequest) {
  if (request.headers.get('x-e7-block') === '1') return NextResponse.json({ error: 'blocked' }, { status: 429 });
  const response = NextResponse.next();
  response.headers.set('x-e7-proxy', 'ran');
  return response;
}
export const config = { matcher: '/api/:path*' };
