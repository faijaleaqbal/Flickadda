import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';
import { GridSkeleton, PageHeaderSkeleton } from '@/components/sites/nextmax/Skeletons';

export default function Loading() {
  return (
    <>
      <SiteHeader />
      <main className="page page-body">
        <PageHeaderSkeleton />
        <GridSkeleton cards={6} />
      </main>
      <SiteFooter />
    </>
  );
}
