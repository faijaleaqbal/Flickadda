'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import {
  ContinueWatching,
  HeroCarousel,
  SiteFooter,
  SiteHeader,
  WatchShelf,
  useProfile,
} from '@/components/sites/nextmax';
import { PosterGridCard } from '@/components/sites/nextmax/CatalogueGridClient';
import { syncProfileCookies } from '@/lib/profileStorage';
import type { HeroSlide, MediaItem, ShelfId, ShelfSection } from '@/types/nextmax';

const SHELF_NOTES: Partial<Record<ShelfId, string>> = {
  'top-rated-shows':
    'Ordered by weighted rating (score and vote count), so rank can differ from display rating.',
};

interface HomeCatalogueProps {
  initialKidsMode: boolean;
  slides: Array<HeroSlide & { upcoming: boolean; dateLabel?: string }>;
  latestItems: MediaItem[];
  shelves: ShelfSection[];
}

export function HomeCatalogue({
  initialKidsMode,
  slides,
  latestItems,
  shelves,
}: HomeCatalogueProps) {
  const router = useRouter();
  const { activeProfile, hydrated } = useProfile();
  const kidsMode = hydrated ? Boolean(activeProfile.isKids) : initialKidsMode;
  const refreshedMode = useRef<boolean | null>(null);

  useEffect(() => {
    if (!hydrated || kidsMode === initialKidsMode) return;
    if (refreshedMode.current === kidsMode) return;
    refreshedMode.current = kidsMode;
    syncProfileCookies(activeProfile);
    router.refresh();
  }, [hydrated, kidsMode, initialKidsMode, activeProfile, router]);

  return (
    <>
      <SiteHeader />

      <main className="home-discovery-page">
        <HeroCarousel key={String(initialKidsMode)} slides={slides} />

        <section className="home-discovery" aria-labelledby="find-title">
          <p className="eyebrow">FLICKADDA</p>
          <h2 id="find-title">Explore movies, TV shows and anime</h2>
          <form action="/search" className="home-search">
            <label htmlFor="home-title-search">Search by title</label>
            <div className="home-search-row">
              <input
                id="home-title-search"
                name="q"
                type="search"
                placeholder="Movie or series name"
                maxLength={100}
                required
              />
              <button type="submit" className="btn btn-primary">
                Search
              </button>
            </div>
          </form>
          <div className="home-discovery-links">
            <Link href={kidsMode ? '/kids' : '/movies'} className="home-discovery-link">
              {kidsMode ? 'Browse Kids titles' : 'Browse latest movies'}
            </Link>
            <Link href="/calendar" className="home-discovery-link">
              Release calendar
            </Link>
          </div>
        </section>

        <ContinueWatching />

        {latestItems.length > 0 && (
          <section className="home-latest" aria-labelledby="home-latest-title">
            <div className="home-latest-head">
              <div>
                <h2 id="home-latest-title">Latest additions</h2>
                <p>Newest entries in the catalogue, with available artwork shown first.</p>
              </div>
              <Link href="/movies" className="sort-pill">
                View all latest movies
              </Link>
            </div>
            <div className="grid">
              {latestItems.map((item) => (
                <PosterGridCard key={`${item.type}-${item.id}`} item={item} />
              ))}
            </div>
          </section>
        )}

        {shelves.map((section, index) => (
          <WatchShelf
            key={section.id}
            section={section}
            isFirst={index === 0}
            note={SHELF_NOTES[section.id]}
          />
        ))}

        <section className="home-latest home-help" aria-labelledby="home-help-title">
          <h2 id="home-help-title">Need help watching?</h2>
          <details>
            <summary>Why does a title appear without a working video?</summary>
            <p>
              The catalogue and players are separate. A listing does not guarantee playback. Try
              another player for that title.
            </p>
          </details>
          <details>
            <summary>What if a player stays on loading?</summary>
            <p>
              Switch players or reload the current one. Leave browser protections on.
            </p>
          </details>
          <details>
            <summary>Does Latest Added mean a new release?</summary>
            <p>No. Older movies can also be added to the source catalogue.</p>
          </details>
          <details>
            <summary>Where are my profiles and watchlists saved?</summary>
            <p>
              In your FlickAdda profile, accessible when you sign in on another device.
            </p>
          </details>
          <details>
            <summary>What can Kids profiles open?</summary>
            <p>
              Saved, age-filtered titles only. External players are unavailable in Kids profiles.
            </p>
          </details>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
