// Import the pieces directly instead of via the `nextmax` barrel: the barrel
// re-exports every client component, which drags catalogue/rail bundles into
// this fallback and therefore into every route's first load (including /login).
import { SiteFooter } from '@/components/sites/nextmax/SiteFooter';
import { SiteHeader } from '@/components/sites/nextmax/SiteHeader';
import { HomeSkeleton } from '@/components/sites/nextmax/Skeletons';

export default function Loading() {
  return (
    <>
      <SiteHeader />
      <main className="home-discovery-page"><HomeSkeleton /></main>
      <SiteFooter />
    </>
  );
}
