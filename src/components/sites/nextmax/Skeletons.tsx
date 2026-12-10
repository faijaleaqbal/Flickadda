/**
 * Loading placeholders. Deliberately plain (no client hooks) so they can be
 * used as route-level `loading.tsx` fallbacks and inside Suspense boundaries.
 */

export function PosterSkeleton() {
  return (
    <div className="skeleton-card" aria-hidden="true">
      <span className="skeleton skeleton-poster" />
      <span className="skeleton skeleton-line skeleton-line-title" />
      <span className="skeleton skeleton-line skeleton-line-meta" />
    </div>
  );
}

export function RailSkeleton({ cards = 7, title = true }: { cards?: number; title?: boolean }) {
  return (
    <section className="watch-shelf skeleton-shelf" aria-hidden="true">
      {title && (
        <div className="watch-shelf-head">
          <span className="skeleton skeleton-line skeleton-line-heading" />
          <span className="skeleton skeleton-line skeleton-line-link" />
        </div>
      )}
      <div className="skeleton-rail">
        {Array.from({ length: cards }).map((_, index) => (
          <PosterSkeleton key={index} />
        ))}
      </div>
    </section>
  );
}

export function GridSkeleton({ cards = 12 }: { cards?: number }) {
  return (
    <div className="grid skeleton-grid" aria-busy="true" aria-label="Loading titles">
      {Array.from({ length: cards }).map((_, index) => (
        <PosterSkeleton key={index} />
      ))}
    </div>
  );
}

export function PageHeaderSkeleton() {
  return (
    <div className="skeleton-page-head" aria-hidden="true">
      <span className="skeleton skeleton-line skeleton-line-eyebrow" />
      <span className="skeleton skeleton-line skeleton-line-page-title" />
      <span className="skeleton skeleton-line skeleton-line-intro" />
    </div>
  );
}

export function CatalogueSkeleton({ cards = 12 }: { cards?: number }) {
  return (
    <div className="page page-body" aria-busy="true" aria-label="Loading catalogue">
      <PageHeaderSkeleton />
      <GridSkeleton cards={cards} />
    </div>
  );
}

export function SearchSkeleton() {
  return (
    <div className="search-skeleton" aria-busy="true" aria-label="Loading search">
      <PageHeaderSkeleton />
      <span className="skeleton skeleton-line skeleton-line-search" aria-hidden="true" />
      <GridSkeleton cards={8} />
    </div>
  );
}

export function DetailSkeleton() {
  return (
    <div className="detail-skeleton" aria-busy="true" aria-label="Loading title">
      <span className="skeleton skeleton-backdrop" aria-hidden="true" />
      <div className="detail-skeleton-body" aria-hidden="true">
        <span className="skeleton skeleton-poster skeleton-poster-lg" />
        <div className="detail-skeleton-copy">
          <span className="skeleton skeleton-line skeleton-line-page-title" />
          <span className="skeleton skeleton-line skeleton-line-meta" />
          <span className="skeleton skeleton-line" />
          <span className="skeleton skeleton-line" />
          <span className="skeleton skeleton-line skeleton-line-short" />
          <div className="detail-skeleton-facts">
            {Array.from({ length: 6 }).map((_, index) => (
              <span key={index} className="skeleton skeleton-fact" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function HomeSkeleton() {
  return (
    <>
      <span className="skeleton skeleton-hero" aria-hidden="true" />
      <RailSkeleton />
      <RailSkeleton />
    </>
  );
}
