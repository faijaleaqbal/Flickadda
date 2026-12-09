import type { Metadata } from 'next';
import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';
import { KidsCatalogueClient } from '@/components/sites/nextmax/CatalogueGridClient';

export const metadata: Metadata = {
  title: 'Kids',
};

export default function KidsPage() {
  return (
    <>
      <SiteHeader />
      <main className="page page-body">
        <KidsCatalogueClient />
      </main>
      <SiteFooter />
    </>
  );
}
