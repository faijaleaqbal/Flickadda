'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import type { SearchResult } from '@/lib/search';
import { titlePath } from '@/lib/slug';
import type { MediaItem } from '@/types/nextmax';

const MAX_SUGGESTIONS = 6;

function suggestionMeta(item: MediaItem): string {
  return [item.type === 'tv' ? 'Series' : 'Film', item.year ? String(item.year) : null]
    .filter(Boolean)
    .join(' · ');
}

/**
 * Homepage search box with the same live autocomplete the search page offers.
 * Typing a partial title ("Incept") shows matching catalogue records before the
 * form is submitted.
 */
export function HomeSearchBox() {
  const router = useRouter();
  const listboxId = useId();
  const [draft, setDraft] = useState('');
  const [focused, setFocused] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [items, setItems] = useState<MediaItem[]>([]);
  const blurTimer = useRef<number | null>(null);

  const trimmed = draft.trim();
  const requestKey = focused && trimmed.length >= 2 ? trimmed : '';

  useEffect(() => {
    if (!requestKey) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(requestKey)}&type=all&page=1`, {
        signal: controller.signal,
      })
        .then(async (response) => {
          if (!response.ok) return;
          const data: SearchResult = await response.json();
          if (!controller.signal.aborted && data && Array.isArray(data.items)) {
            setItems(data.items.slice(0, MAX_SUGGESTIONS));
          }
        })
        .catch(() => {
          /* aborted or failed lookups leave the previous list alone */
        });
    }, 160);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [requestKey]);

  useEffect(() => {
    return () => {
      if (blurTimer.current) window.clearTimeout(blurTimer.current);
    };
  }, []);

  const showSuggestions = focused && trimmed.length >= 2 && items.length > 0;

  const submit = (value: string) => {
    const clean = value.trim();
    if (!clean) return;
    setFocused(false);
    router.push(`/search?q=${encodeURIComponent(clean)}&type=all`);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (!showSuggestions) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveSuggestion((prev) => (prev + 1) % items.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveSuggestion((prev) => (prev <= 0 ? items.length - 1 : prev - 1));
    } else if (event.key === 'Escape') {
      setFocused(false);
    } else if (event.key === 'Enter' && activeSuggestion >= 0) {
      event.preventDefault();
      submit(items[activeSuggestion].title);
    }
  };

  return (
    <form
      className="home-search"
      role="search"
      onSubmit={(event) => {
        event.preventDefault();
        submit(draft);
      }}
    >
      <label htmlFor="home-title-search">Search by title</label>
      <div className="home-search-row">
        <div className="search-input-wrap">
          <input
            id="home-title-search"
            name="q"
            type="search"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              setActiveSuggestion(-1);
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
              {items.map((item, index) => (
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
      </div>
    </form>
  );
}
