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

const KIDS_HERO_CERTS = new Set(['G', 'PG']);

export default function HomePage() {
  const { activeProfile, hydrated } = useProfile();
  const kidsMode = hydrated && Boolean(activeProfile.isKids);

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

      <main>
        <HeroCarousel slides={slides} />

        {shelves.map((section, index) => (
          <WatchShelf
            key={section.id}
            section={section}
            isFirst={index === 0}
          />
        ))}

        <section className="watch-close" aria-label="Search the full catalog">
          <p>
            Browse our saved catalogue. Ratings and dates may change, and a listing does not guarantee an available stream.
          </p>
          <Link href="/search" className="btn btn-ghost btn-secondary">
            Search all titles
          </Link>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
