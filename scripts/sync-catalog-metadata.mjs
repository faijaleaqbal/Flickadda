import { writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { ALL_MEDIA_ITEMS } from '../src/data/catalog.ts';
import { CAST_BY_TITLE_KEY, DIRECTORS_BY_TITLE_KEY } from '../src/data/catalogDetails.ts';
import { ENRICHMENT_BY_KEY } from '../src/data/catalogEnrichment.generated.ts';
import { TMDB_IDENTITIES } from '../src/data/tmdbIdentities.generated.ts';
import { canonicalGenreList } from '../src/lib/genres.ts';
import {
  cleanProviderTitle,
  isCleanEnglishOverview,
  isValidProviderPoster,
  normalizeMediaStatus,
  parseRuntimeMinutes,
} from '../src/lib/metadataSanitize.ts';
import { isUpcomingItem } from '../src/lib/titleAvailability.ts';
import {
  fillMissingMetadata,
  isAuditedTitle,
  isAuditedYear,
  isEncyclopedicOverview,
  stripHtml,
  validRating,
} from './enrich-catalog.mjs';

const INFO_ORIGIN = 'https://vidsrc.sh/info';
const CINEMETA_ORIGIN = 'https://v3-cinemeta.strem.io/meta';
const OUTPUT = 'src/data/catalogEnrichment.generated.ts';
const CONCURRENCY = 8;

async function fetchJson(url, timeoutMs = 8000) {
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function normalizeCountryName(raw) {
  if (typeof raw !== 'string') return '';
  const first = raw.split(',')[0].trim().toLowerCase();
  const map = {
    'united states': 'US',
    'usa': 'US',
    'u.s.': 'US',
    'united kingdom': 'GB',
    'uk': 'GB',
    'great britain': 'GB',
    'india': 'IN',
    'japan': 'JP',
    'south korea': 'KR',
    'korea': 'KR',
    'france': 'FR',
    'germany': 'DE',
    'spain': 'ES',
    'italy': 'IT',
    'canada': 'CA',
    'australia': 'AU',
    'brazil': 'BR',
    'mexico': 'MX',
    'china': 'CN',
    'hong kong': 'HK',
    'taiwan': 'TW',
    'russia': 'RU',
    'sweden': 'SE',
    'denmark': 'DK',
    'norway': 'NO',
    'netherlands': 'NL',
    'poland': 'PL',
    'turkey': 'TR',
    'indonesia': 'ID',
    'nigeria': 'NG',
  };
  return map[first] ?? '';
}

function normalizeTitle(title) {
  return String(title ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function enrichItem(item) {
  const key = `${item.type}:${item.id}`;
  const previous = ENRICHMENT_BY_KEY[key] ? { ...ENRICHMENT_BY_KEY[key] } : {};
  // Clean any previously stored encyclopedic overview or foreign poster before merging.
  if (previous.overview && (!isCleanEnglishOverview(previous.overview) || isEncyclopedicOverview(previous.overview))) {
    delete previous.overview;
  }
  if (previous.poster && !isValidProviderPoster(previous.poster)) {
    delete previous.poster;
  }
  // Preserve explicit local artwork (e.g. Criminal Minds 2005 poster).
  if (item.posterPath?.startsWith('/assets/media/')) {
    delete previous.poster;
  }

  const upcoming = isUpcomingItem(item);
  if (upcoming) {
    delete previous.rating;
    delete previous.voteCount;
    delete previous.runtime;
  }

  const identity = TMDB_IDENTITIES[key];
  let row = await fetchJson(`${INFO_ORIGIN}/${item.type}/${item.id}.json`);
  if ((!row || row.status_code !== 200) && (identity?.imdbId || item.imdbId)) {
    const imdbLookup = identity?.imdbId ?? item.imdbId;
    const byImdb = await fetchJson(`${INFO_ORIGIN}/${item.type}/${imdbLookup}.json`);
    if (byImdb?.status_code === 200 && byImdb.type === item.type && Number(byImdb.tmdb_id) === item.id) {
      row = byImdb;
    }
  }

  const incoming = {};
  const verifiedImdb = identity?.imdbId ?? item.imdbId ?? null;

  if (row && row.status_code === 200 && row.type === item.type && Number(row.tmdb_id) === item.id) {
    const titleMatches = identity
      ? isAuditedTitle(identity, row.title, Number(row.year)) && (!row.year || isAuditedYear(identity, Number(row.year)))
      : (() => {
          const liveNorm = normalizeTitle(cleanProviderTitle(String(row.title ?? ''), row.year).title);
          const localNorm = normalizeTitle(cleanProviderTitle(item.title, item.year).title);
          const yearClose = !item.year || !row.year || Math.abs(item.year - Number(row.year)) <= 2;
          return Boolean(liveNorm && yearClose && (liveNorm === localNorm || liveNorm.includes(localNorm) || localNorm.includes(liveNorm)));
        })();

    if (!titleMatches) {
      return [key, previous];
    }

    if (typeof row.poster === 'string' && isValidProviderPoster(row.poster) && !item.posterPath?.startsWith('/assets/media/')) {
      incoming.poster = row.poster;
    }

    if (!upcoming) {
      const liveRating = validRating(row.imdb_rating);
      if (liveRating !== null) incoming.rating = liveRating;
    }
  }

  const imdbId = (typeof row?.imdb_id === 'string' && /^tt\d{5,12}$/.test(row.imdb_id) ? row.imdb_id : null) ?? verifiedImdb;
  if (imdbId) {
    const kind = item.type === 'movie' ? 'movie' : 'series';
    const cm = await fetchJson(`${CINEMETA_ORIGIN}/${kind}/${imdbId}.json`);
    const meta = cm?.meta;
    if (meta && typeof meta === 'object' && meta.imdb_id === imdbId && (!meta.moviedb_id || Number(meta.moviedb_id) === item.id)) {
      if (!upcoming && !item.runtime && meta.runtime) {
        const rt = parseRuntimeMinutes(meta.runtime);
        if (rt) incoming.runtime = rt;
      }
      if (!upcoming && !incoming.rating && meta.imdbRating) {
        const cmRating = validRating(meta.imdbRating);
        if (cmRating !== null) incoming.rating = cmRating;
      }
      if ((!item.genres || item.genres.length <= 1) && Array.isArray(meta.genres) && meta.genres.length > 0) {
        const genres = canonicalGenreList(meta.genres.filter((g) => typeof g === 'string'));
        if (item.isAnime && !genres.includes('Animation')) genres.unshift('Animation');
        if (genres.length > item.genres.length) incoming.genres = genres;
      }
      if (!item.overview && typeof meta.description === 'string') {
        const desc = stripHtml(meta.description);
        if (isCleanEnglishOverview(desc) && !isEncyclopedicOverview(desc)) {
          incoming.overview = desc.slice(0, 1200);
        }
      }
      if (item.type === 'tv' && !item.status && typeof meta.status === 'string') {
        const st = normalizeMediaStatus(meta.status, 'tv', upcoming);
        if (st) incoming.status = st;
      }
      if (!item.country && typeof meta.country === 'string') {
        const cc = normalizeCountryName(meta.country);
        if (cc) incoming.country = cc;
      }
      if (!item.isAnime && !(CAST_BY_TITLE_KEY[key]?.length > 0) && Array.isArray(meta.cast) && meta.cast.length > 0) {
        const cast = meta.cast
          .filter((n) => typeof n === 'string' && n.trim().length > 0)
          .slice(0, 12)
          .map((n) => stripHtml(n));
        if (cast.length > 0) incoming.cast = cast;
      }
      if (!(DIRECTORS_BY_TITLE_KEY[key]?.length > 0) && Array.isArray(meta.director) && meta.director.length > 0) {
        const dirs = meta.director
          .filter((n) => typeof n === 'string' && n.trim().length > 0)
          .slice(0, 4)
          .map((n) => stripHtml(n));
        if (dirs.length > 0) incoming.directors = dirs;
      }
    }
  }

  // Non-destructive merge: never discard previously enriched valid metadata when an upstream call returns partial data.
  const merged = fillMissingMetadata(previous, incoming);
  return [key, merged];
}

export function serializeEnrichmentMap(ordered) {
  return `// Generated by scripts/sync-catalog-metadata.mjs
export interface CatalogEnrichmentEntry {
  poster?: string;
  rating?: number;
  voteCount?: number;
  runtime?: number;
  genres?: string[];
  overview?: string;
  status?: string;
  country?: string;
  cast?: string[];
  directors?: string[];
}

export const ENRICHMENT_BY_KEY: Record<string, CatalogEnrichmentEntry> = ${JSON.stringify(ordered, null, 2)};
`;
}

async function main() {
  const results = new Map();
  let idx = 0;

  async function worker() {
    while (idx < ALL_MEDIA_ITEMS.length) {
      const current = ALL_MEDIA_ITEMS[idx++];
      const [key, entry] = await enrichItem(current);
      if (Object.keys(entry).length > 0) {
        results.set(key, entry);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  const ordered = Object.fromEntries([...results.entries()].sort((a, b) => a[0].localeCompare(b[0])));
  await writeFile(OUTPUT, serializeEnrichmentMap(ordered), 'utf8');
  console.log(`Wrote ${results.size} enriched entries to ${OUTPUT}`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
