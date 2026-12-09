'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useMemo } from 'react';
import { searchCatalog } from '@/data/catalog';
import type { MediaType } from '@/types/nextmax';
import { PosterGridCard } from './CatalogueGridClient';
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
  const { activeProfile, hydrated } = useProfile();

  const urlQuery = searchParams.get('q') ?? '';
  const rawType = searchParams.get('type');
  const activeType: SearchTab =
    rawType === 'movie' || rawType === 'tv' ? rawType : 'all';

  const kidsOnly = hydrated && Boolean(activeProfile.isKids);

  const results = useMemo(() => {
    if (!urlQuery.trim()) return [];
    return searchCatalog(urlQuery, activeType, kidsOnly);
  }, [urlQuery, activeType, kidsOnly]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const nextQuery = String(formData.get('q') ?? '');
    router.push(buildSearchHref(nextQuery, activeType));
  };

  const trimmedQuery = urlQuery.trim();

  return (
    <>
      <div className="page-head">
        <h1>SEARCH</h1>
      </div>

      <form className="search-page-form" action="/search" onSubmit={handleSubmit}>
        <input
          key={urlQuery}
          type="search"
          name="q"
          defaultValue={urlQuery}
          placeholder="Search movies and series"
          aria-label="Search movies and series"
        />
        <button type="submit" className="btn btn-primary">
          SEARCH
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

      {!trimmedQuery ? (
        <div className="state-note">
          Enter a movie or a series title to look through the catalog.
        </div>
      ) : results.length === 0 ? (
        <div className="state-note">
          No titles matched &ldquo;{trimmedQuery}&rdquo;. Try another movie or
          series title.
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
