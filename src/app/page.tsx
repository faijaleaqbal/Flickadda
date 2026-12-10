import { cookies } from 'next/headers';
import { HomeCatalogue } from '@/components/sites/nextmax/HomeCatalogue';
import { buildHomeShelves, getCataloguePool, getMediaItem } from '@/data/catalog';
import { HERO_SLIDES } from '@/data/heroSlides';
import { isKidsEligible } from '@/lib/classification';
import { titleKey } from '@/lib/homeRails';
import { PROFILE_MODE_COOKIE } from '@/lib/profileStorage';
import { JsonLd, publicMetadata, SITE_ORIGIN } from '@/lib/seo';
import { titlePath } from '@/lib/slug';
import { getCardDateLabel, getDisplayRating, isUpcomingItem } from '@/lib/titleAvailability';

export const metadata = publicMetadata(
  '/',
  'FlickAdda | Movies, TV Shows & Anime Catalogue',
  'Explore movies, TV shows and anime on FlickAdda. Browse featured titles, discover series and save favourites to your watchlist.'
);

export default async function HomePage() {
  const kidsMode = (await cookies()).get(PROFILE_MODE_COOKIE)?.value === 'kids';

  const slides = HERO_SLIDES.flatMap((slide) => {
    const title = getMediaItem(slide.type, slide.id);
    if (kidsMode && (!title || !isKidsEligible(title))) return [];
    const upcoming = title ? isUpcomingItem(title) : false;
    return [{
      ...slide,
      rating: title ? getDisplayRating(title) : upcoming ? null : slide.rating,
      upcoming,
      dateLabel: title ? getCardDateLabel(title) : undefined,
      eyebrow: upcoming ? 'UPCOMING' : 'FEATURED',
      detailHref: titlePath(slide.type, slide.id, title?.title ?? slide.title),
    }];
  });

  const heroKeys = new Set(slides.map((slide) => `${slide.type}:${slide.id}`));

  const latestItems = [];
  const seen = new Set(heroKeys);
  for (const item of getCataloguePool({ category: 'movie', sort: 'latest', kidsOnly: kidsMode })) {
    const key = titleKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    latestItems.push(item);
    if (latestItems.length === 6) break;
  }

  const reservedKeys = new Set(heroKeys);
  latestItems.forEach((item) => reservedKeys.add(titleKey(item)));

  const shelves = buildHomeShelves({ kidsOnly: kidsMode, reservedKeys }).map((section) => ({
    ...section,
    title: section.id === 'in-cinemas-now' ? 'Movie Spotlight' : section.title,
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
