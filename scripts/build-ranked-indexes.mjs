#!/usr/bin/env node
// Builds the ranked list indexes used by /movies, /shows, /api/list and the home
// rails. See docs/ranked-scaling-plan.md for the gate and ranking rules.
//
// Usage:
//   node --experimental-strip-types --experimental-loader ./scripts/ts-resolve-loader.mjs \
//     scripts/build-ranked-indexes.mjs [--full-scan] [--limit N] [--concurrency N]
//
// Default mode is bounded but wide: curated catalogue + provider latest feeds +
// many pages of TMDB popular / top-rated / now-playing / airing-today lists +
// per-language Indian discover lists. --full-scan walks every provider ID and is
// meant for the production cron, never for a sandbox.
//
// TMDB_API_KEY is read from the environment. It is never logged, written to the
// cache or included in error messages.

import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { ALL_MEDIA_ITEMS } from '../src/data/catalog.ts';

const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(name);
const argValue = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] && !args[index + 1].startsWith('--')
    ? args[index + 1]
    : fallback;
};

const FROM_INDEX = argValue('--from-index', '').trim();
const API_KEY = (process.env.TMDB_API_KEY ?? '').trim();
if (!API_KEY && !FROM_INDEX) {
  console.error(
    'TMDB_API_KEY is missing — ranked index build aborted; set it in the server environment.'
  );
  process.exit(1);
}
if (/\s/.test(API_KEY)) {
  console.error('TMDB_API_KEY is malformed — ranked index build aborted.');
  process.exit(1);
}

const FULL_SCAN = hasFlag('--full-scan');
const LIMIT = Math.max(0, Number(argValue('--limit', '0')) || 0);
const CONCURRENCY = Math.max(1, Number(argValue('--concurrency', FULL_SCAN ? '40' : '16')) || 16);
const LIST_CONCURRENCY = Math.max(1, Number(argValue('--list-concurrency', '8')) || 8);
const MAX_CANDIDATES = Math.max(0, Number(argValue('--max-candidates', '25000')) || 25000);
const OUT_DIR = path.resolve(process.cwd(), argValue('--out', 'src/data/ranked'));
const CACHE_PATH = path.resolve(process.cwd(), argValue('--cache', 'temp/ranked/tmdb-cache.jsonl'));
const METRICS_PATH = path.resolve(process.cwd(), argValue('--metrics', 'src/data/tmdbMetrics.generated.ts'));
const SNAPSHOT_PATH = path.resolve(process.cwd(), 'temp/ranked/trending-snapshots.json');
const SNAPSHOT_DAYS = 7;
const TOP_LIMIT = 5000;
const LATEST_LIMIT = 2000;
const TMDB = (process.env.TMDB_BASE_URL ?? 'https://api.themoviedb.org/3').replace(/\/+$/, '');
const IMAGE = 'https://image.tmdb.org/t/p/w500';
const PRIOR_RATING = 7.0;
// Heavy shrinkage: a title needs a deep vote history before its raw average can
// pull the weighted score above the prior. This keeps 10-vote flukes out.
const PRIOR_VOTES = { movie: 3000, tv: 1500 };
const SNAPSHOT_DATE = new Date().toISOString().slice(0, 10);
const INDIAN_LANGUAGES = ['hi', 'ta', 'te', 'ml', 'kn', 'bn', 'mr', 'pa'];
const LATEST_WINDOW_MONTHS = 18;
const LATEST_MIN_VOTES = 20;
const LATEST_MIN_RATING = 5;


const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function tmdbUrl(pathname, params = {}) {
  const url = new URL(TMDB + pathname);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  if (API_KEY.length < 60) url.searchParams.set('api_key', API_KEY);
  return url;
}

async function tmdbFetch(pathname, params = {}) {
  const url = tmdbUrl(pathname, params);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    let response;
    try {
      response = await fetch(url, {
        headers: API_KEY.length >= 60
          ? { Authorization: `Bearer ${API_KEY}`, Accept: 'application/json' }
          : { Accept: 'application/json' },
        signal: AbortSignal.timeout(20_000),
      });
    } catch {
      if (attempt === 2) return { status: 0, data: null };
      await sleep(750 * (attempt + 1));
      continue;
    }
    if (response.status === 401) {
      throw new Error('TMDB_API_KEY was rejected (401) — ranked index build aborted.');
    }
    if (response.status === 404) return { status: 404, data: null };
    if (response.status === 429 || response.status >= 500) {
      if (attempt === 2) return { status: response.status, data: null };
      await sleep(1000 * (attempt + 1));
      continue;
    }
    if (!response.ok) return { status: response.status, data: null };
    try {
      return { status: 200, data: await response.json() };
    } catch {
      return { status: 0, data: null };
    }
  }
  return { status: 0, data: null };
}

function round(value, places) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function firstCountry(raw, type) {
  if (type === 'tv' && Array.isArray(raw.origin_country)) {
    return raw.origin_country.find((code) => typeof code === 'string' && /^[A-Z]{2}$/.test(code)) ?? '';
  }
  if (Array.isArray(raw.production_countries)) {
    return raw.production_countries
      .map((entry) => (typeof entry?.iso_3166_1 === 'string' ? entry.iso_3166_1 : ''))
      .find((code) => /^[A-Z]{2}$/.test(code)) ?? '';
  }
  return '';
}

function compactRecord(data, type) {
  if (!data || typeof data !== 'object') return null;
  const id = Number(data.id);
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const title = String(type === 'movie' ? data.title ?? '' : data.name ?? '').trim().slice(0, 200);
  const date = String(type === 'movie' ? data.release_date ?? '' : data.first_air_date ?? '').trim();
  const year = /^\d{4}/.test(date) ? Number(date.slice(0, 4)) : 0;
  const genres = Array.isArray(data.genres)
    ? data.genres.map((entry) => String(entry?.name ?? '').trim()).filter(Boolean).slice(0, 6)
    : [];
  const language = typeof data.original_language === 'string' ? data.original_language.toLowerCase() : '';
  const country = firstCountry(data, type);
  const runtime = type === 'movie'
    ? (Number.isFinite(Number(data.runtime)) && Number(data.runtime) > 0 ? Math.round(Number(data.runtime)) : null)
    : (Array.isArray(data.episode_run_time) && Number(data.episode_run_time[0]) > 0
      ? Math.round(Number(data.episode_run_time[0]))
      : null);
  return {
    id,
    type,
    title,
    year,
    releaseDate: /^\d{4}-\d{2}-\d{2}/.test(date) ? date.slice(0, 10) : '',
    rating: Number.isFinite(Number(data.vote_average)) ? round(Number(data.vote_average), 1) : 0,
    voteCount: Number.isFinite(Number(data.vote_count)) ? Math.max(0, Math.round(Number(data.vote_count))) : 0,
    popularity: Number.isFinite(Number(data.popularity)) ? round(Number(data.popularity), 2) : 0,
    posterPath: typeof data.poster_path === 'string' && data.poster_path ? IMAGE + data.poster_path : null,
    genres,
    language,
    country,
    runtime,
    seasons: type === 'tv' && Number.isFinite(Number(data.number_of_seasons))
      ? Math.max(0, Math.round(Number(data.number_of_seasons)))
      : 0,
    adult: data.adult === true,
    status: typeof data.status === 'string' ? data.status : '',
  };
}

function recordKey(type, id) {
  return `${type}:${id}`;
}

/**
 * Re-rank mode (--from-index): rebuilds the lists from the cards already in the
 * committed indexes. Lets a rule change (vote floor, genre exclusions) ship
 * without a TMDB key; it never adds new titles.
 */
async function loadCardsFromIndex(dir) {
  const byKey = new Map();
  for (const sort of ['popular', 'top-rated', 'trending', 'latest']) {
    for (const type of ['movie', 'tv']) {
      const file = path.resolve(dir, `${sort}-${type}.json`);
      if (!existsSync(file)) continue;
      let payload;
      try {
        payload = JSON.parse(await readFile(file, 'utf8'));
      } catch {
        continue;
      }
      const items = Array.isArray(payload?.items) ? payload.items : [];
      items.forEach((card, index) => {
        if (!card || (card.type !== 'movie' && card.type !== 'tv')) return;
        const key = recordKey(card.type, card.id);
        const existing = byKey.get(key);
        if (existing) {
          if (sort === 'trending' && !existing.trendRank) existing.trendRank = index + 1;
          return;
        }
        byKey.set(key, {
          ...card,
          adult: false,
          status: '',
          trendRank: sort === 'trending' ? index + 1 : 0,
          feedRank: 0,
        });
      });
    }
  }
  return [...byKey.values()];
}

async function loadCache() {
  const map = new Map();
  if (!existsSync(CACHE_PATH)) return map;
  const body = await readFile(CACHE_PATH, 'utf8');
  for (const line of body.split('\n')) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line);
      if (row && typeof row.k === 'string') map.set(row.k, row);
    } catch {
      // A truncated final line from an interrupted run is skipped.
    }
  }
  return map;
}

async function loadDeadIds() {
  const dead = new Set();
  const files = [
    'temp/bulk-provider-cache.jsonl',
    'temp/bulk-movies-cache.jsonl',
    'temp/bulk-tv-cache.jsonl',
  ];
  for (const file of files) {
    if (!existsSync(file)) continue;
    const body = await readFile(file, 'utf8');
    for (const line of body.split('\n')) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        const type = row.type === 'tv' ? 'tv' : 'movie';
        if (!Number.isSafeInteger(row.id)) continue;
        if (row.http !== undefined && row.http !== 200) dead.add(recordKey(type, row.id));
        else if (row.unavailable === true || row.ok === false) dead.add(recordKey(type, row.id));
      } catch {
        // Ignore a partial line.
      }
    }
  }
  return dead;
}

async function loadProviderIndex(type) {
  const file = path.resolve('src/data/provider-index', `${type}.txt`);
  if (!existsSync(file)) return [];
  const body = await readFile(file, 'utf8');
  return body
    .trim()
    .split(/\s+/)
    .map(Number)
    .filter((id) => Number.isSafeInteger(id) && id > 0);
}

async function latestFeedIds(type) {
  const feed = type === 'movie' ? 'movies' : 'tvshows';
  const ids = [];
  for (let page = 1; page <= 3; page += 1) {
    try {
      const response = await fetch(`https://vidsrc.sh/${feed}/latest/page-${page}.json`, {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) break;
      const data = await response.json();
      if (!Array.isArray(data?.result)) break;
      for (const row of data.result) {
        const id = Number(row?.tmdb_id);
        if (Number.isSafeInteger(id) && id > 0) ids.push(id);
      }
    } catch {
      break;
    }
  }
  return ids;
}

let listRequests = 0;

/** Fetches several pages of a TMDB list with a bounded number in flight. */
async function tmdbListPages(pathname, pages, params = {}) {
  const rows = [];
  let cursor = 1;
  const worker = async () => {
    while (true) {
      const page = cursor;
      cursor += 1;
      if (page > pages) return;
      const { status, data } = await tmdbFetch(pathname, { ...params, page });
      listRequests += 1;
      if (status !== 200 || !Array.isArray(data?.results)) {
        if (page === 1) return; // An unknown/blocked list should not stall the run.
        continue;
      }
      for (const entry of data.results) {
        const id = Number(entry?.id);
        if (Number.isSafeInteger(id) && id > 0) rows.push({ id, typeHint: entry.media_type });
      }
      const totalPages = Number(data.total_pages);
      if (Number.isFinite(totalPages) && page >= Math.min(pages, totalPages)) {
        // Nothing beyond the last page exists; drain the remaining workers fast.
        cursor = pages + 1;
        return;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(LIST_CONCURRENCY, pages) }, worker));
  return rows;
}

const MOVIE_DISCOVERY_LISTS = [
  { path: '/movie/popular', pages: 100 },
  { path: '/movie/top_rated', pages: 100 },
  { path: '/movie/now_playing', pages: 20 },
  { path: '/movie/upcoming', pages: 10 },
  { path: '/trending/movie/day', pages: 20, trend: true },
  { path: '/trending/movie/week', pages: 20, trend: true },
];

const TV_DISCOVERY_LISTS = [
  { path: '/tv/popular', pages: 100 },
  { path: '/tv/top_rated', pages: 100 },
  { path: '/tv/airing_today', pages: 20 },
  { path: '/tv/on_the_air', pages: 20 },
  { path: '/trending/tv/day', pages: 20, trend: true },
  { path: '/trending/tv/week', pages: 20, trend: true },
];

async function collectCandidates() {
  const candidates = new Map();
  let trendCounter = 0;
  const add = (type, id, meta = {}) => {
    const key = recordKey(type, id);
    const existing = candidates.get(key);
    if (existing) {
      if (meta.trendRank && (!existing.trendRank || meta.trendRank < existing.trendRank)) {
        existing.trendRank = meta.trendRank;
      }
      if (meta.feedRank && (!existing.feedRank || meta.feedRank < existing.feedRank)) {
        existing.feedRank = meta.feedRank;
      }
      return;
    }
    candidates.set(key, { type, id, trendRank: meta.trendRank ?? 0, feedRank: meta.feedRank ?? 0 });
  };

  // Every emitted card must resolve on a detail page, so TMDB/discovery lists
  // are intersected with the local provider ID index. Curated records are
  // provider-backed already and are always kept.
  const [providerMovies, providerShows] = await Promise.all([
    loadProviderIndex('movie'),
    loadProviderIndex('tv'),
  ]);
  const providerIds = {
    movie: new Set(providerMovies),
    tv: new Set(providerShows),
  };
  const addDiscovered = (type, rows, meta = {}) => {
    for (const row of rows) {
      if (!providerIds[type].has(row.id)) continue;
      add(type, row.id, meta.trend ? { trendRank: ++trendCounter } : meta);
    }
  };

  add('movie', ALL_MEDIA_ITEMS.filter((item) => item.type === 'movie').map((item) => item.id));
  add('tv', ALL_MEDIA_ITEMS.filter((item) => item.type === 'tv').map((item) => item.id));

  if (FULL_SCAN) {
    add('movie', providerMovies);
    add('tv', providerShows);
    return LIMIT > 0 ? [...candidates.values()].slice(0, LIMIT) : [...candidates.values()];
  }

  const feedMovies = await latestFeedIds('movie');
  const feedShows = await latestFeedIds('tv');
  feedMovies.forEach((id, index) => {
    if (providerIds.movie.has(id)) add('movie', id, { feedRank: index + 1 });
  });
  feedShows.forEach((id, index) => {
    if (providerIds.tv.has(id)) add('tv', id, { feedRank: index + 1 });
  });

  // Wide global lists: many pages each so Popular / Top Rated can hold thousands.
  for (const list of MOVIE_DISCOVERY_LISTS) {
    const rows = await tmdbListPages(list.path, list.pages);
    addDiscovered('movie', rows, { trend: list.trend });
  }
  for (const list of TV_DISCOVERY_LISTS) {
    const rows = await tmdbListPages(list.path, list.pages);
    addDiscovered('tv', rows, { trend: list.trend });
  }

  // Indian cinema: per-language discover lists, so Hindi/Tamil/Telugu/Malayalam/
  // Kannada/Bengali/Marathi/Punjabi films and series are represented.
  const indianRequests = [];
  for (const language of INDIAN_LANGUAGES) {
    indianRequests.push(
      tmdbListPages('/discover/movie', 25, {
        with_original_language: language,
        sort_by: 'popularity.desc',
        'vote_count.gte': 20,
        include_adult: false,
      }).then((rows) => addDiscovered('movie', rows)),
      tmdbListPages('/discover/tv', 25, {
        with_original_language: language,
        sort_by: 'popularity.desc',
        'vote_count.gte': 10,
        include_adult: false,
      }).then((rows) => addDiscovered('tv', rows))
    );
  }
  // Two at a time: each discover list is already page-parallel.
  for (let index = 0; index < indianRequests.length; index += 2) {
    await Promise.all(indianRequests.slice(index, index + 2));
  }

  const list = [...candidates.values()];
  // The global cap is applied round-robin across movies and shows. A plain
  // slice would let the (much larger) movie pool consume the whole budget and
  // leave Popular/Trending shows at a few hundred titles.
  let capped = list;
  if (MAX_CANDIDATES > 0 && list.length > MAX_CANDIDATES) {
    const movies = list.filter((entry) => entry.type === 'movie');
    const shows = list.filter((entry) => entry.type === 'tv');
    const balanced = [];
    const share = Math.ceil(MAX_CANDIDATES / 2);
    const movieTake = Math.min(movies.length, share);
    balanced.push(...movies.slice(0, movieTake));
    const showTake = Math.min(shows.length, MAX_CANDIDATES - movieTake);
    balanced.push(...shows.slice(0, showTake));
    if (balanced.length < MAX_CANDIDATES) {
      const remaining = MAX_CANDIDATES - balanced.length;
      balanced.push(...movies.slice(movieTake, movieTake + remaining));
    }
    capped = balanced;
  }
  const movieCount = capped.filter((entry) => entry.type === 'movie').length;
  console.log(
    `Candidate pool: ${capped.length} provider-backed IDs (${movieCount} movies, ${capped.length - movieCount} shows; ${listRequests} list pages fetched, ${list.length - capped.length} over the cap).`
  );
  return LIMIT > 0 ? capped.slice(0, LIMIT) : capped;
}


function animeClassified(record) {
  return record.language === 'ja' && record.genres.some((genre) => genre.toLowerCase() === 'animation');
}

function gateReasons(record) {
  const reasons = new Set();
  if (record.adult) reasons.add('adult');
  if (animeClassified(record)) reasons.add('anime');
  if (!record.posterPath) reasons.add('no-poster');
  if (!(record.rating > 0)) reasons.add('no-rating');
  if (!(record.voteCount >= 1)) reasons.add('no-votes');
  if (!record.title || !record.year) reasons.add('no-metadata');
  if (record.genres.length === 0) reasons.add('no-genres');
  if (record.releaseDate && record.releaseDate > SNAPSHOT_DATE) reasons.add('upcoming');
  return [...reasons];
}

function popularityScore(record) {
  return record.popularity * Math.log10(10 + record.voteCount);
}

const EXCLUDED_SHOW_GENRES = new Set(['talk', 'news', 'soap']);
const TOP_RATED_MIN_VOTES = { movie: 3000, tv: 1000 };
// Hard floor on the weighted score so the 2.5-6.0 tail can never appear.
const TOP_RATED_FLOOR = 7.0;

function isLowQualityShow(record) {
  return record.type === 'tv' && record.genres.some((genre) => EXCLUDED_SHOW_GENRES.has(genre.toLowerCase()));
}

function weightedRating(record) {
  const m = PRIOR_VOTES[record.type] ?? 500;
  const v = record.voteCount;
  return (v / (v + m)) * record.rating + (m / (v + m)) * PRIOR_RATING;
}

function topRatedEligible(record) {
  return (
    record.voteCount >= (TOP_RATED_MIN_VOTES[record.type] ?? 500) &&
    weightedRating(record) >= TOP_RATED_FLOOR
  );
}

function monthsAgo(months) {
  const now = new Date();
  const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - months, now.getUTCDate()));
  return date.toISOString().slice(0, 10);
}

function latestEligible(record) {
  if (!record.releaseDate) return false;
  if (record.releaseDate > SNAPSHOT_DATE) return false;
  if (record.releaseDate < monthsAgo(LATEST_WINDOW_MONTHS)) return false;
  return record.voteCount >= LATEST_MIN_VOTES && record.rating >= LATEST_MIN_RATING;
}

function decadeOf(year) {
  return String(Math.floor(year / 10) * 10);
}

function buildFacets(items) {
  const tally = (values) => {
    const counts = new Map();
    for (const value of values) {
      if (!value) continue;
      counts.set(value, (counts.get(value) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value));
  };
  return {
    genres: tally(items.flatMap((item) => item.genres)),
    languages: tally(items.map((item) => item.language)),
    countries: tally(items.map((item) => item.country)),
    decades: tally(items.map((item) => decadeOf(item.year))).sort(
      (a, b) => Number(b.value) - Number(a.value)
    ),
  };
}

function toCard(record, rankScore) {
  return {
    id: record.id,
    type: record.type,
    title: record.title,
    year: record.year,
    releaseDate: record.releaseDate,
    rating: record.rating,
    voteCount: record.voteCount,
    popularity: record.popularity,
    posterPath: record.posterPath,
    genres: record.genres,
    language: record.language,
    country: record.country,
    runtime: record.runtime,
    seasons: record.seasons,
    rankScore: round(rankScore, 4),
  };
}

function ranked(records, sort, snapshot) {
  // Talk, news and soap shows are excluded from every ranked show list, so the
  // homepage rails and the Popular/Trending pages cannot be headed by daytime
  // TV. They stay searchable and remain in the full library.
  const pool = sort === 'latest' ? records : records.filter((record) => !isLowQualityShow(record));

  let eligible;
  if (sort === 'top-rated') {
    eligible = pool.filter(topRatedEligible);
  } else if (sort === 'latest') {
    eligible = pool.filter(latestEligible);
  } else {
    eligible = pool;
  }

  let scored;
  let basis = null;
  if (sort === 'popular') {
    scored = eligible.map((record) => ({ record, score: popularityScore(record) }));
  } else if (sort === 'top-rated') {
    scored = eligible.map((record) => ({ record, score: weightedRating(record) }));
  } else if (sort === 'latest') {
    scored = eligible.map((record) => ({
      record,
      score: record.releaseDate ? Date.parse(record.releaseDate) : Number.NEGATIVE_INFINITY,
    }));
  } else {
    const previous = snapshot.previous;
    basis = previous ? 'delta' : 'trending-signal';
    scored = eligible.map((record) => {
      if (previous) {
        const before = previous?.[record.type]?.[record.id];
        if (typeof before === 'number') {
          return { record, score: record.popularity - before };
        }
        // A title that did not exist in the previous snapshot has no delta; it
        // ranks by its current momentum proxy instead of jumping to the top.
        return { record, score: record.popularity / Math.log10(10 + record.voteCount) };
      }
      // Before two snapshots exist: TMDB's own daily/weekly trending order is
      // the recent-momentum signal, with popularity breaking ties. This is not
      // a reordered copy of Popular.
      const trendSignal = record.trendRank > 0 ? 600 - Math.min(record.trendRank, 600) : 0;
      return { record, score: trendSignal * 500 + record.popularity };
    });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (sort === 'top-rated') {
      if (b.record.voteCount !== a.record.voteCount) return b.record.voteCount - a.record.voteCount;
    }
    if (b.record.popularity !== a.record.popularity) return b.record.popularity - a.record.popularity;
    if (b.record.year !== a.record.year) return b.record.year - a.record.year;
    return a.record.id - b.record.id;
  });

  const limit = sort === 'latest' ? LATEST_LIMIT : TOP_LIMIT;
  return {
    basis,
    items: scored.slice(0, limit).map(({ record, score }) => toCard(record, score)),
  };
}

async function loadSnapshots() {
  if (!existsSync(SNAPSHOT_PATH)) return { days: {} };
  try {
    const parsed = JSON.parse(await readFile(SNAPSHOT_PATH, 'utf8'));
    return parsed && typeof parsed.days === 'object' ? parsed : { days: {} };
  } catch {
    return { days: {} };
  }
}

function previousSnapshot(days) {
  const earlier = Object.keys(days).filter((day) => day < SNAPSHOT_DATE).sort().reverse();
  return earlier.length ? { date: earlier[0], data: days[earlier[0]] } : null;
}

function writeJson(file, payload) {
  return writeFile(file, JSON.stringify(payload) + '\n', 'utf8');
}

async function main() {
  if (FROM_INDEX) {
    // No API key needed: re-apply the current gate and ranking rules to cards
    // that are already in the committed indexes.
    console.log(`Mode: re-rank ${FROM_INDEX}`);
  } else {
    console.log(`Mode: ${FULL_SCAN ? 'full scan' : 'bounded'} | concurrency ${CONCURRENCY}`);
  }
  const [deadIds, cache] = await Promise.all([loadDeadIds(), loadCache()]);
  const candidates = FROM_INDEX ? [] : await collectCandidates();
  if (!FROM_INDEX) {
    console.log(`Candidates: ${candidates.length} | cache hits available: ${cache.size} | dead IDs: ${deadIds.size}`);
  }
  if (LIMIT > 0) console.log(`Limited to ${LIMIT} candidates by --limit.`);

  await mkdir(path.dirname(CACHE_PATH), { recursive: true });
  const stream = createWriteStream(CACHE_PATH, { flags: 'a' });

  const records = [];
  const metrics = new Map();
  const rejected = new Map();
  let fetched = 0;
  let cacheHits = 0;
  let failed = 0;
  let cursor = 0;

  const worker = async () => {
    while (true) {
      const index = cursor;
      cursor += 1;
      if (index >= candidates.length) return;
      const { type, id } = candidates[index];
      const key = recordKey(type, id);
      if (deadIds.has(key)) {
        rejected.set('dead', (rejected.get('dead') ?? 0) + 1);
        continue;
      }

      let record = null;
      const cached = cache.get(key);
      if (cached && cached.ok && cached.data) {
        cacheHits += 1;
        record = cached.data;
      } else if (cached && !cached.ok && typeof cached.ts === 'number' && Date.now() - cached.ts < 7 * 86_400_000) {
        cacheHits += 1;
        failed += 1;
        continue;
      } else {
        const { status, data } = await tmdbFetch(`/${type}/${id}`);
        fetched += 1;
        if (status === 200) {
          record = compactRecord(data, type);
          if (!record) {
            failed += 1;
            stream.write(JSON.stringify({ k: key, ok: false, ts: Date.now() }) + '\n');
            continue;
          }
          stream.write(JSON.stringify({ k: key, ok: true, ts: Date.now(), data: record }) + '\n');
        } else {
          failed += 1;
          stream.write(JSON.stringify({ k: key, ok: false, ts: Date.now(), status }) + '\n');
          continue;
        }
      }

      metrics.set(key, { rating: record.rating, voteCount: record.voteCount });
      const reasons = gateReasons(record);
      if (reasons.length) {
        for (const reason of reasons) rejected.set(reason, (rejected.get(reason) ?? 0) + 1);
        continue;
      }
      record.trendRank = candidates[index].trendRank ?? 0;
      record.feedRank = candidates[index].feedRank ?? 0;
      records.push(record);
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  await new Promise((resolve) => stream.end(resolve));

  if (FROM_INDEX) {
    const source = await loadCardsFromIndex(FROM_INDEX);
    for (const record of source) {
      const reasons = gateReasons(record);
      if (reasons.length) {
        for (const reason of reasons) rejected.set(reason, (rejected.get(reason) ?? 0) + 1);
        continue;
      }
      records.push(record);
    }
    console.log(`Re-rank source: ${source.length} titles, ${records.length} after the gate.`);
  }

  const snapshots = await loadSnapshots();
  const previous = previousSnapshot(snapshots.days);
  const snapshot = { previous: previous?.data ?? null };

  await mkdir(OUT_DIR, { recursive: true });
  const generatedAt = new Date().toISOString();
  const totals = { popular: 0, 'top-rated': 0, trending: 0, latest: 0 };
  const listSizes = {};
  const byType = { movie: [], tv: [] };
  for (const record of records) byType[record.type]?.push(record);

  for (const type of ['movie', 'tv']) {
    for (const sort of ['popular', 'top-rated', 'trending', 'latest']) {
      const { items, basis } = ranked(byType[type], sort, snapshot);
      const payload = {
        version: 1,
        sort,
        type,
        generatedAt,
        snapshotDate: SNAPSHOT_DATE,
        previousSnapshotDate: sort === 'trending' ? previous?.date ?? null : null,
        basis,
        total: items.length,
        facets: buildFacets(items),
        items,
      };
      await writeJson(path.join(OUT_DIR, `${sort}-${type}.json`), payload);
      totals[sort] += items.length;
      listSizes[`${sort}-${type}`] = items.length;
      console.log(`  ${sort}-${type}: ${items.length} titles (gate pass: ${byType[type].length})`);
    }
  }

  // Record today's popularity so the next run can emit a real delta.
  const snapshotDay = {};
  for (const type of ['movie', 'tv']) {
    snapshotDay[type] = {};
    for (const record of byType[type]) snapshotDay[type][record.id] = record.popularity;
  }
  snapshots.days[SNAPSHOT_DATE] = snapshotDay;
  const keep = Object.keys(snapshots.days).sort().slice(-SNAPSHOT_DAYS);
  snapshots.updatedAt = generatedAt;
  snapshots.days = Object.fromEntries(keep.map((day) => [day, snapshots.days[day]]));
  await mkdir(path.dirname(SNAPSHOT_PATH), { recursive: true });
  await writeJson(SNAPSHOT_PATH, snapshots);

  // Curated records are always candidates, so their TMDB metrics are on hand
  // even when the gate rejected the card. Persisting them lets detail pages and
  // search show the same vote count the ranked lists do.
  if (metrics.size > 0) {
    const curatedKeys = new Set(ALL_MEDIA_ITEMS.map((item) => recordKey(item.type, item.id)));
    const curatedMetrics = {};
    for (const key of [...curatedKeys].sort()) {
      const value = metrics.get(key);
      if (value) curatedMetrics[key] = value;
    }
    await mkdir(path.dirname(METRICS_PATH), { recursive: true });
    await writeFile(
      METRICS_PATH,
      '// Generated by scripts/build-ranked-indexes.mjs — do not edit by hand.\n' +
        '// TMDB score/vote metrics for curated records, captured at build time so the\n' +
        '// whole site can use one vote source. Regenerated by the next index build.\n' +
        `export const TMDB_METRICS: Record<string, { rating: number; voteCount: number }> = ${JSON.stringify(curatedMetrics)};\n`,
      'utf8'
    );
    console.log(
      `TMDB metrics written for ${Object.keys(curatedMetrics).length} of ${curatedKeys.size} curated records.`
    );
  } else {
    console.log('TMDB metrics left unchanged (no fresh TMDB responses in this run).');
  }

  const topRatedMovies = JSON.parse(
    await readFile(path.join(OUT_DIR, 'top-rated-movie.json'), 'utf8')
  ).items;
  const topRatedShows = JSON.parse(
    await readFile(path.join(OUT_DIR, 'top-rated-tv.json'), 'utf8')
  ).items;

  console.log(
    `Fetched ${fetched} | cache hits ${cacheHits} | failed ${failed} | eligible ${records.length}`
  );
  console.log(
    `Rejected: ${[...rejected.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(' | ') || 'none'}`
  );
  console.log(
    `Index sizes: popular ${totals.popular} | top-rated ${totals['top-rated']} | trending ${totals.trending} | latest ${totals.latest}`
  );
  console.log(
    `Trending basis: ${previous ? `delta vs ${previous.date}` : 'trending-signal (TMDB daily/weekly trending order until a second snapshot exists)'}`
  );

  // The audit target is 2,000 movies and 1,000 shows in Popular and Trending.
  // When a list is short, print the actual limiting factor instead of leaving a
  // small list unexplained.
  const TARGETS = {
    'popular-movie': 2000,
    'trending-movie': 2000,
    'popular-tv': 1000,
    'trending-tv': 1000,
  };
  const candidateCounts = { movie: 0, tv: 0 };
  for (const candidate of candidates) candidateCounts[candidate.type] += 1;
  if (FROM_INDEX) {
    candidateCounts.movie = byType.movie.length;
    candidateCounts.tv = byType.tv.length;
  }
  const targetLines = Object.entries(TARGETS).map(([list, target]) => {
    const size = listSizes[list] ?? 0;
    if (size >= target) return `${list} ${size}/${target} OK`;
    const type = list.endsWith('-movie') ? 'movie' : 'tv';
    const gate = byType[type].length;
    const pool = candidateCounts[type];
    const limiter = FROM_INDEX
      ? `re-ranked the existing index only (${pool} ${type} titles); rerun with TMDB_API_KEY to widen`
      : pool < target
        ? `only ${pool} ${type} candidates (raise --max-candidates or run --full-scan)`
        : gate < target
          ? `gate passed ${gate} of ${pool} ${type} candidates (artwork/score/votes/genres)`
          : `${gate} eligible ${type} titles`;
    return `${list} ${size}/${target} SHORT — ${limiter}`;
  });
  console.log(`Target check: ${targetLines.join(' | ')}`);

  for (const [label, items] of [['movies', topRatedMovies], ['shows', topRatedShows]]) {
    console.log(`\nTop Rated ${label} (top ${Math.min(20, items.length)}):`);
    items.slice(0, 20).forEach((item, index) => {
      console.log(
        `${String(index + 1).padStart(2)}. ${item.title} (${item.year}) — ${item.rating.toFixed(1)} · ${item.voteCount.toLocaleString('en-US')} votes`
      );
    });
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : 'Ranked index build failed.');
  process.exit(1);
});
