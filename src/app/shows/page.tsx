import type { Metadata } from 'next';
import { Suspense } from 'react';
import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';
import { CatalogueGridClient } from '@/components/sites/nextmax/CatalogueGridClient';

export const metadata: Metadata = {
  title: 'Shows',
};

export default function ShowsPage() {
  return (
    <>
      <SiteHeader />
      <main className="page page-body">
        <Suspense fallback={null}>
          <CatalogueGridClient category="tv" />
        </Suspense>
      </main>
      <SiteFooter />
    </>
  );
}
