import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/sites/nextmax/SiteFooter';
import { SiteHeader } from '@/components/sites/nextmax/SiteHeader';

export const metadata: Metadata = {
  title: { absolute: 'Page Not Found | MovieDekho' },
  description: 'The page you requested could not be found in the MovieDekho catalogue.',
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <>
      <SiteHeader suppressActiveNav />
      <main className="page page-body">
        <div className="empty-state" role="status">
          <span className="empty-state-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width={26} height={26} fill="currentColor" focusable="false">
              <path d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 2v2h2V7zm12 0v2h2V7zM5 11v2h2v-2zm12 0v2h2v-2zM5 15v2h2v-2zm12 0v2h2v-2z" />
            </svg>
          </span>
          <h1 className="empty-state-title">Page not found</h1>
          <p className="empty-state-text">The page you requested is not in the catalogue.</p>
          <div className="search-idle-links">
            <Link href="/movies" className="sort-pill">Browse movies</Link>
            <Link href="/shows" className="sort-pill">Browse shows</Link>
            <Link href="/search" className="sort-pill">Search</Link>
          </div>
          <Link href="/" className="sort-pill empty-state-action">
            Go home
          </Link>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
