import { privateMetadata } from '@/lib/seo';
import { MyListClient } from '@/components/sites/nextmax/MyListClient';
import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';

export const metadata = privateMetadata(
  '/my-list',
  'My List | MovieDekho',
  'Your saved titles and resume points on MovieDekho.'
);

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
