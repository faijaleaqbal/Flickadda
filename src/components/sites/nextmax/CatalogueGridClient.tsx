'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getCataloguePage, getKidsCatalogue, getMediaItem } from '@/data/catalog';
import type { CatalogueSort, MediaItem } from '@/types/nextmax';
import { MOVIE_REFRESH_INTERVAL, type LiveMoviePage } from '@/lib/liveMovies';
import { getDisplayRating, isUpcomingItem } from '@/lib/titleAvailability';
import {
  buildCatalogueHref,
  collectFilterOptions,
  filterItems,
  hasActiveFilters,
  paginate,
  type CatalogueFilterState,
} from '@/lib/catalogueFilters';
import { AvailabilityBadge } from './AvailabilityBadge';
import { EmptyState } from './EmptyState';
import { FilterBar } from './FilterBar';
import { MediaImage } from './MediaImage';
import { Pagination } from './Pagination';
import { GridSkeleton } from './Skeletons';
import { TitleCardLink } from './TitleCardLink';
import { useProfile } from './ProfileProvider';

export type CatalogueCategory = 'movie' | 'tv' | 'anime';

type ListingSort = CatalogueSort | 'latest';

interface SortOption {
  value: ListingSort;
  label: string;
}

const CATEGORY_CONFIG: Record<
  CatalogueCategory,
  {
    heading: string;
    intro: string;
    basePath: string;
    badge: string;
    sorts: SortOption[];
  }
> = {
  movie: {
    heading: 'MOVIES',
    intro: 'Recently added to the catalogue. Playback can vary by title and region.',
    basePath: '/movies',
    badge: 'FILM',
    sorts: [
      { value: 'latest', label: 'LATEST ADDED' },
      { value: 'popular', label: 'POPULAR' },
      { value: 'trending', label: 'TRENDING' },
      { value: 'top', label: 'TOP RATED' },
    ],
  },
  tv: {
    heading: 'SHOWS',
    intro: 'Popular, trending and top rated series from the TMDB catalog.',
    basePath: '/shows',
    badge: 'SERIES',
    sorts: [
      { value: 'popular', label: 'POPULAR' },
      { value: 'trending', label: 'TRENDING' },
      { value: 'top', label: 'TOP RATED' },
    ],
  },
  anime: {
    heading: 'ANIME',
    intro:
      'Japanese animation and anime films classified with the shared catalogue helper. Anime series are excluded from general TV listings.',
    basePath: '/anime',
    badge: 'ANIME',
    sorts: [
      { value: 'popular', label: 'POPULAR' },
      { value: 'top', label: 'TOP RATED' },
    ],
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
}: {
  item: MediaItem;
  badgeLabel?: string;
}) {
  const badge = getBadgeLabel(item, badgeLabel);
  const displayRating = getDisplayRating(item);
  const upcoming = isUpcomingItem(item);
  const subParts = [
    badge,
    item.year ? String(item.year) : null,
    upcoming ? 'Upcoming' : displayRating !== null ? displayRating.toFixed(1) : null,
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
        />
        <span className="poster-badge">{badge}</span>
        <AvailabilityBadge item={item} className="availability-badge-card" />
      </div>
      <h2 className="poster-title">{item.title}</h2>
      <p className="poster-sub">{subParts.join(' · ')}</p>
    </TitleCardLink>
  );
}

export function useLatestMovies(enabled: boolean, page: number) {
  const [entry, setEntry] = useState<{ page: number; result: LiveMoviePage | null; failed: boolean } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let inFlight = false;
    let lastAttempt = 0;

    async function load() {
      if (inFlight || document.visibilityState === 'hidden') return;
      inFlight = true;
      lastAttempt = Date.now();
      try {
        const response = await fetch(`/api/movies/latest?page=${page}`, {
          cache: 'no-store', signal: controller.signal,
        });
        if (!response.ok) throw new Error('No live catalogue');
        const result = await response.json() as LiveMoviePage;
        if (result.page !== page || page > result.totalPages || !Array.isArray(result.items)) {
          throw new Error('Invalid catalogue response');
        }
        if (!controller.signal.aborted) setEntry({ page, result, failed: false });
      } catch {
        if (!controller.signal.aborted) {
          setEntry((previous) => ({ page, result: previous?.page === page ? previous.result : null, failed: true }));
        }
      } finally {
        inFlight = false;
      }
    }

    const onVisibility = () => {
      if (Date.now() - lastAttempt >= MOVIE_REFRESH_INTERVAL) void load();
    };
    void load();
    const timer = window.setInterval(load, MOVIE_REFRESH_INTERVAL);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, page]);

  return enabled && entry?.page === page ? entry : { result: null, failed: false };
}

export function CatalogueGridClient({
  category,
  rawSort,
  requestedPage,
  initialLive,
  filters,
}: {
  category: CatalogueCategory;
  rawSort?: string;
  requestedPage: number;
  initialLive: LiveMoviePage | null;
  filters: CatalogueFilterState;
}) {
  const { activeProfile, hydrated } = useProfile();
  const kidsOnly = Boolean(activeProfile.isKids);
  const config = CATEGORY_CONFIG[category];
  const sorts = kidsOnly ? config.sorts.filter(({ value }) => value !== 'latest') : config.sorts;
  const defaultSort = category === 'movie' && !kidsOnly ? 'latest' : 'popular';
  const activeSort = sorts.find(({ value }) => value === rawSort)?.value ?? defaultSort;
  const filtered = hasActiveFilters(filters);
  const useLive = activeSort === 'latest' && hydrated && !kidsOnly && !filtered;
  const { result: refreshed, failed } = useLatestMovies(useLive, requestedPage);
  const live = activeSort === 'latest' && !filtered ? refreshed ?? initialLive : null;

  // The whole (sorted) category pool, so filters narrow every page — not just
  // the 20 rows the server happened to send.
  const pool = filterItems(
    getCataloguePage({
      category,
      sort: activeSort === 'latest' ? 'popular' : activeSort,
      page: 1,
      pageSize: 5000,
      kidsOnly,
    }).items,
    filters
  );
  const options = collectFilterOptions(pool);
  const paged = paginate(pool, requestedPage, PAGE_SIZE);
  const result = live
    ? { ...live, totalItems: null as number | null }
    : { items: paged.items, page: paged.page, totalPages: paged.totalPages, totalItems: paged.totalItems };

  const waitingForLive = useLive && !live && !failed;

  const buildSortHref = (sort: ListingSort) =>
    buildCatalogueHref(config.basePath, filters, 1, 1, sort !== defaultSort ? { sort } : {});

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">CATALOGUE</p>
          <h1>{activeSort === 'latest' && !filtered ? 'Latest added movies' : config.heading}</h1>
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

      <p className="page-intro">{config.intro}</p>

      <FilterBar
        basePath={config.basePath}
        filters={filters}
        options={options}
        resultCount={paged.totalItems}
        preserve={activeSort !== defaultSort ? { sort: activeSort } : {}}
      />

      {activeSort === 'latest' && !filtered && (
        <p className="page-meta" role="status">
          {live
            ? failed
              ? 'Showing the last successful live listing.'
              : 'Latest added · VidSrc catalogue · checks every 5 minutes while visible.'
            : 'Live catalogue unavailable. Showing saved movies.'}
          {live && <span>Listings do not guarantee playback.</span>}
        </p>
      )}

      {waitingForLive ? (
        <GridSkeleton cards={12} />
      ) : result.items.length === 0 ? (
        <EmptyState
          title="No titles match these filters"
          description="Try a different genre, year or language — or clear the filters to see the full catalogue."
          action={{ href: config.basePath, label: 'Clear filters' }}
        />
      ) : (
        <div className="grid">
          {result.items.map((item) => (
            <PosterGridCard
              key={`${item.type}-${item.id}`}
              item={live ? (getMediaItem(item.type, item.id) ?? item) : item}
              badgeLabel={config.badge}
            />
          ))}
        </div>
      )}

      <Pagination
        basePath={config.basePath}
        filters={filters}
        page={result.page}
        totalPages={result.totalPages}
        totalItems={result.totalItems}
        pageSize={PAGE_SIZE}
        extra={activeSort !== defaultSort ? { sort: activeSort } : {}}
      />
    </>
  );
}

export function KidsCatalogueClient({
  page,
  filters,
}: {
  page: number;
  filters: CatalogueFilterState;
}) {
  const catalogue = getKidsCatalogue();
  const basePath = '/kids';
  const pool = filterItems([...catalogue.movies, ...catalogue.shows], filters);
  const options = collectFilterOptions(pool);
  const paged = paginate(pool, page, PAGE_SIZE);
  const movies = paged.items.filter((item) => item.type === 'movie');
  const shows = paged.items.filter((item) => item.type === 'tv');

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">FLICKADDA · KIDS</p>
          <h1>KIDS</h1>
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
        resultCount={paged.totalItems}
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
