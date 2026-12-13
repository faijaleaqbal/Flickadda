'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { MOVIE_REFRESH_INTERVAL } from '@/lib/liveMovies';
import type { CatalogueSort, MediaItem } from '@/types/nextmax';
import { rankedPosterSources } from '@/lib/rankedPoster';
import { getCardDateLabel } from '@/lib/titleAvailability';
import { weightedRating } from '@/lib/ranking';
import {
  TV_RUNTIME_BUCKETS,
  buildCatalogueHref,
  type CatalogueFilterState,
  type FilterOptions,
} from '@/lib/catalogueFilters';
import { AvailabilityBadge } from './AvailabilityBadge';
import { EmptyState } from './EmptyState';
import { FilterBar } from './FilterBar';
import { MediaImage } from './MediaImage';
import { Pagination } from './Pagination';
import { TitleCardLink } from './TitleCardLink';
import { formatRatingLabel } from './ratingLabel';

export type CatalogueCategory = 'movie' | 'tv';

export type ListingSort = CatalogueSort | 'library';

export interface SortOption {
  value: ListingSort;
  label: string;
}

export interface PagedItems {
  items: MediaItem[];
  page: number;
  totalPages: number;
  totalItems: number | null;
}

const CATEGORY_META: Record<
  CatalogueCategory,
  {
    heading: string;
    intro: string;
    basePath: string;
    badge: string;
  }
> = {
  movie: {
    heading: 'Movies',
    intro: 'Browse films across the catalogue.',
    basePath: '/movies',
    badge: 'FILM',
  },
  tv: {
    heading: 'Shows',
    intro: 'Browse series across the catalogue.',
    basePath: '/shows',
    badge: 'SERIES',
  },
};

const PAGE_SIZE = 20;

function getBadgeLabel(item: MediaItem, forcedBadge?: string): string {
  if (forcedBadge) return forcedBadge;
  if (item.type === 'tv' && item.id === 111110) return 'LIVE ACTION';
  return item.type === 'tv' ? 'SERIES' : 'FILM';
}

export function PosterGridCard({
  item,
  badgeLabel,
  showWeighted = false,
  loading = 'lazy',
}: {
  item: MediaItem;
  badgeLabel?: string;
  showWeighted?: boolean;
  loading?: 'lazy' | 'eager';
}) {
  const badge = getBadgeLabel(item, badgeLabel);
  const ratingLabel = formatRatingLabel(item);
  const poster = rankedPosterSources(item.posterPath);
  const subParts = [
    badge,
    getCardDateLabel(item),
    ratingLabel,
    showWeighted && ratingLabel ? `Weighted ${weightedRating(item).toFixed(1)}` : null,
  ].filter(Boolean);

  return (
    <TitleCardLink
      item={item}
      className="poster"
      style={{ textAlign: 'left' }}
      title={item.title}
    >
      <div className="poster-media">
        <MediaImage
          src={poster.src}
          srcSet={poster.srcSet}
          sizes="(max-width: 640px) 42vw, 200px"
          alt={item.title}
          label={item.title}
          width={200}
          height={300}
          ratio="poster"
          loading={loading}
          showPlaceholder={false}
        />
        <span className="poster-badge">{badge}</span>
        <AvailabilityBadge item={item} className="availability-badge-card" />
      </div>
      <h2 className="poster-title">{item.title}</h2>
      <p className="poster-sub">{subParts.join(' · ')}</p>
    </TitleCardLink>
  );
}

const SORT_LABELS: Record<ListingSort, string> = {
  library: 'Full library',
  latest: 'Latest additions',
  popular: 'Popular',
  trending: 'Trending',
  top: 'Top rated',
};

const SORT_INTROS: Record<ListingSort, string> = {
  library: 'Browse the full title library, updated daily.',
  latest: 'Recent additions to the catalogue.',
  popular: 'Popular titles across the catalogue.',
  trending: 'Trending titles across the catalogue.',
  top: 'Top rated titles ranked by weighted rating and vote count.',
};

const INDEX_INTROS: Record<ListingSort, string> = {
  library: '',
  latest: '',
  popular: 'Full library: ranked by popularity and vote count.',
  trending:
    'Full library: ordered by current popularity. Daily trend deltas begin after the next snapshot.',
  top: 'Full library: Bayesian weighted rating, with 500+ votes for movies and 200+ for shows.',
};

export function CatalogueGridClient({
  category,
  sorts,
  activeSort,
  defaultSort,
  providerView,
  hasLive,
  paged,
  options,
  filters,
  languageDiscovery,
  indexBacked,
  rankedBasis,
}: {
  category: CatalogueCategory;
  sorts: SortOption[];
  activeSort: ListingSort;
  defaultSort: ListingSort;
  providerView: boolean;
  hasLive: boolean;
  paged: PagedItems;
  options: FilterOptions;
  filters: CatalogueFilterState;
  languageDiscovery?: Array<{ code: string; label: string; count: number }>;
  indexBacked: boolean;
  rankedBasis: 'delta' | 'popularity' | null;
}) {
  const meta = CATEGORY_META[category];
  const router = useRouter();
  const lastRefreshAt = useRef(0);

  useEffect(() => {
    if (!providerView) return;
    lastRefreshAt.current = Date.now();
    const refreshIfDue = () => {
      if (document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastRefreshAt.current < Math.min(MOVIE_REFRESH_INTERVAL, 60_000)) return;
      lastRefreshAt.current = now;
      router.refresh();
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        lastRefreshAt.current = Date.now();
        router.refresh();
      }
    }, MOVIE_REFRESH_INTERVAL);
    document.addEventListener('visibilitychange', refreshIfDue);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfDue);
    };
  }, [providerView, router]);

  const GridCard = PosterGridCard;

  const buildSortHref = (sort: ListingSort) =>
    buildCatalogueHref(meta.basePath, filters, 1, 1, sort !== defaultSort ? { sort } : {});

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">CATALOGUE</p>
          <h1>{meta.heading}</h1>
        </div>

        <div className="sorts" role="navigation" aria-label="Sort titles">
          {sorts.map((opt) => {
            const isActive = opt.value === activeSort;
            return (
              <Link
                key={opt.value}
                href={buildSortHref(opt.value)}
                className="sort-pill"
                data-active={isActive ? 'true' : undefined}
                aria-current={isActive ? 'page' : undefined}
              >
                {opt.label}
              </Link>
            );
          })}
        </div>
      </div>

      <p className="page-intro">
        <strong>{SORT_LABELS[activeSort]}</strong> —{' '}
        {indexBacked && activeSort === 'trending' && rankedBasis === 'delta'
          ? 'Full library: ranked by the daily change in popularity.'
          : indexBacked
            ? INDEX_INTROS[activeSort]
            : !providerView && (activeSort === 'library' || activeSort === 'latest')
              ? meta.intro
              : SORT_INTROS[activeSort]}
      </p>

      {languageDiscovery && languageDiscovery.length > 0 && (
        <section className="language-discovery" aria-labelledby="indian-cinema-title">
          <div className="language-discovery-head">
            <h2 id="indian-cinema-title">Indian cinema</h2>
            <span>Browse by original language</span>
          </div>
          <div className="language-discovery-links">
            {languageDiscovery.map((entry) => (
              <Link
                key={entry.code}
                href={`/movies?sort=popular&language=${entry.code}`}
                className="sort-pill"
              >
                {entry.label} <span>{entry.count}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <FilterBar
        basePath={meta.basePath}
        filters={filters}
        options={options}
        resultCount={paged.totalItems ?? paged.items.length}
        scopeLabel={
          providerView
            ? 'Full Library pages come from the provider feed. Choosing a filter (or Popular / Trending / Top Rated) searches the ranked full-library index.'
            : indexBacked
              ? `Full library · ${(paged.totalItems ?? 0).toLocaleString('en-US')} ranked titles`
              : undefined
        }
        runtimeBuckets={category === 'tv' ? TV_RUNTIME_BUCKETS : undefined}
        preserve={activeSort !== defaultSort ? { sort: activeSort } : {}}
      />

      {paged.items.length === 0 ? (
        <EmptyState
          title={providerView ? 'Provider library unavailable' : 'No titles match these filters'}
          description={
            providerView
              ? 'Please try again shortly.'
              : 'Try a different genre, year or language — or clear the filters to see the full catalogue.'
          }
          action={providerView ? undefined : { href: meta.basePath, label: 'Clear filters' }}
        />
      ) : (
        <div className="grid">
          {paged.items.map((item, index) => (
            <GridCard
              key={`${item.type}-${item.id}`}
              item={item}
              badgeLabel={meta.badge}
              showWeighted={activeSort === 'top' && !indexBacked}
              loading={index < 8 ? 'eager' : 'lazy'}
            />
          ))}
        </div>
      )}

      {(!providerView || hasLive) && (
        <Pagination
          basePath={meta.basePath}
          filters={filters}
          page={paged.page}
          totalPages={paged.totalPages}
          totalItems={paged.totalItems}
          pageSize={activeSort === 'latest' ? 10 : PAGE_SIZE}
          pageItemCount={paged.items.length}
          extra={activeSort !== defaultSort ? { sort: activeSort } : {}}
        />
      )}
    </>
  );
}
