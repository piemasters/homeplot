'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';

// A saved session shows as a cookie, so the label needs none of the sign-in code.
const SESSION_COOKIE = /(?:^|; )sb-[^=;]+-auth-token(?:\.\d+)?=/;
const subscribe = () => () => {};

export function AccountLink() {
  const signedIn = useSyncExternalStore(
    subscribe,
    () => SESSION_COOKIE.test(document.cookie),
    () => false,
  );
  return (
    <Link href="/sign-in" prefetch={false} className="inline-flex min-h-11 items-center text-sm font-bold text-primary underline">
      {signedIn ? 'Account' : 'Sign in'}
    </Link>
  );
}
