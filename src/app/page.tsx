import { cookies } from 'next/headers';
import type { HomeHeroSlide } from '@/components/sites/nextmax/HeroCarousel';
import { HomeCatalogue } from '@/components/sites/nextmax/HomeCatalogue';
import { formatRatingLabel } from '@/components/sites/nextmax/ratingLabel';
import { buildHomeShelves, getCataloguePool, getMediaItem } from '@/data/catalog';
import { HERO_SLIDES } from '@/data/heroSlides';
import { isCataloguePublished, latestMetadataGaps } from '@/lib/catalogueFilters';
import { isKidsEligible } from '@/lib/classification';
import { titleKey } from '@/lib/homeRails';
import { PROFILE_MODE_COOKIE } from '@/lib/profileStorage';
import { JsonLd, publicMetadata, SITE_ORIGIN } from '@/lib/seo';
import { titlePath } from '@/lib/slug';
import {
  getCardDateLabel,
  isUpcomingItem,
  withCanonicalDisplayMetadata,
} from '@/lib/titleAvailability';

export const metadata = publicMetadata(
  '/',
  'FlickAdda | Movies, TV Shows & Anime Catalogue',
  'Explore movies, TV shows and anime on FlickAdda. Browse featured titles, discover series and save favourites to your watchlist.'
);

export default async function HomePage() {
  const kidsMode = (await cookies()).get(PROFILE_MODE_COOKIE)?.value === 'kids';

  const today = new Date().toISOString().slice(0, 10);
  const slides = HERO_SLIDES.flatMap<HomeHeroSlide>((slide) => {
    const raw = getMediaItem(slide.type, slide.id);
    if (!raw || (kidsMode && !isKidsEligible(raw))) return [];
    const item = withCanonicalDisplayMetadata(raw, today);
    return [{
      item,
      upcoming: isUpcomingItem(item, today),
      dateLabel: getCardDateLabel(item, today),
      ratingLabel: formatRatingLabel(item, today),
      watchHref: slide.watchHref,
      detailHref: titlePath(item.type, item.id, item.title),
      logoDimensions: item.logoPath === slide.logoPath ? slide.logoDimensions : undefined,
      backdropWebpSrcSet:
        item.backdropPath === slide.backdropPath ? slide.backdropWebpSrcSet : undefined,
    }];
  });

  const heroKeys = new Set(slides.map(({ item }) => titleKey(item)));

  const latestItems = [];
  const seen = new Set(heroKeys);
  for (const raw of getCataloguePool({ category: 'movie', sort: 'latest', kidsOnly: kidsMode })) {
    if (!isCataloguePublished(raw)) continue;
    if (!isUpcomingItem(raw, today) && latestMetadataGaps(raw).length > 0) continue;
    const key = titleKey(raw);
    if (seen.has(key)) continue;
    seen.add(key);
    latestItems.push(withCanonicalDisplayMetadata(raw, today));
    if (latestItems.length === 6) break;
  }

  const reservedKeys = new Set(heroKeys);
  latestItems.forEach((item) => reservedKeys.add(titleKey(item)));

  const shelves = buildHomeShelves({ kidsOnly: kidsMode, reservedKeys }).map((section) => ({
    ...section,
    title: section.id === 'in-cinemas-now' ? 'Movie Spotlight' : section.title,
    items: section.items.map((item) => withCanonicalDisplayMetadata(item, today)),
  }));

  return (
    <>
      <JsonLd data={{ '@type': 'WebSite', name: 'FlickAdda', url: SITE_ORIGIN + '/' }} />
      <HomeCatalogue
        initialKidsMode={kidsMode}
        slides={slides}
        latestItems={latestItems}
        shelves={shelves}
      />
    </>
  );
}
