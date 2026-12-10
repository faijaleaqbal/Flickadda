import { SiteFooter, SiteHeader } from '@/components/sites/nextmax';

export default function Loading() {
  return (
    <>
      <SiteHeader />
      <main>
        <div className="watch-layout">
          <span className="skeleton skeleton-line skeleton-line-page-title" aria-hidden="true" />
          <span className="skeleton skeleton-player" aria-hidden="true" />
          <span className="skeleton skeleton-line" aria-hidden="true" />
          <span className="skeleton skeleton-line skeleton-line-short" aria-hidden="true" />
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
