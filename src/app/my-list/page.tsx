import type { Metadata } from 'next';
import { MyListClient } from '@/components/sites/nextmax/MyListClient';
import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';

export const metadata: Metadata = {
  robots: { index: false, follow: true },
  title: 'My List',
  description: 'Your saved titles and resume points on MovieDekho.',
};

export default function MyListPage() {
  return (
    <>
      <SiteHeader />
      <main className="page page-body">
        <MyListClient />
      </main>
      <SiteFooter />
    </>
  );
}
