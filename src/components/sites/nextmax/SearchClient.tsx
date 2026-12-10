'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { ALL_MEDIA_ITEMS } from '@/data/catalog';
import type { CatalogueFilter } from '@/lib/classification';
import { getSearchSuggestionItems, searchCatalogue, type SearchResult } from '@/lib/search';
import { titlePath } from '@/lib/slug';
import type { MediaItem } from '@/types/nextmax';
import { PosterGridCard } from './CatalogueGridClient';
import { EmptyState } from './EmptyState';
import { GridSkeleton } from './Skeletons';
import { useProfile } from './ProfileProvider';

type SearchTab = 'all' | 'movie' | 'tv' | 'anime' | 'kids';

const SEARCH_TABS: Array<{ value: SearchTab; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'Shows' },
  { value: 'anime', label: 'Anime' },
  { value: 'kids', label: 'Kids' },
];

const MAX_SUGGESTIONS = 6;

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

export function SearchClient() {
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
  const kidsOnly = profileKids;

  const [draftState, setDraftState] = useState({ forQuery: urlQuery, value: urlQuery });
  const draft = draftState.forQuery === urlQuery ? draftState.value : urlQuery;
  const setDraft = (value: string) => {
    setDraftState({ forQuery: urlQuery, value });
    setActiveSuggestion(-1);
  };

  const [focused, setFocused] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const blurTimer = useRef<number | null>(null);

  const localResult = useMemo(() => {
    if (!trimmedQuery || !profileReady) {
      return { items: [] as MediaItem[], total: 0, query: '', suggestions: [], didYouMean: null };
    }
    return searchCatalogue(ALL_MEDIA_ITEMS, trimmedQuery, {
      type: activeType as CatalogueFilter,
      kidsOnly,
      limit: 60,
    });
  }, [trimmedQuery, profileReady, activeType, kidsOnly]);

  const [remote, setRemote] = useState<{ key: string; result: SearchResult } | null>(null);
  const liveKey = profileReady && !kidsOnly && trimmedQuery.length >= 2 &&
    (activeType === 'movie' || activeType === 'tv' || activeType === 'all')
    ? new URLSearchParams({ q: trimmedQuery, type: activeType }).toString() : '';
  useEffect(() => {
    if (!liveKey) return;
    const controller = new AbortController();
    fetch('/api/search?' + liveKey, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) return;
        const result: SearchResult = await response.json();
        if (!controller.signal.aborted) setRemote({ key: liveKey, result });
      })
      .catch(() => { /* Local catalogue results remain available. */ });
    return () => controller.abort();
  }, [liveKey]);
  const result = liveKey && remote?.key === liveKey ? remote.result : localResult;

  const suggestions = useMemo(() => {
    if (!profileReady || draft.trim().length < 2) return [] as MediaItem[];
    if (draft.trim() === trimmedQuery) return [] as MediaItem[];
    return getSearchSuggestionItems(ALL_MEDIA_ITEMS, draft, {
      type: activeType as CatalogueFilter,
      kidsOnly,
      limit: MAX_SUGGESTIONS,
    });
  }, [draft, trimmedQuery, profileReady, activeType, kidsOnly]);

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

  const waitingForResults = !profileReady;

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

      {trimmedQuery && profileReady && (
        <p className="page-intro">Searching the catalogue.</p>
      )}

      {trimmedQuery && result.didYouMean && (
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
              <Link key={tab.value} href={`/${tab.value === 'kids' ? 'kids' : tab.value === 'tv' ? 'shows' : tab.value === 'movie' ? 'movies' : 'anime'}`} className="sort-pill">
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
            {result.items.map((item) => (
              <PosterGridCard key={`${item.type}-${item.id}`} item={item} />
            ))}
          </div>
        </>
      )}
    </>
  );
}
