'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { identify, endIdentity, track } from '@/lib/analytics';
import { checkCode, currentAccount, sendCode, signOut, type Account, type Outcome } from '@/lib/auth';
import { reportError } from '@/lib/errors';

type Step = { name: 'checking' } | { name: 'email' } | { name: 'code'; email: string } | { name: 'signed_in'; account: Account };

const PROBLEMS: Record<Exclude<Outcome, 'ok'>, string> = {
  wrong_code: 'That code didn’t work. Check it, or ask for a new one.',
  wait: 'Too many tries. Wait a minute, then try again.',
  failed: 'Something went wrong. Check your connection and try again.',
};

const field = 'min-h-12 w-full rounded-2xl border border-muted-foreground bg-white px-4 text-base';

export function SignIn({ allowSignUp }: { allowSignUp: boolean }) {
  const [step, setStep] = useState<Step>({ name: 'checking' });
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    currentAccount()
      .then((account) => {
        setStep(account ? { name: 'signed_in', account } : { name: 'email' });
        if (account) void identify(account.id);
      })
      .catch((error: unknown) => {
        reportError(error);
        setStep({ name: 'email' });
      });
  }, []);

  /** Runs one request at a time, and shows what went wrong. */
  const attempt = async (action: () => Promise<void>) => {
    setBusy(true);
    setProblem('');
    try {
      await action();
    } catch (error) {
      reportError(error);
      setProblem(PROBLEMS.failed);
    } finally {
      setBusy(false);
    }
  };

  const submit = (handle: (value: string) => Promise<void>) => (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get('value')).trim();
    void attempt(() => handle(value));
  };

  const requestCode = submit(async (email) => {
    const outcome = await sendCode(email, allowSignUp);
    if (outcome === 'ok') setStep({ name: 'code', email });
    else setProblem(PROBLEMS[outcome]);
  });

  const enterCode = (email: string) =>
    submit(async (code) => {
      const { outcome, account } = await checkCode(email, code.replace(/\s/g, ''));
      if (!account) return setProblem(PROBLEMS[outcome === 'ok' ? 'failed' : outcome]);
      setStep({ name: 'signed_in', account });
      await identify(account.id);
      await track('signed_in', { method: 'email_code' });
    });

  const problemNote = problem && (
    <p role="alert" className="font-bold text-danger">
      {problem}
    </p>
  );

  if (step.name === 'checking') return <p role="status">Checking…</p>;

  if (step.name === 'signed_in') {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="status">
          Signed in as <strong>{step.account.email}</strong>.
        </p>
        {problemNote}
        <Button
          disabled={busy}
          variant="soft"
          onClick={() =>
            void attempt(async () => {
              await signOut();
              await endIdentity();
              setStep({ name: 'email' });
            })
          }
        >
          Sign out
        </Button>
      </div>
    );
  }

  if (step.name === 'code') {
    return (
      <form key="code" onSubmit={enterCode(step.email)} className="flex flex-col items-start gap-3">
        <p role="status">
          {allowSignUp ? 'We’ve sent' : 'If that address has been invited, we’ve sent'} a 6-digit code to <strong>{step.email}</strong>.
          It can take a minute to arrive.
        </p>
        <label className="w-full font-bold">
          Code
          <input name="value" required autoFocus inputMode="numeric" autoComplete="one-time-code" pattern="\s*(\d\s*){6}" maxLength={12} className={`${field} mt-1 tracking-widest`} />
        </label>
        {problemNote}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            Sign in
          </Button>
          <Button
            variant="soft"
            onClick={() => {
              setProblem('');
              setStep({ name: 'email' });
            }}
          >
            Start again
          </Button>
        </div>
      </form>
    );
  }

  return (
    <form key="email" onSubmit={requestCode} className="flex flex-col items-start gap-3">
      <label className="w-full font-bold">
        Email address
        <input name="value" type="email" required autoComplete="email" className={`${field} mt-1`} />
      </label>
      {problemNote}
      <Button type="submit" disabled={busy}>
        Email me a code
      </Button>
    </form>
  );
}
