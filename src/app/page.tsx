'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import {
  HeroCarousel,
  SiteFooter,
  SiteHeader,
  WatchShelf,
  useProfile,
} from '@/components/sites/nextmax';
import { getMediaItem, HOME_SHELVES } from '@/data/catalog';
import { HERO_SLIDES } from '@/data/heroSlides';
import { isUpcomingMovie } from '@/lib/titleAvailability';
import { PosterGridCard, useLatestMovies } from '@/components/sites/nextmax/CatalogueGridClient';

const KIDS_HERO_CERTS = new Set(['G', 'PG']);

export default function HomePage() {
  const { activeProfile, hydrated, sessionActive } = useProfile();
  const profileReady = hydrated && sessionActive;
  const kidsMode = hydrated && Boolean(activeProfile.isKids);

  const { result: latest } = useLatestMovies(profileReady && !kidsMode, 1);

  const slides = useMemo(() => {
    const eligible = kidsMode
      ? HERO_SLIDES.filter((slide) => KIDS_HERO_CERTS.has(slide.certification.trim().toUpperCase()))
      : HERO_SLIDES;
    return eligible.map((slide) => {
      const title = getMediaItem(slide.type, slide.id);
      const upcoming = title ? isUpcomingMovie(title) : false;
      return { ...slide, upcoming, eyebrow: upcoming ? 'UPCOMING' : 'FEATURED' };
    });
  }, [kidsMode]);

  const shelves = useMemo(() => {
    return HOME_SHELVES.map((section) => ({
      ...section,
      title: section.id === 'in-cinemas-now' ? 'Movie Spotlight' : section.title,
      items: section.items.filter((item) => !kidsMode || item.isKids),
    })).filter((section) => section.items.length > 0);
  }, [kidsMode]);

  return (
    <>
      <SiteHeader />

      <main className="home-discovery-page">
        <section className="home-discovery" aria-labelledby="find-title">
          <p className="eyebrow">FLICKADDA</p>
          <h1 id="find-title">Find your next movie or show</h1>
          <form action="/search" className="home-search">
            <label htmlFor="home-title-search">Search by title</label>
            <div className="home-search-row">
              <input id="home-title-search" name="q" type="search"
                placeholder="Movie or series name" maxLength={100} required />
              <button type="submit" className="btn btn-primary">Search</button>
            </div>
          </form>
          <Link href={kidsMode ? '/kids' : '/movies'} className="home-discovery-link">
            {kidsMode ? 'Browse Kids titles' : 'Browse latest movies'}
          </Link>
        </section>

        {profileReady && <HeroCarousel slides={slides} />}
        {latest && latest.items.length > 0 && (
          <section className="home-latest" aria-labelledby="home-latest-title">
            <div className="home-latest-head">
              <div>
                <h2 id="home-latest-title">Latest added movies</h2>
                <p>Recently added to the catalogue. Playback availability varies.</p>
              </div>
              <Link href="/movies" className="sort-pill">View all latest movies</Link>
            </div>
            <div className="grid">
              {latest.items.slice(0, 6).map((item) => (
                <PosterGridCard key={item.id} item={getMediaItem('movie', item.id) ?? item} />
              ))}
            </div>
          </section>
        )}

        {profileReady && shelves.map((section, index) => (
          <WatchShelf
            key={section.id}
            section={section}
            isFirst={index === 0}
          />
        ))}

        <section className="home-latest home-help" aria-labelledby="home-help-title">
          <h2 id="home-help-title">Need help watching?</h2>
          <details>
            <summary>Why does a title appear without a working video?</summary>
            <p>The catalogue and players are separate. A listing does not guarantee playback. Try another player for that title.</p>
          </details>
          <details>
            <summary>What if a player stays on loading?</summary>
            <p>Switch players or reload the current one. Leave browser protections on.</p>
          </details>
          <details>
            <summary>Does Latest Added mean a new release?</summary>
            <p>No. Older movies can also be added to the source catalogue.</p>
          </details>
          <details>
            <summary>Where are my profiles and watchlists saved?</summary>
            <p>In this browser. They don’t automatically sync to other devices.</p>
          </details>
          <details>
            <summary>What can Kids profiles open?</summary>
            <p>Saved, age-filtered titles only. External players are unavailable in Kids profiles.</p>
          </details>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
