'use client';

import { reportClientFailure } from '@/lib/clientFailure';
import { useEffect } from 'react';
import Link from 'next/link';

function setMetaTag(name: string, content: string) {
  let tag = document.querySelector(`meta[name="${name}"]`);
  if (!tag) {
    tag = document.createElement('meta');
    tag.setAttribute('name', name);
    document.head.appendChild(tag);
  }
  tag.setAttribute('content', content);
}

/**
 * Route-segment error boundary. A failed upstream call or render crash now
 * lands on a recoverable "Try again" state instead of the framework's bare
 * crash page.
 */
export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
    document.title = 'Something went wrong | MovieDekho';
    setMetaTag(
      'description',
      'MovieDekho could not load this page just now. Try again or return to the homepage.'
    );
    setMetaTag('robots', 'noindex, nofollow');
    reportClientFailure('route_error');
  }, [error]);

  return (
    <main className="page page-body">
      <div className="empty-state" role="alert">
        <span className="empty-state-mark" aria-hidden="true">
          <svg viewBox="0 0 24 24" width={26} height={26} fill="currentColor" focusable="false">
            <path d="M12 2 1 21h22L12 2zm0 5 7.53 13H4.47L12 7zm-1 5v3h2v-3h-2zm0 4v2h2v-2h-2z" />
          </svg>
        </span>
        <h1 className="empty-state-title">This page could not load</h1>
        <p className="empty-state-text">
          MovieDekho could not reach its catalogue just now. Trying again usually resolves it.
        </p>
        <div className="search-idle-links">
          <button type="button" className="sort-pill" onClick={() => retry()}>
            Try again
          </button>
          <Link href="/" className="sort-pill">
            Go home
          </Link>
        </div>
      </div>
    </main>
  );
}
