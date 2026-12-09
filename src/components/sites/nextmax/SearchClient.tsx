'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { searchCatalog } from '@/data/catalog';
import type { MediaType } from '@/types/nextmax';
import { PosterGridCard, useLatestMovies } from './CatalogueGridClient';
import { useProfile } from './ProfileProvider';

type SearchTab = 'all' | MediaType;

const SEARCH_TABS: Array<{ value: SearchTab; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'Shows' },
];

function buildSearchHref(query: string, tab: SearchTab): string {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (tab !== 'all') params.set('type', tab);
  const qs = params.toString();
  return qs ? `/search?${qs}` : '/search';
}

export function SearchClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeProfile, hydrated, sessionActive } = useProfile();

  const urlQuery = (searchParams.get('q') ?? '').slice(0, 100);
  const trimmedQuery = urlQuery.trim();
  const rawType = searchParams.get('type');
  const activeType: SearchTab =
    rawType === 'movie' || rawType === 'tv' ? rawType : 'all';

  const kidsOnly = hydrated && Boolean(activeProfile.isKids);
  const profileReady = hydrated && sessionActive;
  const shouldSearchLatest = profileReady && !kidsOnly && activeType !== 'tv' && Boolean(trimmedQuery);
  const { result: latest, failed } = useLatestMovies(shouldSearchLatest, 1);

  const results = useMemo(() => {
    if (!trimmedQuery || !profileReady) return [];
    const local = searchCatalog(trimmedQuery, activeType, kidsOnly);
    const saved = new Set(local.map(({ type, id }) => `${type}:${id}`));
    const normalized = trimmedQuery.normalize('NFKC').toLocaleLowerCase();
    const recent = (latest?.items ?? []).filter(({ title, id }) =>
      !saved.has(`movie:${id}`) &&
      title.normalize('NFKC').toLocaleLowerCase().includes(normalized)
    );
    return [...local, ...recent];
  }, [trimmedQuery, profileReady, activeType, kidsOnly, latest]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const nextQuery = String(formData.get('q') ?? '');
    router.push(buildSearchHref(nextQuery, activeType));
  };

  const waitingForResults = !profileReady || (shouldSearchLatest && !latest && !failed);

  return (
    <>
      <div className="page-head">
        <h1>SEARCH</h1>
      </div>

      <form className="search-page-form" action="/search" onSubmit={handleSubmit}>
        <label htmlFor="catalogue-search">Movie or series title</label>
        <input
          id="catalogue-search"
          key={urlQuery}
          type="search"
          name="q"
          defaultValue={urlQuery}
          placeholder="Search movies and series"
          maxLength={100}
        />
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </form>

      <div
        className="search-tabs"
        role="navigation"
        aria-label="Filter search results"
      >
        {SEARCH_TABS.map((tab) => {
          const isActive = tab.value === activeType;
          return (
            <Link
              key={tab.value}
              href={buildSearchHref(trimmedQuery, tab.value)}
              className="sort-pill"
              aria-current={isActive ? 'page' : undefined}
              style={{
                textTransform: 'none',
                letterSpacing: '0.01em',
                fontSize: 13,
                fontFamily: 'var(--font-body), "Encode Sans", sans-serif',
                fontWeight: 500,
                padding: '8px 16px',
                ...(isActive
                  ? {
                      background: 'rgba(124, 58, 237, 0.16)',
                      borderColor: 'var(--accent)',
                      color: '#fff',
                    }
                  : {}),
              }}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {trimmedQuery && profileReady && (
        <p className="page-intro">
          {latest ? 'Searching saved titles and the newest catalogue page.'
            : waitingForResults ? 'Checking the newest catalogue page…'
              : 'Searching saved titles.'}
        </p>
      )}

      {!trimmedQuery ? (
        <div className="state-note">
          Enter a movie or a series title to look through the catalog.
        </div>
      ) : !results.length && waitingForResults ? (
        <div className="state-note" role="status">Finding titles…</div>
      ) : results.length === 0 ? (
        <div className="state-note">
          No titles matched &ldquo;{trimmedQuery}&rdquo;. Try a shorter title or{' '}
          <Link href={kidsOnly ? '/kids' : '/movies'}>{kidsOnly ? 'browse Kids titles' : 'browse latest movies'}</Link>.
        </div>
      ) : (
        <>
          <div className="page-meta">
            <span>
              {results.length} {results.length === 1 ? 'RESULT' : 'RESULTS'}
            </span>
            <span>QUERY: {trimmedQuery.toUpperCase()}</span>
          </div>

          <div className="grid">
            {results.map((item) => (
              <PosterGridCard key={`${item.type}-${item.id}`} item={item} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
