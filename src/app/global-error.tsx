'use client';

import { reportClientFailure } from '@/lib/clientFailure';
import { useEffect } from 'react';
import Link from 'next/link';

/**
 * Last-resort boundary for failures that escape the root layout itself. It
 * renders its own minimal shell because the global layout may not be mounted.
 */
export default function GlobalErrorPage({
  retry,
}: {
  retry: () => void;
}) {
  useEffect(() => {
    reportClientFailure('global_error');
  }, []);

  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>MovieDekho could not load | MovieDekho</title>
        <meta
          name="description"
          content="An unexpected error interrupted this MovieDekho page. Try again or return to the homepage."
        />
        <meta name="robots" content="noindex, nofollow" />
      </head>
      <body
        style={{
          margin: 0,
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: '#06070c',
          color: '#f7f7fb',
          fontFamily: 'system-ui, -apple-system, sans-serif',
          padding: '24px',
        }}
      >
        <main
          role="alert"
          style={{
            maxWidth: 460,
            background: '#121521',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 16,
            padding: 28,
            textAlign: 'center',
          }}
        >
          <h1 style={{ margin: '0 0 10px', fontSize: '1.4rem' }}>MovieDekho could not load</h1>
          <p style={{ margin: '0 0 18px', color: '#b7bcd0', lineHeight: 1.55 }}>
            An unexpected error interrupted this page. Try again, or go back to the homepage.
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              display: 'inline-block',
              padding: '10px 20px',
              borderRadius: 999,
              background: '#7c3aed',
              color: '#fff',
              textDecoration: 'none',
              fontWeight: 600,
              border: 0,
              cursor: 'pointer',
              marginRight: 10,
            }}
          >
            Try again
          </button>
          <Link
            href="/"
            style={{
              display: 'inline-block',
              padding: '10px 20px',
              borderRadius: 999,
              border: '1px solid rgba(255,255,255,0.2)',
              color: '#f7f7fb',
              textDecoration: 'none',
              fontWeight: 600,
            }}
          >
            Go home
          </Link>
        </main>
      </body>
    </html>
  );
}
