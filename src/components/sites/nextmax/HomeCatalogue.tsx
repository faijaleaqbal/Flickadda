import Link from 'next/link';
import { ContinueWatching } from '@/components/sites/nextmax/ContinueWatching';
import { HeroCarousel, type HomeHeroSlide } from '@/components/sites/nextmax/HeroCarousel';
import { HomeSearchBox } from '@/components/sites/nextmax/HomeSearchBox';
import { PosterGridCard } from '@/components/sites/nextmax/PosterGridCard';
import { SiteFooter } from '@/components/sites/nextmax/SiteFooter';
import { SiteHeader } from '@/components/sites/nextmax/SiteHeader';
import { StaticWatchShelf } from '@/components/sites/nextmax/StaticWatchShelf';
import { dedupeDisplayShelves, enforceRailTypePurity, titleKey } from '@/lib/homeRails';
import type { MediaItem, ShelfId, ShelfSection } from '@/types/nextmax';

const SHELF_NOTES: Partial<Record<ShelfId, string>> = {
  'top-10':
    'Released films with 3,000+ votes and a weighted score of 7.0 or higher. Ordered by weighted rating, so a 7.6 with more votes can sit above a 7.9.',
  'top-rated-shows':
    'Released shows with 1,000+ votes and a weighted score of 7.0 or higher. Ordered by weighted rating, so a 7.6 with more votes can sit above a 7.9.',
};

interface HomeCatalogueProps {
  slides: HomeHeroSlide[];
  latestItems: MediaItem[];
  shelves: ShelfSection[];
  shelfNotes?: Partial<Record<ShelfId, string>>;
}

export function HomeCatalogue({
  slides,
  latestItems,
  shelves,
  shelfNotes,
}: HomeCatalogueProps) {
  const notes: Partial<Record<ShelfId, string>> = { ...SHELF_NOTES, ...shelfNotes };
  const seenKeys = new Set(slides.map(({ item }) => titleKey(item)));
  const safeLatestItems: MediaItem[] = [];
  for (const item of latestItems) {
    if (item.type !== 'movie') continue;
    const key = titleKey(item);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    safeLatestItems.push(item);
  }
  const safeShelves = dedupeDisplayShelves(enforceRailTypePurity(shelves), seenKeys);
  return (
    <>
      <SiteHeader />

      <main className="home-discovery-page">
        <HeroCarousel slides={slides} />

        <section className="home-discovery" aria-labelledby="find-title">
          <p className="eyebrow">MOVIEDEKHO</p>
          <h1 id="find-title">Explore movies and web series on MovieDekho</h1>
          <HomeSearchBox />
          <div className="home-discovery-links">
            <Link prefetch={false} href="/movies" className="home-discovery-link">
              Browse latest movies
            </Link>
            <Link prefetch={false} href="/shows" className="home-discovery-link">
              Browse latest shows
            </Link>
            <Link prefetch={false} href="/calendar" className="home-discovery-link">
              Release calendar
            </Link>
          </div>
        </section>

        <ContinueWatching />

        {safeLatestItems.length > 0 && (
          <section className="home-latest" aria-labelledby="home-latest-title">
            <div className="home-latest-head">
              <div>
                <h2 id="home-latest-title">Latest additions</h2>
              </div>
              <Link prefetch={false} href="/movies" className="sort-pill">
                View all latest movies
              </Link>
            </div>
            <div className="grid">
              {safeLatestItems.map((item) => (
                <PosterGridCard
                  key={`${item.type}-${item.id}`}
                  item={item}
                  loading="lazy"
                />
              ))}
            </div>
          </section>
        )}

        {safeShelves.map((section, index) => (
          <StaticWatchShelf
            key={section.id}
            section={section}
            isFirst={index === 0}
            note={notes[section.id]}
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
              In your MovieDekho profile, accessible when you sign in on another device.
            </p>
          </details>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
