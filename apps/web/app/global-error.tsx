'use client';

import { useEffect } from 'react';
import { reportError } from '@/lib/errors';
import './globals.css';

// Shown only if the page frame itself fails.
export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => reportError(error), [error]);
  return (
    <html lang="en-GB">
      <body>
        <main role="alert" style={{ padding: 24, textAlign: 'center' }}>
          <h1>Something went wrong</h1>
          <button type="button" onClick={reset} style={{ minHeight: 44, padding: '0 20px' }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
