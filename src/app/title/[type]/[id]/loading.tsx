import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';
import { DetailSkeleton } from '@/components/sites/nextmax/Skeletons';

export default function Loading() {
  return (
    <>
      <SiteHeader />
      <main>
        <DetailSkeleton />
      </main>
      <SiteFooter />
    </>
  );
}
