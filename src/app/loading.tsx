import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';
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
