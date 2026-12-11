import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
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

const FILE = new URL('../src/data/catalogExtra.generated.ts', import.meta.url);
const UNENRICHED_REPORT = new URL('../reports/unenriched-titles.json', import.meta.url);
const INFO = 'https://vidsrc.sh/info';
const CINEMETA = 'https://v3-cinemeta.strem.io/meta';
const TVMAZE = 'https://api.tvmaze.com';
const CONCURRENCY = 6;

export const PORTUGUESE = [
  { id: 598, title: 'City of God', year: 2002, genres: ['Crime', 'Drama'] },
  { id: 7347, title: 'Elite Squad', year: 2007, genres: ['Action', 'Crime', 'Drama'] },
  { id: 40423, title: 'Black Orpheus', year: 1959, genres: ['Romance', 'Drama', 'Music'] },
  { id: 666, title: 'Central Station', year: 1998, genres: ['Drama'] },
  { id: 446159, title: 'Bacurau', year: 2019, genres: ['Science Fiction', 'Thriller'] },
  { id: 377273, title: 'Aquarius', year: 2016, genres: ['Drama'] },
  { id: 237791, title: 'The Way He Looks', year: 2014, genres: ['Romance', 'Drama'] },
  { id: 310569, title: 'The Second Mother', year: 2015, genres: ['Drama'] },
  { id: 566221, title: 'The Edge of Democracy', year: 2019, genres: ['Documentary'] },
];

export const CURATED_MOVIES = [
  { id: 120, title: 'The Lord of the Rings: The Fellowship of the Ring', year: 2001, genres: ['Adventure', 'Fantasy', 'Drama'] },
  { id: 121, title: 'The Lord of the Rings: The Two Towers', year: 2002, genres: ['Adventure', 'Fantasy', 'Drama'] },
  { id: 122, title: 'The Lord of the Rings: The Return of the King', year: 2003, genres: ['Adventure', 'Fantasy', 'Drama'] },
  { id: 98, title: 'Gladiator', year: 2000, genres: ['Action', 'Drama', 'History'] },
  { id: 857, title: 'Saving Private Ryan', year: 1998, genres: ['War', 'Drama'] },
  { id: 424, title: "Schindler's List", year: 1993, genres: ['History', 'Drama', 'War'] },
  { id: 497, title: 'The Green Mile', year: 1999, genres: ['Fantasy', 'Drama', 'Crime'] },
  { id: 807, title: 'Se7en', year: 1995, genres: ['Crime', 'Thriller', 'Mystery'] },
  { id: 274, title: 'The Silence of the Lambs', year: 1991, genres: ['Crime', 'Thriller', 'Horror'] },
  { id: 769, title: 'Goodfellas', year: 1990, genres: ['Crime', 'Drama'] },
  { id: 1422, title: 'The Departed', year: 2006, genres: ['Crime', 'Thriller', 'Drama'] },
  { id: 1124, title: 'The Prestige', year: 2006, genres: ['Drama', 'Mystery', 'Thriller'] },
  { id: 77, title: 'Memento', year: 2000, genres: ['Thriller', 'Mystery'] },
  { id: 68718, title: 'Django Unchained', year: 2012, genres: ['Western', 'Drama'] },
  { id: 16869, title: 'Inglourious Basterds', year: 2009, genres: ['War', 'Drama', 'Thriller'] },
  { id: 244786, title: 'Whiplash', year: 2014, genres: ['Drama', 'Music'] },
  { id: 313369, title: 'La La Land', year: 2016, genres: ['Romance', 'Music', 'Drama'] },
  { id: 76341, title: 'Mad Max: Fury Road', year: 2015, genres: ['Action', 'Adventure', 'Science Fiction'] },
  { id: 335984, title: 'Blade Runner 2049', year: 2017, genres: ['Science Fiction', 'Thriller', 'Drama'] },
  { id: 329865, title: 'Arrival', year: 2016, genres: ['Science Fiction', 'Drama', 'Mystery'] },
  { id: 37799, title: 'The Social Network', year: 2010, genres: ['Drama'] },
  { id: 6977, title: 'No Country for Old Men', year: 2007, genres: ['Crime', 'Thriller', 'Drama'] },
  { id: 7345, title: 'There Will Be Blood', year: 2007, genres: ['Drama'] },
  { id: 106646, title: 'The Wolf of Wall Street', year: 2013, genres: ['Crime', 'Drama', 'Comedy'] },
  { id: 11324, title: 'Shutter Island', year: 2010, genres: ['Thriller', 'Mystery', 'Drama'] },
  { id: 640, title: 'Catch Me If You Can', year: 2002, genres: ['Crime', 'Drama'] },
  { id: 37165, title: 'The Truman Show', year: 1998, genres: ['Comedy', 'Drama'] },
  { id: 38, title: 'Eternal Sunshine of the Spotless Mind', year: 2004, genres: ['Romance', 'Science Fiction', 'Drama'] },
  { id: 115, title: 'The Big Lebowski', year: 1998, genres: ['Comedy', 'Crime'] },
  { id: 694, title: 'The Shining', year: 1980, genres: ['Horror', 'Thriller'] },
  { id: 62, title: '2001: A Space Odyssey', year: 1968, genres: ['Science Fiction', 'Adventure'] },
  { id: 348, title: 'Alien', year: 1979, genres: ['Horror', 'Science Fiction'] },
  { id: 280, title: 'Terminator 2: Judgment Day', year: 1991, genres: ['Action', 'Science Fiction'] },
  { id: 329, title: 'Jurassic Park', year: 1993, genres: ['Adventure', 'Science Fiction'] },
  { id: 105, title: 'Back to the Future', year: 1985, genres: ['Adventure', 'Comedy', 'Science Fiction'] },
  { id: 8587, title: 'The Lion King', year: 1994, genres: ['Animation', 'Family', 'Drama'], certification: 'G' },
  { id: 862, title: 'Toy Story', year: 1995, genres: ['Animation', 'Family', 'Comedy'], certification: 'G' },
  { id: 12, title: 'Finding Nemo', year: 2003, genres: ['Animation', 'Family', 'Adventure'], certification: 'G' },
  { id: 10681, title: 'WALL·E', year: 2008, genres: ['Animation', 'Family', 'Science Fiction'], certification: 'G' },
  { id: 14160, title: 'Up', year: 2009, genres: ['Animation', 'Family', 'Adventure'], certification: 'PG' },
  { id: 354912, title: 'Coco', year: 2017, genres: ['Animation', 'Family', 'Music'], certification: 'PG' },
  { id: 150540, title: 'Inside Out', year: 2015, genres: ['Animation', 'Family', 'Comedy'], certification: 'PG' },
  { id: 19, title: 'Metropolis', year: 1927, releaseDate: '1927-02-06', runtime: 148, genres: ['Drama', 'Science Fiction'], originalLanguage: 'de', country: 'DE' },
  { id: 402431, title: 'Wicked', year: 2024, releaseDate: '2024-11-20', runtime: 162, genres: ['Drama', 'Musical', 'Fantasy', 'Romance'], originalLanguage: 'en', country: 'US' },
];

export const catalogKey = ({ type, id }) => `${type}:${id}`;

const ENCYCLOPEDIC_OPENING_RE =
  /^[^,.]{2,60}\s+(?:is|was|are|were)\s+(?:a|an|the)\s+(?:\d{4}\b|[^.]{0,50}\b(?:film|movie|television series|TV series|sitcom|anime|manga|common year|species|genus|family|relationship|word|term|concept|offspring|author|poet|playwright|unit|element|organism|branch|process|state|form|type|kind|structure|part|novel|book|poem|painting|song|album|play|magazine|newspaper article|video game)\b)/i;
const ENCYCLOPEDIC_PHRASE_RE =
  /\b(?:directed by|written by|produced by|starring|adapted from a play|box office|grossed)\b/i;

export function isEncyclopedicOverview(text) {
  if (typeof text !== 'string' || !text.trim()) return false;
  const trimmed = text.trim();
  return ENCYCLOPEDIC_OPENING_RE.test(trimmed) || ENCYCLOPEDIC_PHRASE_RE.test(trimmed);
}

export function stripHtml(value) {
  if (!value) return '';
  return String(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeTitle(title) {
  return title.normalize('NFKD').toLowerCase()
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .replace(/['’]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .trim();
}

export function isAuditedTitle(identity, rawTitle, year) {
  if (typeof rawTitle !== 'string' || !rawTitle.trim()) return false;
  const title = normalizeTitle(cleanProviderTitle(rawTitle, year).title);
  return Boolean(title) && identity.titles.some((alias) => normalizeTitle(alias) === title);
}

export function isAuditedYear(identity, year) {
  return Number.isInteger(year) && year > 0 &&
    (year === identity.year || identity.alternateYears?.includes(year) === true);
}

export function getAuditedIdentity(item) {
  const identity = TMDB_IDENTITIES[catalogKey(item)];
  if (!identity || !isAuditedTitle(identity, item.title, item.year)) return null;
  if (item.imdbId && identity.imdbId && item.imdbId !== identity.imdbId) return null;
  if (item.year && !isAuditedYear(identity, item.year) &&
      !(item.imdbId && item.imdbId === identity.imdbId)) return null;
  return identity;
}

export async function fetchJson(url, timeout = 15_000) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': 'FlickAdda catalogue metadata' },
        signal: AbortSignal.timeout(timeout),
      });
      if (response.status === 429 || response.status === 503) {
        await new Promise((r) => setTimeout(r, 2_000 + attempt * 2_000));
        continue;
      }
      return response.ok ? await response.json() : null;
    } catch {
      return null;
    }
  }
  return null;
}

// The IMDb bridge must come from the audited TMDB identity, never from a title search
// or from the same upstream record whose identity is being checked.
export async function fetchCinemetaMeta(item) {
  const identity = getAuditedIdentity(item);
  const imdbId = identity?.imdbId ?? (typeof item.imdbId === 'string' && /^tt\d{5,12}$/.test(item.imdbId) ? item.imdbId : null);
  if (!imdbId) return null;
  const kind = item.type === 'movie' ? 'movie' : 'series';
  const result = await fetchJson(`${CINEMETA}/${kind}/${imdbId}.json`);
  const meta = result?.meta;
  return meta?.id === imdbId && meta.imdb_id === imdbId && meta.type === kind
    ? meta : null;
}

export async function fetchProviderInfo(item) {
  const identity = getAuditedIdentity(item);
  let row = await fetchJson(`${INFO}/${item.type}/${item.id}.json`);
  if ((!row || row.status_code !== 200) && (identity?.imdbId || item.imdbId)) {
    const imdbLookup = identity?.imdbId ?? item.imdbId;
    const byImdb = await fetchJson(`${INFO}/${item.type}/${imdbLookup}.json`);
    if (byImdb?.status_code === 200 && byImdb.type === item.type && Number(byImdb.tmdb_id) === item.id) {
      row = byImdb;
    }
  }
  if (row?.status_code !== 200 || row.type !== item.type || Number(row.tmdb_id) !== item.id) return null;
  if (identity) {
    if (identity.imdbId && row.imdb_id !== identity.imdbId) return null;
    return isAuditedYear(identity, Number(row.year)) && isAuditedTitle(identity, row.title, Number(row.year))
      ? row : null;
  }
  // Fallback identity verification when item is not yet in TMDB_IDENTITIES
  const liveTitle = cleanProviderTitle(String(row.title ?? ''), Number(row.year)).title;
  const localTitle = cleanProviderTitle(String(item.title ?? ''), item.year).title;
  if (!liveTitle || normalizeTitle(liveTitle) !== normalizeTitle(localTitle)) return null;
  if (item.year && row.year && Math.abs(item.year - Number(row.year)) > 1) return null;
  return row;
}

export async function fetchTvmazeShow(item) {
  if (item.type !== 'tv') return null;
  const identity = getAuditedIdentity(item);
  const imdbId = item.imdbId ?? identity?.imdbId;
  if (imdbId) {
    const show = await fetchJson(`${TVMAZE}/lookup/shows?imdb=${imdbId}`);
    return show?.externals?.imdb === imdbId ? show : null;
  }
  return null;
}

export function providerOverview(meta) {
  if (!meta?.description) return '';
  const cleaned = stripHtml(meta.description);
  if (!isCleanEnglishOverview(cleaned) || isEncyclopedicOverview(cleaned)) return '';
  return cleaned.slice(0, 1200);
}

export function validRating(value) {
  const rating = Number(value);
  return Number.isFinite(rating) && rating > 0 && rating <= 10 ? Math.round(rating * 10) / 10 : null;
}

export function hasMetadataValue(value) {
  if (typeof value === 'string') return value.trim().length > 0;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'number') return Number.isFinite(value) && value > 0;
  return value !== undefined && value !== null;
}

/**
 * Non-destructive merge: never overwrites an existing non-empty field with
 * an empty/null value. Preserves existing valid fields across re-ingestion.
 */
export function fillMissingMetadata(existing, incoming) {
  const merged = { ...existing };
  for (const [field, value] of Object.entries(incoming)) {
    if (!hasMetadataValue(value)) continue;
    if (field === 'poster' && !isValidProviderPoster(value)) continue;
    if (field === 'poster' && !isValidProviderPoster(merged.poster)) {
      merged.poster = value;
      continue;
    }
    if (field === 'genres' && Array.isArray(value) && Array.isArray(merged.genres) && value.length > merged.genres.length) {
      merged.genres = value;
      continue;
    }
    if (!hasMetadataValue(merged[field]) || (field === 'year' && merged.year === 0 && value > 0)) {
      merged[field] = value;
    }
  }
  return merged;
}

export function getIngestionGateFailures(entry, today) {
  const reasons = [];
  const cleaned = cleanProviderTitle(String(entry.title ?? ''), entry.year).title;
  if (!cleaned) reasons.push('title_missing');
  if (!Number.isInteger(entry.year) || entry.year <= 0) reasons.push('year_missing');
  if (!isValidProviderPoster(entry.poster ?? entry.posterPath)) reasons.push('poster_missing');
  const upcoming = isUpcomingItem(
    { year: entry.year ?? 0, releaseDate: entry.releaseDate ?? '', status: entry.status ?? '' },
    today
  );
  if (!upcoming && validRating(entry.rating) === null) reasons.push('rating_missing');
  if (upcoming && validRating(entry.rating) !== null) reasons.push('rating_present_for_upcoming');
  return reasons;
}

export function passesIngestionGate(entry, today) {
  return getIngestionGateFailures(entry, today).length === 0;
}

export function isMain(moduleUrl) {
  return process.argv[1] && pathToFileURL(process.argv[1]).href === moduleUrl;
}

export async function writeIfChanged(file, source, previous) {
  if (source === previous) return false;
  await writeFile(file, source, 'utf8');
  return true;
}

export function serializeExtraCatalog(entries) {
  return `import type { RawSeedItem } from './catalog';

// Maintained by scripts/ingest-catalog.mjs and scripts/enrich-catalog.mjs.
// Overviews and artwork are sourced strictly by verified provider ID (never title-based Wikipedia lookups).
export const EXTRA_CATALOG: RawSeedItem[] = ${JSON.stringify(entries, null, 2)};
`;
}

async function mapLimit(items, limit, worker) {
  const output = [];
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor++;
      output[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return output;
}

export async function enrichExtraEntry(entry) {
  const cleanEntry = { ...entry };
  // Never preserve foreign (Wikipedia/metahub) posters or encyclopedic overviews.
  if (cleanEntry.poster && !isValidProviderPoster(cleanEntry.poster)) {
    cleanEntry.poster = null;
  }
  if (cleanEntry.overview && (!isCleanEnglishOverview(cleanEntry.overview) || isEncyclopedicOverview(cleanEntry.overview))) {
    cleanEntry.overview = '';
  }

  const upcoming = isUpcomingItem({
    year: cleanEntry.year ?? 0,
    releaseDate: cleanEntry.releaseDate ?? '',
    status: cleanEntry.status ?? '',
  });
  const needsInfo = !validRating(cleanEntry.rating) || !isValidProviderPoster(cleanEntry.poster) || !cleanEntry.year;
  const needsMeta = !hasMetadataValue(cleanEntry.overview) || !hasMetadataValue(cleanEntry.runtime) ||
    !Array.isArray(cleanEntry.genres) || cleanEntry.genres.length === 0 || !hasMetadataValue(cleanEntry.country);

  const [info, meta, tvmaze] = await Promise.all([
    needsInfo ? fetchProviderInfo(cleanEntry) : null,
    needsMeta ? fetchCinemetaMeta(cleanEntry) : null,
    cleanEntry.type === 'tv' && needsMeta ? fetchTvmazeShow(cleanEntry) : null,
  ]);

  const metaGenres = Array.isArray(meta?.genres) && meta.genres.length > 0
    ? canonicalGenreList(meta.genres.filter((g) => typeof g === 'string'))
    : undefined;
  const tvmOverview = tvmaze?.summary ? stripHtml(tvmaze.summary).slice(0, 1200) : '';
  const syn = providerOverview(meta) || (isCleanEnglishOverview(tvmOverview) && !isEncyclopedicOverview(tvmOverview) ? tvmOverview : '');

  const incoming = {
    imdbId: info?.imdb_id ?? meta?.imdb_id ?? undefined,
    rating: upcoming ? null : (validRating(info?.imdb_rating) ?? validRating(meta?.imdbRating) ?? validRating(tvmaze?.rating?.average)),
    poster: isValidProviderPoster(info?.poster) ? info.poster : null,
    year: info?.year ? Number(info.year) : undefined,
    overview: syn,
    runtime: upcoming ? null : (parseRuntimeMinutes(meta?.runtime) ?? parseRuntimeMinutes(tvmaze?.averageRuntime ?? tvmaze?.runtime)),
    genres: metaGenres,
    certification: cleanEntry.certification || undefined,
    status: cleanEntry.type === 'tv'
      ? normalizeMediaStatus(meta?.status ?? tvmaze?.status, 'tv', upcoming)
      : undefined,
  };

  const merged = fillMissingMetadata(cleanEntry, incoming);
  if (upcoming) {
    merged.rating = null;
    merged.voteCount = 0;
    merged.runtime = null;
    merged.certification = '';
  }
  return merged;
}

function newMovie(item, originalLanguage, popularity) {
  return {
    ...item,
    type: 'movie',
    originalLanguage,
    popularity,
    overview: '',
    releaseDate: item.releaseDate ?? '',
    rating: null,
    voteCount: 0,
    certification: item.certification ?? '',
    runtime: item.runtime ?? null,
    status: '',
    poster: null,
    backdrop: null,
    logo: null,
    ambientColor: '#7c3aed',
    isAnime: false,
    trailerKey: null,
    shelves: [],
  };
}

export function parseExtraCatalog(source) {
  const start = source.indexOf('= [');
  const end = source.lastIndexOf('];');
  if (start < 0 || end < start) throw new Error('Unable to read existing extra catalogue');
  return JSON.parse(source.slice(start + 2, end + 1));
}

export async function writeHeldUnenrichedReport(held) {
  await mkdir(new URL('../reports/', import.meta.url), { recursive: true });
  await writeFile(UNENRICHED_REPORT, JSON.stringify({
    generatedAt: new Date().toISOString(),
    heldCount: held.length,
    items: held,
  }, null, 2), 'utf8');
}

async function main() {
  const source = await readFile(FILE, 'utf8');
  const existing = parseExtraCatalog(source);
  const enrichedExisting = await mapLimit(existing, CONCURRENCY, enrichExtraEntry);
  const byKey = new Map(enrichedExisting.map((entry) => [catalogKey(entry), entry]));
  const candidates = [
    ...PORTUGUESE.map((item) => newMovie(item, 'pt', 820)),
    ...CURATED_MOVIES.map((item) => newMovie(item, item.originalLanguage ?? 'en', 860)),
  ].filter((item) => !byKey.has(catalogKey(item)));
  const additions = await mapLimit(candidates, CONCURRENCY, enrichExtraEntry);

  const published = [];
  const held = [];
  for (const entry of [...enrichedExisting, ...additions]) {
    const failures = getIngestionGateFailures(entry);
    if (failures.length === 0) {
      published.push(entry);
    } else {
      held.push({ key: catalogKey(entry), title: entry.title, year: entry.year, type: entry.type, reasons: failures });
    }
  }

  await writeHeldUnenrichedReport(held);
  if (JSON.stringify(existing) === JSON.stringify(published)) {
    console.log(`Extra catalogue unchanged (${published.length} published, ${held.length} held)`);
    return;
  }
  await writeIfChanged(FILE, serializeExtraCatalog(published), source);
  console.log(`Wrote ${published.length} entries (${held.length} held out in reports/unenriched-titles.json)`);
}

if (isMain(import.meta.url)) main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
