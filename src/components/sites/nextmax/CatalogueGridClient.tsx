'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { MOVIE_REFRESH_INTERVAL, type LiveMoviePage } from '@/lib/liveMovies';
import Link from 'next/link';
import { getCataloguePool, getKidsCatalogue } from '@/data/catalog';
import type { CatalogueSort, MediaItem } from '@/types/nextmax';
import { getCardDateLabel, getDisplayRating } from '@/lib/titleAvailability';
import {
  buildCatalogueHref,
  collectFilterOptions,
  filterItems,
  paginate,
  type CatalogueFilterState,
} from '@/lib/catalogueFilters';
import { AvailabilityBadge } from './AvailabilityBadge';
import { EmptyState } from './EmptyState';
import { FilterBar } from './FilterBar';
import { MediaImage } from './MediaImage';
import { Pagination } from './Pagination';
import { TitleCardLink } from './TitleCardLink';
import { useProfile } from './ProfileProvider';

export type CatalogueCategory = 'movie' | 'tv' | 'anime';

type ListingSort = CatalogueSort | 'library';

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
    intro: 'Browse films across the catalogue.',
    basePath: '/movies',
    badge: 'FILM',
    sorts: [
      { value: 'latest', label: 'LATEST ADDED' },
      { value: 'library', label: 'FULL LIBRARY' },
      { value: 'popular', label: 'POPULAR' },
      { value: 'trending', label: 'TRENDING' },
      { value: 'top', label: 'TOP RATED' },
    ],
  },
  tv: {
    heading: 'SHOWS',
    intro: 'Browse series across the catalogue.',
    basePath: '/shows',
    badge: 'SERIES',
    sorts: [
      { value: 'latest', label: 'LATEST ADDED' },
      { value: 'library', label: 'FULL LIBRARY' },
      { value: 'popular', label: 'POPULAR' },
      { value: 'trending', label: 'TRENDING' },
      { value: 'top', label: 'TOP RATED' },
    ],
  },
  anime: {
    heading: 'ANIME',
    intro: 'Browse anime films and series across the catalogue.',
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
  const dateLabel = getCardDateLabel(item);
  const subParts = [
    badge,
    dateLabel || null,
    displayRating !== null ? displayRating.toFixed(1) : null,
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

const SORT_INTROS: Record<ListingSort, string> = {
  library: 'Browse the VidSrc title index, updated daily.',
  latest: 'Recent additions to the VidSrc catalogue.',
  popular: 'Popular titles across the catalogue.',
  trending: 'Trending titles, ranked deterministically from catalogue data.',
  top: 'Top rated titles ranked by a weighted rating with a vote-count threshold.',
};

export function CatalogueGridClient({
  category,
  rawSort,
  live,
  requestedPage,
  filters,
}: {
  category: CatalogueCategory;
  rawSort?: string;
  live?: LiveMoviePage | null;
  requestedPage: number;
  filters: CatalogueFilterState;
}) {
  const { activeProfile } = useProfile();
  const kidsOnly = Boolean(activeProfile.isKids);
  const config = CATEGORY_CONFIG[category];
  const sorts = kidsOnly ? config.sorts.filter(({ value }) => value !== 'latest' && value !== 'library') : config.sorts;
  const defaultSort: ListingSort = category !== 'anime' && !kidsOnly ? 'latest' : 'popular';
  const activeSort = sorts.find(({ value }) => value === rawSort)?.value ?? defaultSort;

  const basePool = getCataloguePool({ category, sort: 'popular', kidsOnly });
  const options = collectFilterOptions(basePool);
  const filteredPool = filterItems(getCataloguePool({ category, sort: activeSort === 'library' ? 'latest' : activeSort, kidsOnly }), filters);
  const providerView = !kidsOnly && live !== undefined;
  const router = useRouter();
  useEffect(() => {
    if (!providerView) return;
    const refresh = () => {
      if (document.visibilityState === 'visible') router.refresh();
    };
    const timer = window.setInterval(refresh, MOVIE_REFRESH_INTERVAL);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [providerView, router]);
  const paged = providerView
    ? live ?? { items: [], page: requestedPage, totalPages: 1, totalItems: null }
    : paginate(filteredPool, requestedPage, PAGE_SIZE);

  const buildSortHref = (sort: ListingSort) =>
    buildCatalogueHref(config.basePath, filters, 1, 1, sort !== defaultSort ? { sort } : {});

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">CATALOGUE</p>
          <h1>{activeSort === 'latest' ? 'Latest additions' : config.heading}</h1>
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

      <p className="page-intro">{!providerView && (activeSort === 'library' || activeSort === 'latest') ? config.intro : SORT_INTROS[activeSort]}</p>

      {!providerView && <FilterBar
        basePath={config.basePath}
        filters={filters}
        options={options}
        resultCount={paged.totalItems ?? paged.items.length}
        preserve={activeSort !== defaultSort ? { sort: activeSort } : {}}
      />}

      {paged.items.length === 0 ? (
        <EmptyState
          title={providerView ? "Provider library unavailable" : "No titles match these filters"}
          description={providerView ? "Please try again shortly." : "Try a different genre, year or language — or clear the filters to see the full catalogue."}
          action={providerView ? undefined : { href: config.basePath, label: 'Clear filters' }}
        />
      ) : (
        <div className="grid">
          {paged.items.map((item) => (
            <PosterGridCard
              key={`${item.type}-${item.id}`}
              item={item}
              badgeLabel={config.badge}
            />
          ))}
        </div>
      )}

      {(!providerView || live) && <Pagination
        basePath={config.basePath}
        filters={filters}
        page={paged.page}
        totalPages={paged.totalPages}
        totalItems={paged.totalItems}
        pageSize={PAGE_SIZE}
        extra={activeSort !== defaultSort ? { sort: activeSort } : {}}
      />}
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
  const basePool = [...catalogue.movies, ...catalogue.shows];
  const options = collectFilterOptions(basePool);
  const pool = filterItems(basePool, filters);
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
