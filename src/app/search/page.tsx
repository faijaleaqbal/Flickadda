import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';
import { SearchClient } from '@/components/sites/nextmax/SearchClient';

export const metadata: Metadata = {
  robots: { index: false, follow: true },
  title: 'Search',
};

export default function SearchPage() {
  return (
    <>
      <SiteHeader />
      <main className="page page-body">
        <Suspense fallback={null}>
          <SearchClient />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
