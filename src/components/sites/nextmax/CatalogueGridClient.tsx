'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getCataloguePage, getKidsCatalogue, getMediaItem } from '@/data/catalog';
import type { CatalogueSort, MediaItem } from '@/types/nextmax';
import { MOVIE_REFRESH_INTERVAL, parseMovieFeedPage, type LiveMoviePage } from '@/lib/liveMovies';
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
      'Japanese animation listed in the TMDB Animation genre. This is an approximation of anime rather than a dedicated anime catalog, so titles may also appear in Movies and Shows.',
    basePath: '/anime',
    badge: 'ANIME',
    sorts: [
      { value: 'popular', label: 'POPULAR' },
      { value: 'top', label: 'TOP RATED' },
    ],
  },
};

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
  const { openTitleModal } = useProfile();
  const badge = getBadgeLabel(item, badgeLabel);
  const subParts = [
    badge,
    item.year ? String(item.year) : null,
    item.rating !== null && item.rating > 0 ? item.rating.toFixed(1) : null,
  ].filter(Boolean);

  return (
    <button
      type="button"
      className="poster"
      style={{ textAlign: 'left', cursor: 'pointer' }}
      onClick={() =>
        openTitleModal({
          id: item.id,
          type: item.type,
          initial: item,
        })
      }
    >
      <div className="poster-media">
        <img
          src={item.posterPath || '/assets/brand/flickadda-mark.svg'}
          alt={item.title}
          loading="lazy"
          width={200}
          height={300}
        />
        <span className="poster-badge">{badge}</span>
      </div>
      <h2 className="poster-title">{item.title}</h2>
      <p className="poster-sub">{subParts.join(' · ')}</p>
    </button>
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
        if (result.page !== page || !Array.isArray(result.items)) throw new Error('Invalid catalogue response');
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
}: {
  category: CatalogueCategory;
}) {
  const searchParams = useSearchParams();
  const { activeProfile, hydrated, sessionActive } = useProfile();
  const kidsOnly = hydrated && Boolean(activeProfile.isKids);
  const profileReady = hydrated && sessionActive;
  const config = CATEGORY_CONFIG[category];
  const sorts = kidsOnly ? config.sorts.filter(({ value }) => value !== 'latest') : config.sorts;
  const defaultSort = category === 'movie' && !kidsOnly ? 'latest' : 'popular';
  const rawSort = searchParams.get('sort');
  const activeSort = sorts.find(({ value }) => value === rawSort)?.value ?? defaultSort;
  const requestedPage = parseMovieFeedPage(searchParams.get('page') ?? '1') ?? 1;
  const useLive = activeSort === 'latest' && profileReady && !kidsOnly;
  const { result: live, failed } = useLatestMovies(useLive, requestedPage);
  const fallback = getCataloguePage({
    category,
    sort: activeSort === 'latest' ? 'popular' : activeSort,
    page: requestedPage,
    pageSize: 20,
    kidsOnly,
  });
  const result = live ?? fallback;
  const waiting = activeSort === 'latest' && (!profileReady || (!live && !failed));

  const buildHref = (sort: ListingSort, pageNum: number) => {
    const params = new URLSearchParams();
    if (sort !== defaultSort) params.set('sort', sort);
    if (pageNum > 1) params.set('page', String(pageNum));
    const qs = params.toString();
    return qs ? `${config.basePath}?${qs}` : config.basePath;
  };

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">CATALOGUE</p>
          <h1>{activeSort === 'latest' ? 'Latest added movies' : config.heading}</h1>
        </div>

        <div className="sorts" role="navigation" aria-label="Sort titles">
          {sorts.map((opt) => {
            const isActive = opt.value === activeSort;
            return (
              <Link
                key={opt.value}
                href={buildHref(opt.value, 1)}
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
      {activeSort === 'latest' && (
        <p className="page-meta" role="status">
          {waiting ? 'Checking for recently added movies…' :
            live ? (failed ? 'Showing the last successful live listing.' : 'Latest added · VidSrc catalogue · checks every 5 minutes while visible.') :
              'Live catalogue unavailable. Showing saved movies.'}
          {live && <span>Listings do not guarantee playback.</span>}
        </p>
      )}

      {!waiting && <div className="page-meta">
        <span>
          PAGE {result.page} OF {result.totalPages}
        </span>
        <span>{result.items.length} TITLES ON THIS PAGE</span>
      </div>}

      {waiting ? null : result.items.length === 0 ? (
        <div className="state-note">
          No titles found on this page.
        </div>
      ) : (
        <div className="grid">
          {result.items.map((item) => (
            <PosterGridCard
              key={`${item.type}-${item.id}`}
              item={live ? (getMediaItem('movie', item.id) ?? item) : item}
              badgeLabel={config.badge}
            />
          ))}
        </div>
      )}

      {!waiting && <nav className="pager" aria-label="Pagination">
        <span>
          Page {result.page} of {result.totalPages}
        </span>
        <div style={{ display: 'flex', gap: 10 }}>
          {result.page > 1 && (
            <Link
              href={buildHref(activeSort, result.page - 1)}
              className="sort-pill"
            >
              PREV
            </Link>
          )}
          {result.page < result.totalPages && (
            <Link
              href={buildHref(activeSort, result.page + 1)}
              className="sort-pill"
            >
              NEXT
            </Link>
          )}
        </div>
      </nav>}
    </>
  );
}

export function KidsCatalogueClient() {
  const { movies, shows } = getKidsCatalogue();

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
        Showing titles with TMDB ratings in the G/PG and TV-Y through TV-PG
        allowlist. Unrated titles are excluded. Ratings do not guarantee
        suitability.
      </p>

      <section aria-labelledby="kids-movies-heading" style={{ marginTop: 36 }}>
        <h2
          id="kids-movies-heading"
          style={{
            margin: '0 0 18px',
            fontFamily: 'var(--font-display), "Syne", sans-serif',
            fontSize: 'clamp(24px, 2.8vw, 34px)',
            fontWeight: 700,
            color: '#fff',
          }}
        >
          Movies
        </h2>
        <div className="grid">
          {movies.map((item) => (
            <PosterGridCard
              key={`movie-${item.id}`}
              item={item}
              badgeLabel="FILM"
            />
          ))}
        </div>
      </section>

      <section aria-labelledby="kids-shows-heading" style={{ marginTop: 48 }}>
        <h2
          id="kids-shows-heading"
          style={{
            margin: '0 0 18px',
            fontFamily: 'var(--font-display), "Syne", sans-serif',
            fontSize: 'clamp(24px, 2.8vw, 34px)',
            fontWeight: 700,
            color: '#fff',
          }}
        >
          Shows
        </h2>
        <div className="grid">
          {shows.map((item) => (
            <PosterGridCard
              key={`tv-${item.id}`}
              item={item}
              badgeLabel="SERIES"
            />
          ))}
        </div>
      </section>
    </>
  );
}
