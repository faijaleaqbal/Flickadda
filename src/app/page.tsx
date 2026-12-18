import { withTmdbVotesAll } from '@/lib/tmdbVotes.server';
import type { HomeHeroSlide } from '@/components/sites/nextmax/HeroCarousel';
import { HomeCatalogue } from '@/components/sites/nextmax/HomeCatalogue';
import { formatRatingLabel } from '@/components/sites/nextmax/ratingLabel';
import { buildHomeShelves, getCataloguePool, getMediaItem } from '@/data/catalog';
import { HERO_SLIDES } from '@/data/heroSlides';
import { isCataloguePublished, latestMetadataGaps } from '@/lib/catalogueFilters';
import { buildRankedHomeRails } from '@/lib/homeRankedRails.server';
import { enforceRailTypePurity, expectedShelfMediaType, titleKey } from '@/lib/homeRails';
import { loadRankedIndex, resolveRankedCard } from '@/lib/rankedIndexes.server';
import { JsonLd, publicMetadata, SITE_ORIGIN } from '@/lib/seo';
import { SITE_DESCRIPTION, SITE_NAME, SITE_TAGLINE } from '@/lib/siteConfig';
import { titlePath } from '@/lib/slug';
import {
  getCardDateLabel,
  isUpcomingItem,
  withCanonicalDisplayMetadata,
} from '@/lib/titleAvailability';
import type { MediaItem } from '@/types/nextmax';

export const metadata = publicMetadata(
  '/',
  `${SITE_NAME} | ${SITE_TAGLINE}`,
  SITE_DESCRIPTION
);

/** Fallback used only before the first ranked index exists. */
function curatedLatest(heroKeys: ReadonlySet<string>, today: string): MediaItem[] {
  const seen = new Set(heroKeys);
  const items: MediaItem[] = [];
  for (const raw of getCataloguePool({ category: 'movie', sort: 'latest' })) {
    if (!isCataloguePublished(raw) || (raw.originalLanguage === 'ja' && raw.genres.includes('Animation'))) continue;
    if (!isUpcomingItem(raw, today) && latestMetadataGaps(raw).length > 0) continue;
    const key = titleKey(raw);
    if (seen.has(key)) continue;
    seen.add(key);
    items.push(withCanonicalDisplayMetadata(raw, today));
    if (items.length === 6) break;
  }
  return items;
}

export default async function HomePage() {
  const today = new Date().toISOString().slice(0, 10);
  const heroes = await withTmdbVotesAll(HERO_SLIDES
    .map((slide) => getMediaItem(slide.type, slide.id))
    .filter((item): item is MediaItem => Boolean(item)));
  const slides = HERO_SLIDES.flatMap<HomeHeroSlide>((slide) => {
    const raw = heroes.find((item) => item.type === slide.type && item.id === slide.id);
    if (!raw || (raw.originalLanguage === 'ja' && raw.genres.includes('Animation'))) return [];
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

  // The homepage rail and the Latest page read the same precomputed index, so
  // the six titles shown here are the first non-hero six the page lists.
  const latestIndex = await loadRankedIndex('movie', 'latest');
  const latestFromIndex = (latestIndex?.items ?? [])
    .filter((card) => card.type === 'movie' && !(card.language === 'ja' && card.genres.includes('Animation')))
    .map((card) => withCanonicalDisplayMetadata(resolveRankedCard(card), today))
    .filter((item) => item.type === 'movie' && !heroKeys.has(titleKey(item)))
    .slice(0, 6);
  const latestItems: MediaItem[] =
    latestFromIndex.length > 0 ? latestFromIndex : curatedLatest(heroKeys, today);

  const reservedKeys = new Set(heroKeys);
  latestItems.forEach((item) => reservedKeys.add(titleKey(item)));

  // Ranked indexes back the rails. Before the first index build (or in a
  // deployment without them) the curated shelves remain the honest fallback.
  const rankedHome = await buildRankedHomeRails({ reservedKeys, dedupe: true });
  const pureRankedShelves = enforceRailTypePurity(rankedHome.shelves);
  const hasMovieRail = pureRankedShelves.some(
    (section) => expectedShelfMediaType(section.id) === 'movie'
  );
  const usingRanked = pureRankedShelves.length > 0 && hasMovieRail;
  const shelves = usingRanked
    ? pureRankedShelves
    : enforceRailTypePurity(
        buildHomeShelves({ reservedKeys }).map((section) => ({
          ...section,
          title: section.id === 'in-cinemas-now' ? 'Movie Spotlight' : section.title,
          items: section.items.map((item) => withCanonicalDisplayMetadata(item, today)),
        }))
      );

  return (
    <>
      <JsonLd
        data={{
          '@type': 'WebSite',
          name: SITE_NAME,
          alternateName: `${SITE_NAME} — ${SITE_TAGLINE}`,
          description: SITE_DESCRIPTION,
          url: SITE_ORIGIN + '/',
        }}
      />
      <HomeCatalogue
        slides={slides}
        latestItems={latestItems}
        shelves={shelves}
        shelfNotes={usingRanked ? rankedHome.notes : undefined}
      />
    </>
  );
}
