#!/usr/bin/env node
// Builds the ranked list indexes used by /movies, /shows, /api/list and the home
// rails. See docs/ranked-scaling-plan.md for the gate and ranking rules.
//
// Usage:
//   node --experimental-strip-types --experimental-loader ./scripts/ts-resolve-loader.mjs \
//     scripts/build-ranked-indexes.mjs [--full-scan] [--limit N] [--concurrency N]
//
// Default mode is bounded: curated catalogue + provider latest feeds + TMDB
// popular/top-rated/trending lists. --full-scan walks every provider ID and is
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

const API_KEY = (process.env.TMDB_API_KEY ?? '').trim();
if (!API_KEY) {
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
const CONCURRENCY = Math.max(1, Number(argValue('--concurrency', FULL_SCAN ? '40' : '8')) || 8);
const OUT_DIR = path.resolve(process.cwd(), argValue('--out', 'src/data/ranked'));
const CACHE_PATH = path.resolve(process.cwd(), argValue('--cache', 'temp/ranked/tmdb-cache.jsonl'));
const SNAPSHOT_PATH = path.resolve(process.cwd(), 'temp/ranked/trending-snapshots.json');
const SNAPSHOT_DAYS = 7;
const TOP_LIMIT = 1000;
const TMDB = 'https://api.themoviedb.org/3';
const IMAGE = 'https://image.tmdb.org/t/p/w500';
const PRIOR_RATING = 7.0;
const PRIOR_VOTES = { movie: 500, tv: 200 };
const SNAPSHOT_DATE = new Date().toISOString().slice(0, 10);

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

async function tmdbListIds(pathname) {
  const ids = [];
  for (let page = 1; page <= 5; page += 1) {
    const { status, data } = await tmdbFetch(pathname, { page });
    if (status !== 200 || !Array.isArray(data?.results)) break;
    for (const entry of data.results) {
      const id = Number(entry?.id);
      if (Number.isSafeInteger(id) && id > 0) ids.push(id);
    }
  }
  return ids;
}

async function collectCandidates() {
  const candidates = new Map();
  const add = (type, ids) => {
    for (const id of ids) candidates.set(recordKey(type, id), { type, id });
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
  const addDiscovered = (type, ids) => {
    add(type, ids.filter((id) => providerIds[type].has(id)));
  };

  add('movie', ALL_MEDIA_ITEMS.filter((item) => item.type === 'movie').map((item) => item.id));
  add('tv', ALL_MEDIA_ITEMS.filter((item) => item.type === 'tv').map((item) => item.id));

  if (FULL_SCAN) {
    add('movie', providerMovies);
    add('tv', providerShows);
  } else {
    addDiscovered('movie', await latestFeedIds('movie'));
    addDiscovered('tv', await latestFeedIds('tv'));
    addDiscovered('movie', await tmdbListIds('/movie/popular'));
    addDiscovered('movie', await tmdbListIds('/movie/top_rated'));
    addDiscovered('movie', await tmdbListIds('/trending/movie/day'));
    addDiscovered('tv', await tmdbListIds('/tv/popular'));
    addDiscovered('tv', await tmdbListIds('/tv/top_rated'));
    addDiscovered('tv', await tmdbListIds('/trending/tv/day'));
  }

  const list = [...candidates.values()];
  return LIMIT > 0 ? list.slice(0, LIMIT) : list;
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
  if (record.genres.length === 0 || !record.language || !record.country) reasons.add('no-metadata');
  if (record.type === 'movie' ? !(record.runtime > 0) : !(record.seasons > 0)) reasons.add('no-metadata');
  if (record.releaseDate && record.releaseDate > SNAPSHOT_DATE) reasons.add('upcoming');
  return [...reasons];
}

function popularityScore(record) {
  return record.popularity * Math.log10(10 + record.voteCount);
}

function weightedRating(record) {
  const m = PRIOR_VOTES[record.type] ?? 500;
  const v = record.voteCount;
  return (v / (v + m)) * record.rating + (m / (v + m)) * PRIOR_RATING;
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
  const eligible = sort === 'top-rated'
    ? records.filter((record) => record.voteCount >= (PRIOR_VOTES[record.type] ?? 500))
    : records;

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
    basis = previous ? 'delta' : 'popularity';
    scored = eligible.map((record) => {
      const before = previous?.[record.type]?.[record.id];
      const score = typeof before === 'number' ? record.popularity - before : record.popularity;
      return { record, score };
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

  return {
    basis,
    items: scored.slice(0, TOP_LIMIT).map(({ record, score }) => toCard(record, score)),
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
  console.log(`Mode: ${FULL_SCAN ? 'full scan' : 'bounded'} | concurrency ${CONCURRENCY}`);
  const [deadIds, cache] = await Promise.all([loadDeadIds(), loadCache()]);
  const candidates = await collectCandidates();
  console.log(`Candidates: ${candidates.length} | cache hits available: ${cache.size} | dead IDs: ${deadIds.size}`);
  if (LIMIT > 0) console.log(`Limited to ${LIMIT} candidates by --limit.`);

  await mkdir(path.dirname(CACHE_PATH), { recursive: true });
  const stream = createWriteStream(CACHE_PATH, { flags: 'a' });

  const records = [];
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

      const reasons = gateReasons(record);
      if (reasons.length) {
        for (const reason of reasons) rejected.set(reason, (rejected.get(reason) ?? 0) + 1);
        continue;
      }
      records.push(record);
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  await new Promise((resolve) => stream.end(resolve));

  const snapshots = await loadSnapshots();
  const previous = previousSnapshot(snapshots.days);
  const snapshot = { previous: previous?.data ?? null };

  await mkdir(OUT_DIR, { recursive: true });
  const generatedAt = new Date().toISOString();
  const totals = { popular: 0, 'top-rated': 0, trending: 0, latest: 0 };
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
    `Trending basis: ${previous ? `delta vs ${previous.date}` : 'popularity (first snapshot; rail labels it as current popularity)'}`
  );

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
