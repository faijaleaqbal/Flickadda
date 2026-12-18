'use client';

import { reportClientFailure } from '@/lib/clientFailure';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { SearchResult } from '@/lib/search';
import type { CatalogueFilter } from '@/lib/classification';
import {
  EMPTY_FILTERS,
  parseFilters,
  type FilterOptions,
} from '@/lib/catalogueFilters';
import {
  parseSearchPage,
  parseSearchType,
  SEARCH_PAGE_SIZE,
  searchHref,
  searchQueryKey,
} from '@/lib/searchQuery';
import { SEARCH_CLIENT_TIMEOUT_MS, withTimeout } from '@/lib/searchTimeout';
import { titlePath } from '@/lib/slug';
import type { MediaItem } from '@/types/nextmax';
import { EAGER_GRID_POSTERS, PosterGridCard } from './CatalogueGridClient';
import { EmptyState } from './EmptyState';
import { FilterBar } from './FilterBar';
import { Pagination } from './Pagination';
import { GridSkeleton } from './Skeletons';

type SearchTab = CatalogueFilter;

const SEARCH_TABS: Array<{ value: SearchTab; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'Shows' },
];

const MAX_SUGGESTIONS = 6;
const EMPTY_RESULT: SearchResult = {
  items: [],
  total: 0,
  query: '',
  suggestions: [],
  didYouMean: null,
};

function buildSearchHref(
  query: string,
  tab: SearchTab,
  filters = EMPTY_FILTERS,
  page = 1
): string {
  return searchHref(query, tab, filters, page);
}

function suggestionMeta(item: MediaItem): string {
  return [
    item.type === 'tv' ? 'Series' : 'Film',
    item.year ? String(item.year) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function SearchClient({
  options,
}: {
  options: FilterOptions;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const listboxId = useId();

  const urlQuery = (searchParams.get('q') ?? '').slice(0, 100);
  const urlTrimmedQuery = urlQuery.trim();
  const activeType = parseSearchType(searchParams.get('type') ?? '');
  const filters = useMemo(() => parseFilters(searchParams), [searchParams]);
  const page = parseSearchPage(searchParams.get('page') ?? '1');

  const [draftState, setDraftState] = useState({ forQuery: urlQuery, value: urlQuery });
  const draft = draftState.forQuery === urlQuery ? draftState.value : urlQuery;
  const setDraft = (value: string) => {
    setDraftState({ forQuery: urlQuery, value });
    setActiveSuggestion(-1);
  };

  /**
   * Right after a submit the URL query string can lag behind the keystroke that
   * triggered it, which used to leave the page on "Find something to watch"
   * for a few seconds. The submitted text stands in for the URL query until the
   * router catches up (and drops out as soon as the draft is edited again).
   */
  const [submittedQuery, setSubmittedQuery] = useState('');
  const pendingQuery =
    submittedQuery && submittedQuery === draft.trim() ? submittedQuery : '';
  const trimmedQuery = urlTrimmedQuery || pendingQuery;

  const [focused, setFocused] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const blurTimer = useRef<number | null>(null);

  const queryKey = trimmedQuery
    ? searchQueryKey(trimmedQuery, activeType, filters, page)
    : '';

  const [retryCount, setRetryCount] = useState(0);
  const resultStateKey = `${retryCount}:${queryKey}`;
  const [remote, setRemote] = useState<{ stateKey: string; result: SearchResult | null } | null>(null);

  const shouldFetchResults = Boolean(queryKey);

  useEffect(() => {
    if (!shouldFetchResults || !queryKey) return;
    const controller = new AbortController();
    let active = true;
    const correlationId = crypto.randomUUID();
    withTimeout(async () => {
      const response = await fetch(`/api/search?${queryKey}`, {
        signal: controller.signal,
        headers: { 'X-Correlation-ID': correlationId },
      });
      if (!response.ok) throw new Error('Search request failed');
      const data: SearchResult = await response.json();
      if (!Array.isArray(data?.items)) throw new Error('Invalid search response');
      return data;
    }, SEARCH_CLIENT_TIMEOUT_MS, () => controller.abort())
      .then((data) => {
        if (active) setRemote({ stateKey: resultStateKey, result: data });
      })
      .catch(() => {
        if (active) {
          reportClientFailure('search_failed', correlationId);
          setRemote({ stateKey: resultStateKey, result: null });
        }
      });
    return () => { active = false; controller.abort(); };
  }, [shouldFetchResults, queryKey, resultStateKey]);

  const remoteMatch = remote?.stateKey === resultStateKey ? remote.result : null;
  const searchFailed = shouldFetchResults && remote?.stateKey === resultStateKey && remote.result === null;
  const result = remoteMatch ?? EMPTY_RESULT;

  const draftTrimmed = draft.trim();
  const suggestionKey =
    focused && draftTrimmed.length >= 2 && draftTrimmed !== trimmedQuery
      ? searchQueryKey(draftTrimmed, activeType, filters, 1)
      : '';

  const [suggestionState, setSuggestionState] = useState<{
    key: string;
    items: MediaItem[];
  } | null>(null);

  useEffect(() => {
    if (!suggestionKey) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      withTimeout(() => fetch(`/api/search?${suggestionKey}`, { signal: controller.signal }),
        SEARCH_CLIENT_TIMEOUT_MS, () => controller.abort())
        .then(async (response) => {
          if (!response.ok) return;
          const data: SearchResult = await response.json();
          if (!controller.signal.aborted && data && Array.isArray(data.items)) {
            setSuggestionState({
              key: suggestionKey,
              items: data.items.slice(0, MAX_SUGGESTIONS),
            });
          }
        })
        .catch(() => {
          // Ignore aborted or failed autocomplete lookups
        });
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [suggestionKey, draftTrimmed, activeType]);

  const suggestions =
    suggestionKey && suggestionState?.key === suggestionKey ? suggestionState.items : [];
  const showSuggestions = focused && suggestions.length > 0;

  useEffect(() => {
    return () => {
      if (blurTimer.current) window.clearTimeout(blurTimer.current);
    };
  }, []);

  const submit = (value: string) => {
    const clean = value.trim();
    setFocused(false);
    setSubmittedQuery(clean);
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    router.push(buildSearchHref(clean, activeType, filters));
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    submit(String(formData.get('q') ?? ''));
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveSuggestion((prev) => (prev + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveSuggestion((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (event.key === 'Escape') {
      setFocused(false);
    } else if (event.key === 'Enter' && activeSuggestion >= 0) {
      event.preventDefault();
      submit(suggestions[activeSuggestion].title);
    }
  };

  const waitingForResults = Boolean(trimmedQuery) && !remoteMatch && !searchFailed;

  useEffect(() => { document.title = 'Search | MovieDekho'; }, []);

  return (
    <>
      <div className="page-head">
        <h1>SEARCH</h1>
      </div>

      <form className="search-page-form" action="/search" onSubmit={handleSubmit} role="search">
        <label htmlFor="catalogue-search">Movie or series title</label>
        <div className="search-input-wrap">
          <input
            id="catalogue-search"
            name="q"
            type="search"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setFocused(true);
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => {
              blurTimer.current = window.setTimeout(() => setFocused(false), 120);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search movies and shows"
            maxLength={100}
            autoComplete="off"
            role="combobox"
            aria-expanded={showSuggestions}
            aria-controls={listboxId}
            aria-autocomplete="list"
            aria-activedescendant={
              activeSuggestion >= 0 ? `${listboxId}-option-${activeSuggestion}` : undefined
            }
          />

          {showSuggestions && (
            <ul className="search-autocomplete" id={listboxId} role="listbox" aria-label="Search suggestions">
              {suggestions.map((item, index) => (
                <li
                  key={`${item.type}-${item.id}`}
                  id={`${listboxId}-option-${index}`}
                  role="option"
                  aria-selected={index === activeSuggestion}
                  className="search-suggestion"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    submit(item.title);
                  }}
                  onMouseEnter={() => setActiveSuggestion(index)}
                >
                  <Link
                    href={titlePath(item.type, item.id, item.title)}
                    className="search-suggestion-link"
                    tabIndex={-1}
                  >
                    <span className="search-suggestion-title">{item.title}</span>
                    <span className="search-suggestion-meta">{suggestionMeta(item)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </form>

      <div className="search-tabs" role="navigation" aria-label="Filter search results">
        {SEARCH_TABS.map((tab) => {
          const isActive = tab.value === activeType;
          return (
            <Link
              key={tab.value}
              href={buildSearchHref(trimmedQuery, tab.value, filters)}
              className="sort-pill"
              aria-current={isActive ? 'page' : undefined}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {trimmedQuery && !waitingForResults && !searchFailed && (
        <FilterBar
          basePath="/search"
          filters={filters}
          options={result.facets ?? options}
          resultCount={result.total}
          preserve={{
            q: trimmedQuery,
            ...(activeType !== 'all' ? { type: activeType } : {}),
          }}
        />
      )}

      {trimmedQuery && waitingForResults && (
        <p className="page-intro" role="status">Searching the catalogue.</p>
      )}

      {trimmedQuery && !waitingForResults && result.didYouMean && (
        <p className="did-you-mean" role="status">
          Did you mean{' '}
          <Link href={buildSearchHref(result.didYouMean, activeType, filters)} className="did-you-mean-link">
            {result.didYouMean}
          </Link>
          ?
        </p>
      )}

      {!trimmedQuery ? (
        <div className="search-idle">
          <h2>Find something to watch</h2>
          <p>Search across every film and series in the catalogue.</p>
          <div className="search-idle-links">
            {SEARCH_TABS.filter((tab) => tab.value !== 'all').map((tab) => (
              <Link
                key={tab.value}
                href={tab.value === 'movie' ? '/movies' : tab.value === 'tv' ? '/shows' : `/${tab.value}`}
                className="sort-pill"
              >
                Browse {tab.label}
              </Link>
            ))}
          </div>
        </div>
      ) : searchFailed ? (
        <EmptyState title="Search could not load" description="Try again to fetch results for this title.">
          <button type="button" className="sort-pill" onClick={() => setRetryCount((count) => count + 1)}>Retry</button>
        </EmptyState>
      ) : waitingForResults || !result.items.length ? (
        waitingForResults ? (
          <GridSkeleton cards={8} />
        ) : (
          <EmptyState
            title={`No titles matched “${trimmedQuery}”`}
            description="Try a shorter title, check the spelling, or switch tabs to widen the search."
            action={{ href: '/movies', label: 'Browse latest movies' }}
          />
        )
      ) : (
        <>
          <div className="grid">
            {result.items.map((item, index) => (
              <PosterGridCard
                key={`${item.type}-${item.id}`}
                item={item}
                loading={index < EAGER_GRID_POSTERS ? 'eager' : 'lazy'}
              />
            ))}
          </div>

          <Pagination
            basePath="/search"
            filters={filters}
            page={result.page ?? page}
            totalPages={result.totalPages ?? 1}
            totalItems={result.total}
            pageSize={SEARCH_PAGE_SIZE}
            pageItemCount={result.items.length}
            itemNoun="results"
            extra={{
              q: trimmedQuery,
              ...(activeType !== 'all' ? { type: activeType } : {}),
            }}
          />
        </>
      )}
    </>
  );
}
