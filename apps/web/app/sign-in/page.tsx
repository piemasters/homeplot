import { brand } from '@app/shared';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SignIn } from '@/components/sign-in';
import { accounts, stage } from '@/lib/config';

export const metadata: Metadata = { title: `Sign in · ${brand.name}` };

export default function SignInPage() {
  const invite = stage.signupMode === 'invite';
  return (
    <main className="mx-auto max-w-md px-4 py-6 leading-relaxed">
      <Link href="/" className="inline-flex min-h-11 items-center font-bold text-primary underline">
        Back to the map
      </Link>
      <h1 className="mt-2 text-2xl font-extrabold">Sign in</h1>
      <p className="mt-2 mb-4">
        {invite ? 'Accounts are by invitation during the preview. You don’t need one to use the map.' : 'You don’t need an account to use the map.'}{' '}
        See how your details are used on the{' '}
        <Link href="/privacy" className="font-bold text-primary underline">
          privacy page
        </Link>
        .
      </p>
      {accounts.url && accounts.key ? <SignIn allowSignUp={!invite} /> : <p>Sign-in isn’t set up on this copy of the site.</p>}
    </main>
  );
}
