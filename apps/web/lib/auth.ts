'use client';

import { accounts } from '@/lib/config';
import { reportError } from '@/lib/errors';

// Sign-in is a six-digit code sent by email, with no passwords (§9.5). The Supabase code is downloaded
// only when it's needed, so the map page doesn't carry it.
async function auth() {
  const { createBrowserClient } = await import('@supabase/ssr');
  return createBrowserClient(accounts.url, accounts.key).auth;
}

export interface Account {
  id: string;
  email: string;
}

export type Outcome = 'ok' | 'wrong_code' | 'wait' | 'failed';

interface Failure {
  code?: string | undefined;
  status?: number | undefined;
}

// Only the error's code is reported: its message could contain the email address.
function failed(step: string, error: Failure): Outcome {
  if (error.status === 429) return 'wait';
  reportError(new Error(`sign-in ${step} failed: ${error.code ?? error.status ?? 'unknown'}`));
  return 'failed';
}

export async function sendCode(email: string, allowSignUp: boolean): Promise<Outcome> {
  const { error } = await (await auth()).signInWithOtp({ email, options: { shouldCreateUser: allowSignUp } });
  if (!error) return 'ok';
  // An address that hasn't been invited gets the same answer as one that has, so nobody can find out who has.
  if (error.code === 'otp_disabled' || error.code === 'signup_disabled') return 'ok';
  return failed('code request', error);
}

export async function checkCode(email: string, token: string): Promise<{ outcome: Outcome; account?: Account }> {
  const { data, error } = await (await auth()).verifyOtp({ email, token, type: 'email' });
  if (error?.code === 'otp_expired') return { outcome: 'wrong_code' };
  if (error || !data.user) return { outcome: failed('code check', error ?? {}) };
  return { outcome: 'ok', account: { id: data.user.id, email: data.user.email ?? email } };
}

/** Who is signed in on this device, if anyone. For display only: the server checks for itself. */
export async function currentAccount(): Promise<Account | null> {
  const { data } = await (await auth()).getSession();
  const user = data.session?.user;
  return user ? { id: user.id, email: user.email ?? '' } : null;
}

/** Signs out this device only. */
export async function signOut() {
  const { error } = await (await auth()).signOut({ scope: 'local' });
  if (error) failed('sign-out', error);
}
