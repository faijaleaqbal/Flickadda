import type { Metadata } from 'next';
import { DEFAULT_SOCIAL_IMAGE, SITE_NAME, SITE_TAGLINE, SITE_DESCRIPTION } from './siteConfig';

function siteOrigin() {
  try {
    const url = new URL(process.env.MOVIDEKHO_ORIGIN || '');
    if (url.protocol === 'https:' && !url.username && !url.password && url.href === url.origin + '/') return url.origin;
  } catch { /* Local development and existing deployments use the default canonical host. */ }
  return 'https://moviedekh.me';
}

export const SITE_ORIGIN = siteOrigin();

export const INDEX_ROBOTS: NonNullable<Metadata['robots']> = { index: true, follow: true };
export const NOINDEX_ROBOTS: NonNullable<Metadata['robots']> = { index: false, follow: true };

interface PublicMetadataOptions {
  openGraphType?: 'website' | 'video.movie' | 'video.tv_show';
  robots?: Metadata['robots'];
}

function clampDescription(value: string): string {
  const text = value.replace(/\s+/g, ' ').trim();
  if (!text) return '';
  if (text.length <= 300) return text;
  return `${text.slice(0, 297).trimEnd()}…`;
}

export function publicMetadata(
  path: string,
  title: string,
  description: string,
  image?: string | null,
  options: PublicMetadataOptions = {}
): Metadata {
  const url = new URL(path, SITE_ORIGIN).href;
  const safeTitle = title.replace(/\s+/g, ' ').trim() || `${SITE_NAME} | ${SITE_TAGLINE}`;
  // Every page carries a share image: the title's own artwork when available,
  // otherwise the MovieDekho social card.
  const resolvedImage = new URL(image || DEFAULT_SOCIAL_IMAGE, SITE_ORIGIN).href;
  const imageAlt = image ? `${safeTitle} poster` : `${SITE_NAME} — ${SITE_TAGLINE}`;
  const descriptionText = clampDescription(description) || clampDescription(SITE_DESCRIPTION);
  return {
    title: { absolute: safeTitle },
    description: descriptionText,
    robots: options.robots ?? INDEX_ROBOTS,
    alternates: { canonical: url },
    openGraph: {
      type: options.openGraphType ?? 'website',
      siteName: SITE_NAME,
      title: safeTitle,
      description: descriptionText,
      url,
      images: [{ url: resolvedImage, alt: imageAlt }],
    },
    twitter: {
      card: 'summary_large_image',
      title: safeTitle,
      description: descriptionText,
      images: [resolvedImage],
    },
  };
}

export function privateMetadata(
  path: string | null,
  title: string,
  description: string
): Metadata {
  const safeTitle = title.replace(/\s+/g, ' ').trim() || `${SITE_NAME} | ${SITE_TAGLINE}`;
  const descriptionText = clampDescription(description) || clampDescription(SITE_DESCRIPTION);
  return {
    title: { absolute: safeTitle },
    description: descriptionText,
    robots: NOINDEX_ROBOTS,
    ...(path ? { alternates: { canonical: new URL(path, SITE_ORIGIN).href } } : {}),
  };
}

export type CatalogueCategorySlug = 'movies' | 'shows';
export type CatalogueQueryParams = Record<string, string | string[] | undefined>;

const CATALOGUE_META: Record<CatalogueCategorySlug, { label: string; description: string }> = {
  movies: {
    label: 'Movies',
    description: 'Browse recently added movies and explore popular, trending and top-rated films.',
  },
  shows: {
    label: 'TV Shows',
    description: 'Explore TV shows, browse popular and top-rated series, and find seasons and episodes.',
  },
};

const SORT_LABELS: Record<string, string> = {
  latest: 'Latest',
  library: 'Full Library',
  popular: 'Popular',
  trending: 'Trending',
  top: 'Top Rated',
  'top-rated': 'Top Rated',
};

function firstQueryValue(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return typeof raw === 'string' ? raw.trim() : '';
}

export function catalogueListingMetadata(
  category: CatalogueCategorySlug,
  query: CatalogueQueryParams,
  options: { clampedPage?: number } = {}
): Metadata {
  const info = CATALOGUE_META[category];
  const basePath = `/${category}`;

  const rawPage = firstQueryValue(query.page);
  const hasPageParam = rawPage.length > 0;
  const validPage = !hasPageParam || /^[1-9]\d{0,4}$/.test(rawPage);
  const requestedPage = hasPageParam && validPage ? Number(rawPage) : 1;

  // Any query parameter other than clean pagination (`page`) represents a
  // sorted, filtered, or parameterized view that must be noindexed and
  // canonicalized back to the clean category root.
  const extraEntries = Object.entries(query).filter(([key, value]) => {
    if (key === 'page' || value === undefined) return false;
    return Array.isArray(value) ? value.some((v) => v.trim().length > 0) : value.trim().length > 0;
  });

  if (!validPage) {
    return publicMetadata(basePath, `${info.label} | ${SITE_NAME}`, info.description, undefined, {
      robots: NOINDEX_ROBOTS,
    });
  }

  if (extraEntries.length > 0) {
    const sortKey = firstQueryValue(query.sort).toLowerCase();
    const sortLabel = SORT_LABELS[sortKey];
    const filterHints = ['genre', 'language', 'country', 'decade', 'year', 'rating', 'runtime', 'release']
      .map((key) => firstQueryValue(query[key]))
      .filter(Boolean)
      .slice(0, 3);

    const prefixParts = [sortLabel, ...filterHints].filter(Boolean);
    const title = prefixParts.length > 0
      ? `${prefixParts.join(' · ')} ${info.label} | ${SITE_NAME}`
      : `Filtered ${info.label} | ${SITE_NAME}`;

    return publicMetadata(
      basePath,
      title,
      `${info.description} Filtered or sorted ${info.label.toLowerCase()} view on ${SITE_NAME}.`,
      undefined,
      { robots: NOINDEX_ROBOTS }
    );
  }

  const page = Math.max(1, options.clampedPage ?? requestedPage);
  const path = page > 1 ? `${basePath}?page=${page}` : basePath;
  const title = page > 1 ? `${info.label} · Page ${page} | ${SITE_NAME}` : `${info.label} | ${SITE_NAME}`;
  const description = page > 1 ? `${info.description} Page ${page}.` : info.description;

  return publicMetadata(path, title, description, undefined, { robots: INDEX_ROBOTS });
}

export function searchPageMetadata(query: CatalogueQueryParams): Metadata {
  const rawQuery = firstQueryValue(query.q).replace(/\s+/g, ' ').slice(0, 60).trim();
  const title = rawQuery ? `Search: ${rawQuery} | ${SITE_NAME}` : `Search | ${SITE_NAME}`;
  const description = rawQuery
    ? `Search results for "${rawQuery}" in the ${SITE_NAME} movie and TV catalogue.`
    : `Search the ${SITE_NAME} movie and TV catalogue.`;
  return {
    ...publicMetadata('/search', title, description, undefined, { robots: NOINDEX_ROBOTS }),
  };
}

export interface WatchMetadataDetail {
  type: 'movie' | 'tv';
  id: number;
  title: string;
  year: number;
  overview: string;
  seasons: Array<{ seasonNumber: number; episodes: Array<{ episodeNumber: number }> }>;
}

export function buildWatchMetadata(
  detail: WatchMetadataDetail,
  search: { season?: string | string[]; episode?: string | string[] } = {}
): Metadata {
  const titleText = detail.title?.trim() || (detail.type === 'tv' ? 'Series' : 'Movie');
  let canonicalPath = `/watch/${detail.type}/${detail.id}`;
  let episodeSuffix = '';

  if (detail.type === 'tv') {
    const rawSeason = typeof search.season === 'string' ? search.season : undefined;
    const rawEpisode = typeof search.episode === 'string' ? search.episode : undefined;
    const seasonValid = rawSeason && /^[1-9]\d{0,4}$/.test(rawSeason) ? Number(rawSeason) : undefined;
    const episodeValid = rawEpisode && /^[1-9]\d{0,4}$/.test(rawEpisode) ? Number(rawEpisode) : undefined;
    if (seasonValid !== undefined && episodeValid !== undefined) {
      canonicalPath = `/watch/tv/${detail.id}?season=${seasonValid}&episode=${episodeValid}`;
      episodeSuffix = ` S${seasonValid}E${episodeValid}`;
    } else if (detail.seasons.length > 0 && detail.seasons[0]?.episodes.length > 0) {
      const firstSeason = detail.seasons[0].seasonNumber;
      const firstEpisode = detail.seasons[0].episodes[0].episodeNumber;
      canonicalPath = `/watch/tv/${detail.id}?season=${firstSeason}&episode=${firstEpisode}`;
    }
  }

  const metaTitle = `Watch ${titleText}${episodeSuffix}${!episodeSuffix && detail.year ? ` (${detail.year})` : ''} | ${SITE_NAME}`;
  const metaDescription =
    detail.overview?.trim() ||
    `Stream ${titleText} on ${SITE_NAME}. Choose a playback provider and track your progress.`;

  return privateMetadata(canonicalPath, metaTitle, metaDescription);
}
