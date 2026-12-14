#!/usr/bin/env node
import { RANKED_MINIMUM } from '../src/lib/rankedRelease.ts';
import { COUNTRY_OVERRIDES_BY_KEY } from '../src/lib/countries.ts';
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

import { gunzipSync, gzipSync } from 'node:zlib';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { isUpcomingItem } from '../src/lib/titleAvailability.ts';
import { isLowQualityShow } from '../src/lib/showGenres.ts';
import { ALL_MEDIA_ITEMS } from '../src/data/catalog.ts';

const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(name);
const argValue = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] && !args[index + 1].startsWith('--')
    ? args[index + 1]
    : fallback;
};

const SEED_INDEX = argValue('--seed-index', '').trim();
const LATEST_ONLY = hasFlag('--latest-only');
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
const MAX_CANDIDATES = Math.max(0, Number(argValue('--max-candidates', '0')) || 0);
const OUT_DIR = path.resolve(process.cwd(), argValue('--out', 'src/data/ranked'));
const CACHE_PATH = path.resolve(process.cwd(), argValue('--cache', 'temp/ranked/tmdb-cache.jsonl'));
const METRICS_PATH = path.resolve(process.cwd(), argValue('--metrics', 'src/data/tmdbMetrics.generated.ts'));
const SNAPSHOT_PATH = path.join(path.dirname(CACHE_PATH), 'trending-snapshots.json');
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
const DISCOVERY_LANGUAGES = ['hi', 'ta', 'te', 'ml', 'kn', 'bn', 'mr', 'pa', 'ko', 'ja', 'es', 'fr'];
const LATEST_WINDOW_MONTHS = { movie: 54, tv: 48 };
const LATEST_MIN_VOTES = { movie: 150, tv: 75 };
const LATEST_MIN_RATING = 5;


const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function tmdbUrl(pathname, params = {}) {
  const url = new URL(TMDB + pathname);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  if (API_KEY.length < 60) url.searchParams.set('api_key', API_KEY);
  return url;
}

let nextRequest = 0;
async function tmdbFetch(pathname, params = {}) {
  const url = tmdbUrl(pathname, params);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const start = Math.max(Date.now(), nextRequest);
    nextRequest = start + 50;
    await sleep(start - Date.now());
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
      const delay = 1000 * (Number(response.headers.get('retry-after')) || attempt + 1);
      nextRequest = Math.max(nextRequest, Date.now() + delay);
      await sleep(delay);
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
  const country = COUNTRY_OVERRIDES_BY_KEY[recordKey(type, id)] ?? firstCountry(data, type);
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
  if (hasFlag('--backfill-library')) {
    for (const type of ['movie', 'tv']) {
      const file = path.resolve('src/data', `library-${type}.json.gz`);
      for (const card of JSON.parse(gunzipSync(await readFile(file)).toString())) {
        const key = recordKey(type, card.id);
        if (!byKey.has(key)) byKey.set(key, { ...card, backfill: true });
      }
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
  const dir = path.join(path.dirname(CACHE_PATH), 'lists', SNAPSHOT_DATE);
  await mkdir(dir, { recursive: true });
  const source = [pathname, ...Object.entries(params).flat()].join('-').replace(/[^a-z0-9.-]/gi, '_');
  const worker = async () => {
    while (true) {
      const page = cursor;
      cursor += 1;
      if (page > pages) return;
      const file = path.join(dir, `${source}-${page}.json`);
      let data;
      try {
        data = JSON.parse(await readFile(file, 'utf8'));
      } catch {
        const result = await tmdbFetch(pathname, { ...params, page });
        data = result.data;
        if (!Array.isArray(data?.results)) {
          throw new Error(`${pathname} page ${page} failed (HTTP ${result.status}). Resume with the same cache.`);
        }
        await writeJson(file, data);
        listRequests += 1;
      }
      rows[page - 1] = data.results.map((entry) => entry.id).filter((id) => Number.isSafeInteger(id) && id > 0);
      const totalPages = Number(data.total_pages);
      if (Number.isFinite(totalPages) && page >= Math.min(pages, totalPages)) {
        // Nothing beyond the last page exists; drain the remaining workers fast.
        cursor = pages + 1;
        return;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(LIST_CONCURRENCY, pages) }, worker));
  return rows.flat();
}

async function collectCandidates() {
  const list = [];
  const previous = SEED_INDEX ? await loadCardsFromIndex(SEED_INDEX) : [];
  for (const type of ['movie', 'tv']) {
    const provider = new Set(await loadProviderIndex(type));
    const candidates = new Map();
    const add = (source, ids, trending = false) => {
      console.log(`${type} ${source}: ${ids.length} fetched`);
      ids.forEach((id, index) => {
        const candidate = candidates.get(id) ?? { type, id, trendRank: 0 };
        if (trending && (!candidate.trendRank || candidate.trendRank > index + 1)) {
          candidate.trendRank = index + 1;
        }
        candidates.set(id, candidate);
      });
    };
    add('curated', ALL_MEDIA_ITEMS.filter((item) => item.type === type).map((item) => item.id));
    if (FULL_SCAN) {
      add('provider', [...provider]);
    } else {
      add('previous generation', previous.filter((record) => record.type === type).map((record) => record.id));
      add('provider latest', await latestFeedIds(type));
      const live = type === 'movie' ? ['now_playing', 'upcoming'] : ['airing_today', 'on_the_air'];
      for (const name of ['popular', 'top_rated', ...live]) {
        add(name, await tmdbListPages(`/${type}/${name}`, live.includes(name) ? 20 : 100));
      }
      for (const period of ['day', 'week']) {
        add(`trending/${period}`, await tmdbListPages(`/trending/${type}/${period}`, 20), true);
      }
      const discover = `/discover/${type}`;
      for (const sort_by of ['popularity.desc', 'vote_count.desc']) {
        add(sort_by, await tmdbListPages(discover, 200, { sort_by, include_adult: false }));
      }
      for (const language of DISCOVERY_LANGUAGES) {
        add(language, await tmdbListPages(discover, 25, {
          with_original_language: language, sort_by: 'popularity.desc', include_adult: false,
        }));
      }
      const date = type === 'movie' ? 'primary_release_date' : 'first_air_date';
      add('recent', await tmdbListPages(discover, 100, {
        sort_by: 'vote_count.desc', include_adult: false,
        [`${date}.gte`]: monthsAgo(LATEST_WINDOW_MONTHS[type]), [`${date}.lte`]: SNAPSHOT_DATE,
      }));
    }
    const start = list.length;
    for (const candidate of candidates.values()) {
      if (provider.has(candidate.id)) list.push(candidate);
    }
    console.log(`${type}: ${candidates.size} unique, ${list.length - start} after provider intersection`);
  }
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
  if (record.genres.length === 0) reasons.add('no-genres');
  if (isUpcomingItem(record, SNAPSHOT_DATE)) reasons.add('upcoming');
  return [...reasons];
}

function popularityScore(record) {
  return record.popularity * Math.log10(10 + record.voteCount);
}

const TOP_RATED_MIN_VOTES = { movie: 3000, tv: 1000 };
// Hard floor on the rating so the 2.5-6.0 tail can never appear.
const TOP_RATED_FLOOR = 7.0;

function weightedRating(record) {
  const m = PRIOR_VOTES[record.type] ?? 500;
  const v = record.voteCount;
  return (v / (v + m)) * record.rating + (m / (v + m)) * PRIOR_RATING;
}

function topRatedEligible(record) {
  return (
    record.voteCount >= (TOP_RATED_MIN_VOTES[record.type] ?? 500) &&
    record.rating >= TOP_RATED_FLOOR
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
  if (record.releaseDate < monthsAgo(LATEST_WINDOW_MONTHS[record.type])) return false;
  return record.voteCount >= LATEST_MIN_VOTES[record.type] && record.rating >= LATEST_MIN_RATING;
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
    decades: tally(items.map((item) => item.year ? decadeOf(item.year) : '')).sort(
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
    ...(record.status ? { status: record.status } : {}),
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
  const pool = sort === 'popular' || sort === 'trending'
    ? records.filter((record) => !isLowQualityShow(record))
    : records;

  let eligible;
  if (sort === 'top-rated') {
    eligible = pool.filter((record) => topRatedEligible(record) &&
      !(record.type === 'tv' && record.genres.some((genre) => ['Talk', 'News', 'Soap'].includes(genre))));
  } else if (sort === 'latest') {
    eligible = pool.filter(latestEligible);
  } else {
    eligible = pool.filter((record) => record.voteCount >= 25);
  }

  let scored;
  let basis = null;
  if (sort === 'popular') {
    scored = eligible.map((record) => ({ record, score: popularityScore(record) }));
  } else if (sort === 'top-rated') {
    scored = eligible.map((record) => ({ record, score: weightedRating(record) }));
  } else if (sort === 'latest') {
    scored = eligible.map((record) => ({ record, score: Date.parse(record.releaseDate) }));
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
    // Historical exports only fill gaps after current discovery results.
    if (sort !== 'top-rated' && sort !== 'latest' && Boolean(a.record.backfill) !== Boolean(b.record.backfill)) {
      return a.record.backfill ? 1 : -1;
    }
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

  const curatedKeys = new Set(ALL_MEDIA_ITEMS.map((item) => recordKey(item.type, item.id)));
  const records = [];
  const library = { movie: [], tv: [] };
  const metrics = new Map();
  const rejected = new Map();
  let fetched = 0;
  let cacheHits = 0;
  let failed = 0;
  let missing = 0;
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
      if (cached?.ok && cached.data && cached.ts >= Date.parse(SNAPSHOT_DATE) && !curatedKeys.has(key)) {
        cacheHits += 1;
        record = cached.data;
      } else if (cached?.status === 404 && typeof cached.ts === 'number' && Date.now() - cached.ts < 7 * 86_400_000) {
        cacheHits += 1;
        missing += 1;
        continue;
      } else {
        const { status, data } = await tmdbFetch(`/${type}/${id}`);
        fetched += 1;
        if (status === 200) {
          record = compactRecord(data, type);
          if (!record || record.id !== id) {
            failed += 1;
            stream.write(JSON.stringify({ k: key, ok: false, ts: Date.now() }) + '\n');
            continue;
          }
          stream.write(JSON.stringify({ k: key, ok: true, ts: Date.now(), data: record }) + '\n');
        } else {
          if (status === 404) missing += 1;
          else failed += 1;
          stream.write(JSON.stringify({ k: key, ok: false, ts: Date.now(), status }) + '\n');
          continue;
        }
      }

      if (FULL_SCAN && !record.adult && record.title) library[type].push(toCard(record, 0));
      metrics.set(key, { rating: record.rating, voteCount: record.voteCount });
      const reasons = gateReasons(record);
      if (reasons.length) {
        for (const reason of reasons) rejected.set(reason, (rejected.get(reason) ?? 0) + 1);
        continue;
      }
      record.trendRank = candidates[index].trendRank ?? 0;
      records.push(record);
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  await new Promise((resolve) => stream.end(resolve));

  if (FROM_INDEX) {
    const source = await loadCardsFromIndex(FROM_INDEX);
    const providers = {
      movie: new Set(await loadProviderIndex('movie')),
      tv: new Set(await loadProviderIndex('tv')),
    };
    for (const type of ['movie', 'tv']) {
      const ids = source.filter((record) => record.type === type);
      console.log(`${type}: ${ids.length} unique, ${ids.filter(({ id }) => providers[type].has(id)).length} after provider intersection`);
    }
    for (const record of source) {
      if (!providers[record.type].has(record.id) || deadIds.has(recordKey(record.type, record.id))) continue;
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
  const lists = new Map();
  const byType = { movie: [], tv: [] };
  for (const record of records) byType[record.type]?.push(record);

  for (const type of ['movie', 'tv']) {
    const pool = byType[type].filter((record) => !isLowQualityShow(record));
    const votes = pool.filter((record) => record.voteCount >= TOP_RATED_MIN_VOTES[type]);
    const recent = byType[type].filter((record) => record.releaseDate >= monthsAgo(LATEST_WINDOW_MONTHS[type]));
    console.log(`${type}: ${byType[type].length} after gate, ${pool.length} after show exclusions, ${votes.length} meet Top Rated votes, ${recent.length} in Latest window`);
    for (const sort of LATEST_ONLY ? ['latest'] : ['popular', 'top-rated', 'trending', 'latest']) {
      const { items, basis } = ranked(byType[type], sort, snapshot);
      const duplicates = items.length - new Set(items.map((card) => recordKey(card.type, card.id))).size;
      console.log(`${sort}-${type} duplicates: ${duplicates}`);
      if (duplicates) throw new Error('Duplicate ranked IDs. Indexes unchanged.');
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
      lists.set(`${sort}-${type}`, payload);
      totals[sort] += items.length;
      console.log(`  ${sort}-${type}: ${items.length} titles (gate pass: ${byType[type].length})`);
    }
  }

  console.log(
    `Fetched ${fetched} | cache hits ${cacheHits} | missing ${missing} | failed ${failed} | eligible ${records.length}`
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

  const misses = [];
  for (const [name, { total, sort, type }] of lists) {
    const target = RANKED_MINIMUM[`${sort}-${type}`];
    if (total < target) misses.push(`${name} ${total}/${target}`);
  }
  if (misses.length) {
    throw new Error(`Indexes unchanged. Below target: ${misses.join(', ')}`);
  }
  for (const [name, payload] of lists) {
    await writeJson(path.join(OUT_DIR, `${name}.json`), payload);
  }

  if (FULL_SCAN && !LIMIT && !FROM_INDEX && !failed) {
    for (const type of ['movie', 'tv']) {
      await writeFile(path.join(OUT_DIR, '..', `library-${type}.json.gz`), gzipSync(JSON.stringify(library[type])));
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
  if (!FROM_INDEX) await writeJson(SNAPSHOT_PATH, snapshots);

  // Curated records are always candidates, so their TMDB metrics are on hand
  // even when the gate rejected the card. Persisting them lets detail pages and
  // search show the same vote count the ranked lists do.
  if (metrics.size > 0) {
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

  if (LATEST_ONLY) return;
  const topRatedMovies = lists.get('top-rated-movie').items;
  const topRatedShows = lists.get('top-rated-tv').items;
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
