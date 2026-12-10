import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';
import { PageHeaderSkeleton } from '@/components/sites/nextmax/Skeletons';

export default function Loading() {
  return (
    <>
      <SiteHeader />
      <main className="page page-body">
        <PageHeaderSkeleton />
        <div className="skeleton-calendar" aria-hidden="true">
          {Array.from({ length: 8 }).map((_, index) => (
            <span key={index} className="skeleton skeleton-row" />
          ))}
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
