import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';
import { SearchSkeleton } from '@/components/sites/nextmax/Skeletons';

export default function Loading() {
  return (
    <>
      <SiteHeader />
      <main className="page page-body">
        <SearchSkeleton />
      </main>
      <SiteFooter />
    </>
  );
}
