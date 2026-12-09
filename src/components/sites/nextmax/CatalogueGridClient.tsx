'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getCataloguePage, getKidsCatalogue } from '@/data/catalog';
import type { CatalogueSort, MediaItem } from '@/types/nextmax';
import { useProfile } from './ProfileProvider';

export type CatalogueCategory = 'movie' | 'tv' | 'anime';

interface SortOption {
  value: CatalogueSort;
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
    intro: 'Popular, trending and top rated films from the TMDB catalog.',
    basePath: '/movies',
    badge: 'FILM',
    sorts: [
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

export function CatalogueGridClient({
  category,
}: {
  category: CatalogueCategory;
}) {
  const searchParams = useSearchParams();
  const { activeProfile, hydrated } = useProfile();

  const config = CATEGORY_CONFIG[category];
  const rawSort = searchParams.get('sort') ?? 'popular';
  const validSorts = new Set(config.sorts.map((s) => s.value));
  const activeSort: CatalogueSort = validSorts.has(rawSort as CatalogueSort)
    ? (rawSort as CatalogueSort)
    : 'popular';

  const rawPage = Number(searchParams.get('page') ?? '1');
  const requestedPage =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;

  const kidsOnly = hydrated && Boolean(activeProfile.isKids);
  const result = getCataloguePage({
    category,
    sort: activeSort,
    page: requestedPage,
    pageSize: 20,
    kidsOnly,
  });

  const buildHref = (sort: CatalogueSort, pageNum: number) => {
    const params = new URLSearchParams();
    if (sort !== 'popular') params.set('sort', sort);
    if (pageNum > 1) params.set('page', String(pageNum));
    const qs = params.toString();
    return qs ? `${config.basePath}?${qs}` : config.basePath;
  };

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">CATALOGUE</p>
          <h1>{config.heading}</h1>
        </div>

        <div className="sorts" role="navigation" aria-label="Sort titles">
          {config.sorts.map((opt) => {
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

      <div className="page-meta">
        <span>
          PAGE {result.page} OF {result.totalPages}
        </span>
        <span>{result.items.length} TITLES ON THIS PAGE</span>
      </div>

      {result.items.length === 0 ? (
        <div className="state-note">
          No titles available for the active profile filter.
        </div>
      ) : (
        <div className="grid">
          {result.items.map((item) => (
            <PosterGridCard
              key={`${item.type}-${item.id}`}
              item={item}
              badgeLabel={config.badge}
            />
          ))}
        </div>
      )}

      <nav className="pager" aria-label="Pagination">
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
      </nav>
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
