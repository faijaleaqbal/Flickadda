import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';
import { CatalogueGridClient } from '@/components/sites/nextmax/CatalogueGridClient';

export const metadata: Metadata = {
  title: 'Movies',
};

export default function MoviesPage() {
  return (
    <>
      <SiteHeader />
      <main className="page page-body">
        <Suspense fallback={null}>
          <CatalogueGridClient category="movie" />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
