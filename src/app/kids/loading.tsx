import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';
import { CatalogueSkeleton } from '@/components/sites/nextmax/Skeletons';

export default function Loading() {
  return (
    <>
      <SiteHeader />
      <main>
        <CatalogueSkeleton cards={12} />
      </main>
      <SiteFooter />
    </>
  );
}
