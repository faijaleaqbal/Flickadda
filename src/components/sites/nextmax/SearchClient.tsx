'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { syncProfileCookies } from '@/lib/profileStorage';
import type { SearchResult } from '@/lib/search';
import { titlePath } from '@/lib/slug';
import type { MediaItem } from '@/types/nextmax';
import { PosterGridCard } from './CatalogueGridClient';
import { EmptyState } from './EmptyState';
import { GridSkeleton } from './Skeletons';
import { useProfile } from './ProfileProvider';

type SearchTab = 'all' | 'movie' | 'tv' | 'anime' | 'kids';

export interface InitialSearchPayload {
  key: string;
  kidsOnly: boolean;
  result: SearchResult;
}

const SEARCH_TABS: Array<{ value: SearchTab; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'Shows' },
  { value: 'anime', label: 'Anime' },
  { value: 'kids', label: 'Kids' },
];

const MAX_SUGGESTIONS = 6;
const EMPTY_RESULT: SearchResult = {
  items: [],
  total: 0,
  query: '',
  suggestions: [],
  didYouMean: null,
};

function buildSearchHref(query: string, tab: SearchTab): string {
  const params = new URLSearchParams();
  if (query.trim()) params.set('q', query.trim());
  if (tab !== 'all') params.set('type', tab);
  const qs = params.toString();
  return qs ? `/search?${qs}` : '/search';
}

function suggestionMeta(item: MediaItem): string {
  return [
    item.isAnime ? 'Anime' : item.type === 'tv' ? 'Series' : 'Film',
    item.year ? String(item.year) : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function SearchClient({
  initialSearch = null,
}: {
  initialSearch?: InitialSearchPayload | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { activeProfile, hydrated } = useProfile();
  const listboxId = useId();

  const urlQuery = (searchParams.get('q') ?? '').slice(0, 100);
  const trimmedQuery = urlQuery.trim();
  const rawType = searchParams.get('type');
  const activeType: SearchTab =
    rawType === 'movie' || rawType === 'tv' || rawType === 'anime' || rawType === 'kids'
      ? rawType
      : 'all';

  const profileKids = hydrated && Boolean(activeProfile.isKids);
  const profileReady = hydrated;
  const kidsOnly = hydrated ? profileKids : (initialSearch?.kidsOnly ?? false);

  const [draftState, setDraftState] = useState({ forQuery: urlQuery, value: urlQuery });
  const draft = draftState.forQuery === urlQuery ? draftState.value : urlQuery;
  const setDraft = (value: string) => {
    setDraftState({ forQuery: urlQuery, value });
    setActiveSuggestion(-1);
  };

  const [focused, setFocused] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const blurTimer = useRef<number | null>(null);

  const queryKey = trimmedQuery
    ? new URLSearchParams({ q: trimmedQuery, type: activeType }).toString()
    : '';
  const resultStateKey = queryKey ? `${queryKey}:${kidsOnly ? '1' : '0'}` : '';

  const hasMatchingInitial = Boolean(
    initialSearch &&
      queryKey &&
      initialSearch.key === queryKey &&
      initialSearch.kidsOnly === kidsOnly
  );

  const [remote, setRemote] = useState<{ stateKey: string; result: SearchResult } | null>(null);

  const shouldFetchResults = Boolean(
    profileReady &&
      queryKey &&
      !hasMatchingInitial
  );

  useEffect(() => {
    if (!shouldFetchResults || !queryKey || !resultStateKey) return;
    syncProfileCookies(activeProfile);
    const controller = new AbortController();
    fetch(`/api/search?${queryKey}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const data: SearchResult = await response.json();
        if (!controller.signal.aborted && data && Array.isArray(data.items)) {
          setRemote({ stateKey: resultStateKey, result: data });
        }
      })
      .catch(() => {
        // Fallback to SSR initial results if available
      });
    return () => controller.abort();
  }, [shouldFetchResults, queryKey, resultStateKey, activeProfile]);

  const remoteMatch = remote?.stateKey === resultStateKey ? remote.result : null;
  const result = remoteMatch ?? (hasMatchingInitial && initialSearch ? initialSearch.result : EMPTY_RESULT);

  const draftTrimmed = draft.trim();
  const suggestionKey =
    profileReady && focused && draftTrimmed.length >= 2 && draftTrimmed !== trimmedQuery
      ? `${new URLSearchParams({ q: draftTrimmed, type: activeType }).toString()}:${kidsOnly ? '1' : '0'}`
      : '';

  const [suggestionState, setSuggestionState] = useState<{
    key: string;
    items: MediaItem[];
  } | null>(null);

  useEffect(() => {
    if (!suggestionKey) return;
    syncProfileCookies(activeProfile);
    const controller = new AbortController();
    const qs = new URLSearchParams({ q: draftTrimmed, type: activeType }).toString();
    const timer = window.setTimeout(() => {
      fetch(`/api/search?${qs}`, { signal: controller.signal })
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
  }, [suggestionKey, draftTrimmed, activeType, activeProfile]);

  const suggestions =
    suggestionKey && suggestionState?.key === suggestionKey ? suggestionState.items : [];
  const showSuggestions = focused && suggestions.length > 0;

  useEffect(() => {
    return () => {
      if (blurTimer.current) window.clearTimeout(blurTimer.current);
    };
  }, []);

  const submit = (value: string) => {
    setFocused(false);
    router.push(buildSearchHref(value, activeType));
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

  const waitingForResults = Boolean(trimmedQuery) && !hasMatchingInitial && !remoteMatch;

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
            placeholder="Search movies, shows and anime"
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
              href={buildSearchHref(trimmedQuery, tab.value)}
              className="sort-pill"
              aria-current={isActive ? 'page' : undefined}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {trimmedQuery && waitingForResults && (
        <p className="page-intro" role="status">Searching the catalogue.</p>
      )}

      {trimmedQuery && !waitingForResults && result.didYouMean && (
        <p className="did-you-mean" role="status">
          Did you mean{' '}
          <Link href={buildSearchHref(result.didYouMean, activeType)} className="did-you-mean-link">
            {result.didYouMean}
          </Link>
          ?
        </p>
      )}

      {!trimmedQuery ? (
        <div className="search-idle">
          <h2>Find something to watch</h2>
          <p>Search across every film, series and anime in the catalogue.</p>
          <div className="search-idle-links">
            {SEARCH_TABS.filter((tab) => tab.value !== 'all').map((tab) => (
              <Link
                key={tab.value}
                href={`/${tab.value === 'kids' ? 'kids' : tab.value === 'tv' ? 'shows' : tab.value === 'movie' ? 'movies' : 'anime'}`}
                className="sort-pill"
              >
                Browse {tab.label}
              </Link>
            ))}
          </div>
        </div>
      ) : waitingForResults || !result.items.length ? (
        waitingForResults ? (
          <GridSkeleton cards={8} />
        ) : (
          <EmptyState
            title={`No titles matched “${trimmedQuery}”`}
            description="Try a shorter title, check the spelling, or switch tabs to widen the search."
            action={{ href: kidsOnly ? '/kids' : '/movies', label: kidsOnly ? 'Browse Kids titles' : 'Browse latest movies' }}
          />
        )
      ) : (
        <>
          <div className="page-meta">
            <span>
              {result.total} {result.total === 1 ? 'RESULT' : 'RESULTS'}
            </span>
            <span>QUERY: {trimmedQuery.toUpperCase()}</span>
          </div>

          <div className="grid">
            {result.items.map((item, index) => (
              <PosterGridCard
                key={`${item.type}-${item.id}`}
                item={item}
                loading={index < 8 ? 'eager' : 'lazy'}
              />
            ))}
          </div>
        </>
      )}
    </>
  );
}
