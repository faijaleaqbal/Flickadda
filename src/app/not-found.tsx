import Link from 'next/link';
import { EmptyState } from '@/components/sites/nextmax/EmptyState';
import { SiteFooter } from '@/components/sites/nextmax/SiteFooter';
import { SiteHeader } from '@/components/sites/nextmax/SiteHeader';

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="page page-body">
        <h1 className="visually-hidden">Page not found</h1>
        <EmptyState
          title="Page not found"
          description="The page you requested is not in the catalogue."
          action={{ href: '/', label: 'Go home' }}
        >
          <div className="search-idle-links">
            <Link href="/movies" className="sort-pill">Browse movies</Link>
            <Link href="/shows" className="sort-pill">Browse shows</Link>
            <Link href="/search" className="sort-pill">Search</Link>
          </div>
        </EmptyState>
      </main>
      <SiteFooter />
    </>
  );
}
