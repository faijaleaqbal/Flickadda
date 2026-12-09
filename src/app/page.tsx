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
import { HOME_SHELVES } from '@/data/catalog';
import { HERO_SLIDES } from '@/data/heroSlides';

const KIDS_HERO_CERTS = new Set(['G', 'PG']);

export default function HomePage() {
  const { activeProfile, hydrated } = useProfile();
  const kidsMode = hydrated && Boolean(activeProfile.isKids);

  const slides = useMemo(() => {
    if (!kidsMode) return HERO_SLIDES;
    const filtered = HERO_SLIDES.filter((slide) =>
      KIDS_HERO_CERTS.has(slide.certification.trim().toUpperCase())
    );
    return filtered.length > 0 ? filtered : HERO_SLIDES;
  }, [kidsMode]);

  const shelves = useMemo(() => {
    if (!kidsMode) return HOME_SHELVES;
    return HOME_SHELVES.map((section) => ({
      ...section,
      items: section.items.filter((item) => item.isKids),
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
            Every shelf above is live TMDB data with official age ratings. Open
            a poster for the full record, or play the title in a third-party
            player — nothing is hosted here.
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
