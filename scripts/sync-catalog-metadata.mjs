import { writeFile } from 'node:fs/promises';
import { ALL_MEDIA_ITEMS } from '../src/data/catalog.ts';
import { CAST_BY_TITLE_KEY, DIRECTORS_BY_TITLE_KEY } from '../src/data/catalogDetails.ts';
import { canonicalGenreList } from '../src/lib/genres.ts';
import {
  cleanProviderTitle,
  isCleanEnglishOverview,
  isValidProviderPoster,
  normalizeMediaStatus,
  parseRuntimeMinutes,
} from '../src/lib/metadataSanitize.ts';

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
  };
  return map[first] ?? '';
}

async function enrichItem(item) {
  const key = `${item.type}:${item.id}`;
  const row = await fetchJson(`${INFO_ORIGIN}/${item.type}/${item.id}.json`);
  const entry = {};

  if (row && row.status_code === 200 && row.type === item.type) {
    const liveTitle = typeof row.title === 'string' ? cleanProviderTitle(row.title, row.year).title : '';
    const localNorm = cleanProviderTitle(item.title, item.year).title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const liveNorm = liveTitle.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const yearClose = !item.year || !row.year || Math.abs(item.year - Number(row.year)) <= 2;
    const titleMatches = Boolean(
      liveNorm &&
      yearClose &&
      (liveNorm === localNorm || liveNorm.includes(localNorm) || localNorm.includes(liveNorm))
    );

    if (!titleMatches) {
      return [key, entry];
    }

    if (typeof row.poster === 'string' && isValidProviderPoster(row.poster)) {
      if (!item.posterPath?.startsWith('/assets/media/')) {
        entry.poster = row.poster;
      }
    }

    const liveRating = typeof row.imdb_rating === 'number' || typeof row.imdb_rating === 'string'
      ? Number(row.imdb_rating)
      : NaN;
    if (Number.isFinite(liveRating) && liveRating > 0 && liveRating <= 10) {
      entry.rating = Math.round(liveRating * 10) / 10;
    }

    const imdbId = typeof row.imdb_id === 'string' && /^tt\d{5,12}$/.test(row.imdb_id) ? row.imdb_id : null;
    if (imdbId) {
      const kind = item.type === 'movie' ? 'movie' : 'series';
      const cm = await fetchJson(`${CINEMETA_ORIGIN}/${kind}/${imdbId}.json`);
      const meta = cm?.meta;
      if (meta && typeof meta === 'object' && meta.imdb_id === imdbId) {
        if (!item.runtime && meta.runtime) {
          const rt = parseRuntimeMinutes(meta.runtime);
          if (rt) entry.runtime = rt;
        }
        if ((!item.genres || item.genres.length <= 1) && Array.isArray(meta.genres) && meta.genres.length > 0) {
          const genres = canonicalGenreList(meta.genres.filter((g) => typeof g === 'string'));
          if (item.isAnime && !genres.includes('Animation')) genres.unshift('Animation');
          if (genres.length > item.genres.length) entry.genres = genres;
        }
        if (!item.overview && typeof meta.description === 'string' && isCleanEnglishOverview(meta.description)) {
          entry.overview = meta.description.trim().slice(0, 1200);
        }
        if (item.type === 'tv' && !item.status && typeof meta.status === 'string') {
          const st = normalizeMediaStatus(meta.status, 'tv', false);
          if (st) entry.status = st;
        }
        if (!item.country && typeof meta.country === 'string') {
          const cc = normalizeCountryName(meta.country);
          if (cc) entry.country = cc;
        }
        if (!(CAST_BY_TITLE_KEY[key]?.length > 0) && Array.isArray(meta.cast) && meta.cast.length > 0) {
          const cast = meta.cast
            .filter((n) => typeof n === 'string' && n.trim().length > 0)
            .slice(0, 12)
            .map((n) => n.trim());
          if (cast.length > 0) entry.cast = cast;
        }
        if (!(DIRECTORS_BY_TITLE_KEY[key]?.length > 0) && Array.isArray(meta.director) && meta.director.length > 0) {
          const dirs = meta.director
            .filter((n) => typeof n === 'string' && n.trim().length > 0)
            .slice(0, 4)
            .map((n) => n.trim());
          if (dirs.length > 0) entry.directors = dirs;
        }
      }
    }
  } else {
    console.log(`MISSING_ON_VIDSRC ${key}: ${item.title}`);
  }

  return [key, entry];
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
  const content = `// Generated by scripts/sync-catalog-metadata.mjs
export interface CatalogEnrichmentEntry {
  poster?: string;
  rating?: number;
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
  await writeFile(OUTPUT, content, 'utf8');
  console.log(`Wrote ${results.size} enriched entries to ${OUTPUT}`);
}

main();
