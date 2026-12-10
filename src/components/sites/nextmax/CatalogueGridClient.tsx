'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { MOVIE_REFRESH_INTERVAL } from '@/lib/liveMovies';
import type { CatalogueSort, MediaItem } from '@/types/nextmax';
import { getCardDateLabel, getDisplayRating } from '@/lib/titleAvailability';
import { syncProfileCookies } from '@/lib/profileStorage';
import { weightedRating } from '@/lib/ranking';
import {
  TV_RUNTIME_BUCKETS,
  buildCatalogueHref,
  type CatalogueFilterState,
  type FilterOptions,
} from '@/lib/catalogueFilters';
import { useSavedTitle } from './useSavedTitle';
import { AvailabilityBadge } from './AvailabilityBadge';
import { EmptyState } from './EmptyState';
import { FilterBar } from './FilterBar';
import { MediaImage } from './MediaImage';
import { Pagination } from './Pagination';
import { TitleCardLink } from './TitleCardLink';
import { useProfile } from './ProfileProvider';

export type CatalogueCategory = 'movie' | 'tv' | 'anime';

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
  anime: {
    heading: 'Anime',
    intro: 'Browse anime films and series across the catalogue.',
    basePath: '/anime',
    badge: 'ANIME',
  },
};

const PAGE_SIZE = 20;

function getBadgeLabel(item: MediaItem, forcedBadge?: string): string {
  if (forcedBadge) return forcedBadge;
  if (item.isAnime) return 'ANIME';
  return item.type === 'tv' ? 'SERIES' : 'FILM';
}

export function PosterGridCard({
  item,
  badgeLabel,
  showWeighted = false,
}: {
  item: MediaItem;
  badgeLabel?: string;
  showWeighted?: boolean;
}) {
  const badge = getBadgeLabel(item, badgeLabel);
  const displayRating = getDisplayRating(item);
  const weighted = showWeighted && displayRating !== null ? weightedRating(item) : null;
  const dateLabel = getCardDateLabel(item);
  const ratingText =
    weighted !== null
      ? `Weighted ${weighted.toFixed(1)} (${displayRating!.toFixed(1)})`
      : displayRating !== null
        ? displayRating.toFixed(1)
        : null;
  const subParts = [
    badge,
    dateLabel || null,
    ratingText,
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
          src={item.posterPath}
          alt={item.title}
          label={item.title}
          width={200}
          height={300}
          ratio="poster"
        />
        <span className="poster-badge">{badge}</span>
        <AvailabilityBadge item={item} className="availability-badge-card" />
      </div>
      <h2 className="poster-title">{item.title}</h2>
      <p className="poster-sub">{subParts.join(' · ')}</p>
    </TitleCardLink>
  );
}

function LatestPoster({
  item,
  badgeLabel,
  showWeighted,
}: {
  item: MediaItem;
  badgeLabel: string;
  showWeighted?: boolean;
}) {
  const hasMetadata = Boolean(item.posterPath && item.rating !== null && item.year > 0);
  const card = useSavedTitle(item.type, item.id, hasMetadata);
  const matches = card && card.title.toLowerCase() === item.title.toLowerCase();
  const enriched = matches
    ? {
        ...item,
        posterPath: card.posterPath ?? item.posterPath,
        rating: card.rating ?? item.rating,
        year: card.year || item.year,
      }
    : item;
  return <PosterGridCard item={enriched} badgeLabel={badgeLabel} showWeighted={showWeighted} />;
}

const SORT_LABELS: Record<ListingSort, string> = {
  library: 'Full library',
  latest: 'Latest additions',
  popular: 'Popular',
  trending: 'Trending',
  top: 'Top rated',
};

const SORT_INTROS: Record<ListingSort, string> = {
  library: 'Browse the VidSrc title index, updated daily.',
  latest: 'Recent additions to the VidSrc catalogue.',
  popular: 'Popular titles across the catalogue.',
  trending: 'Trending titles, ranked deterministically from catalogue data.',
  top: 'Top rated titles ranked by a weighted rating with a vote-count threshold.',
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
  initialKidsMode,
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
  initialKidsMode: boolean;
}) {
  const { activeProfile, hydrated } = useProfile();
  const kidsOnly = hydrated ? Boolean(activeProfile.isKids) : initialKidsMode;
  const meta = CATEGORY_META[category];
  const router = useRouter();
  const lastRefreshAt = useRef(0);
  const refreshedMode = useRef<boolean | null>(null);

  useEffect(() => {
    if (!hydrated || kidsOnly === initialKidsMode) return;
    if (refreshedMode.current === kidsOnly) return;
    refreshedMode.current = kidsOnly;
    syncProfileCookies(activeProfile);
    router.refresh();
  }, [hydrated, kidsOnly, initialKidsMode, activeProfile, router]);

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

  const GridCard = providerView && activeSort === 'latest' ? LatestPoster : PosterGridCard;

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
        {!providerView && (activeSort === 'library' || activeSort === 'latest')
          ? meta.intro
          : SORT_INTROS[activeSort]}
      </p>

      {!providerView && (
        <FilterBar
          basePath={meta.basePath}
          filters={filters}
          options={options}
          resultCount={paged.totalItems ?? paged.items.length}
          runtimeBuckets={category === 'tv' ? TV_RUNTIME_BUCKETS : undefined}
          preserve={activeSort !== defaultSort ? { sort: activeSort } : {}}
        />
      )}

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
          {paged.items.map((item) => (
            <GridCard
              key={`${item.type}-${item.id}`}
              item={item}
              badgeLabel={meta.badge}
              showWeighted={activeSort === 'top'}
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
          pageSize={PAGE_SIZE}
          extra={activeSort !== defaultSort ? { sort: activeSort } : {}}
        />
      )}
    </>
  );
}

export function KidsCatalogueClient({
  paged,
  options,
  filters,
}: {
  paged: PagedItems;
  options: FilterOptions;
  filters: CatalogueFilterState;
}) {
  const basePath = '/kids';
  const movies = paged.items.filter((item) => item.type === 'movie');
  const shows = paged.items.filter((item) => item.type === 'tv');

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">FLICKADDA · KIDS</p>
          <h1>Kids</h1>
        </div>

        <Link href="/profiles" className="sort-pill">
          SWITCH PROFILE
        </Link>
      </div>

      <p className="page-intro">
        Showing a curated allowlist that also requires G/PG or TV-Y through
        TV-PG certification and family-safe genres. Unknown, unrated and
        non-allowlisted titles are excluded.
      </p>

      <FilterBar
        basePath={basePath}
        filters={filters}
        options={options}
        resultCount={paged.totalItems ?? paged.items.length}
      />

      {paged.items.length === 0 && (
        <EmptyState
          title="No Kids titles match these filters"
          description="Clear the filters to see every family title in the catalogue."
          action={{ href: basePath, label: 'Clear filters' }}
        />
      )}

      {movies.length > 0 && (
        <section aria-labelledby="kids-movies-heading" className="kids-section">
          <h2 id="kids-movies-heading">Movies</h2>
          <div className="grid">
            {movies.map((item) => (
              <PosterGridCard key={`movie-${item.id}`} item={item} badgeLabel="FILM" />
            ))}
          </div>
        </section>
      )}

      {shows.length > 0 && (
        <section aria-labelledby="kids-shows-heading" className="kids-section">
          <h2 id="kids-shows-heading">Shows</h2>
          <div className="grid">
            {shows.map((item) => (
              <PosterGridCard key={`tv-${item.id}`} item={item} badgeLabel="SERIES" />
            ))}
          </div>
        </section>
      )}

      <Pagination
        basePath={basePath}
        filters={filters}
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={PAGE_SIZE}
      />
    </>
  );
}
