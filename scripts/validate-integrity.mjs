#!/usr/bin/env node
// FlickAdda raw data integrity validation: title / cover / ID matching.
//
// READ-ONLY against the catalogue: imports the data layer, never writes to
// src/ or .account-data. All failures are reported; obvious fixes are listed
// as proposals in the report and are never applied.
//
// Sources used for verification, matching how the catalogue was built:
//   - TMDB official title pages fetched BY ID ONLY (no API key in this repo;
//     same method as docs/tmdb-audit). Identity authority for title, year,
//     release date, poster artwork, IMDb id, media type and overview sanity.
//   - vidsrc.sh /info records for the provider metadata layer, served from
//     the existing bulk response caches in temp/ (same endpoint the enrich /
//     ingest pipeline used). Live /info only for cache misses, rate-limited.
//
// Resumable: every network response is appended to a JSONL cache and reused
// on re-runs. Progress checkpoints are written for long runs.
//
// Usage:
//   node --experimental-strip-types --experimental-loader ./scripts/ts-resolve-loader.mjs \
//     scripts/validate-integrity.mjs [--sample N] [--bulk-sample N] [--latest-sample N]
//       [--cross-sample N] [--poster-head N] [--concurrency N] [--skip-network]
//       [--refresh] [--out <dir>] [--cache <dir>] [--seed N]

import { mkdir, readFile, appendFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

import { ALL_MEDIA_ITEMS, BASE_CATALOG, getTitleDetail, getLibrarySummary } from '../src/data/catalog.ts';
import { TMDB_IDENTITIES } from '../src/data/tmdbIdentities.generated.ts';
import { CAST_BY_TITLE_KEY, DIRECTORS_BY_TITLE_KEY, CREATORS_BY_TITLE_KEY } from '../src/data/catalogDetails.ts';
import { ENRICHMENT_BY_KEY } from '../src/data/catalogEnrichment.generated.ts';
import { normalizeIdentityTitle, matchesCatalogueSlug } from '../src/lib/catalogueIdentity.ts';
import { cleanProviderTitle, parseRuntimeMinutes } from '../src/lib/metadataSanitize.ts';
import { isUpcomingItem, UPCOMING_STATUS_PATTERN } from '../src/lib/titleAvailability.ts';
import { searchCatalogue } from '../src/lib/search.ts';
import { EVOLUTION_ID, slugifyTitle, slugForTitle, parseTitleSegment } from '../src/lib/slug.ts';
import { isEncyclopedicOverview } from './enrich-catalog.mjs';
import { checkBulkRecord } from './lib/bulk-checks.mjs';

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------
const args = process.argv.slice(2);
const argValue = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] !== undefined ? args[index + 1] : fallback;
};
const flag = (name) => args.includes(name);

const SAMPLE = Number(argValue('--sample', '0')) || 0;            // stored-record TMDB sample (0 = all)
const BULK_SAMPLE = Number(argValue('--bulk-sample', '250')) || 0;
const LATEST_SAMPLE = Number(argValue('--latest-sample', '120')) || 0;
const CROSS_SAMPLE = Number(argValue('--cross-sample', '40')) || 0;
const POSTER_HEAD = Number(argValue('--poster-head', '150')) || 0;
const CONCURRENCY = Math.max(1, Number(argValue('--concurrency', '4')) || 4);
const MIN_INTERVAL_MS = Math.max(80, Number(argValue('--min-interval', '280')) || 280);
const SEED = Number(argValue('--seed', '1337')) || 1337;
const SKIP_NETWORK = flag('--skip-network');
const REFRESH = flag('--refresh');
const OUT_DIR = path.resolve(process.cwd(), argValue('--out', 'reports/integrity'));
const CACHE_DIR = path.resolve(process.cwd(), argValue('--cache', 'temp/integrity'));
// The catalogue can be audited from a frozen git snapshot (scripts/ + src/)
// while local assets and response caches stay in the real project tree.
const PROJECT_ROOT = path.resolve(process.cwd(), argValue('--project-root', process.env.FA_PROJECT_ROOT ?? '.'));

const TMDB_PAGE_URL = (type, id) => `https://www.themoviedb.org/${type}/${id}?language=en-US`;
const PROVIDER_INFO_URL = (type, id) => `https://vidsrc.sh/info/${type}/${id}.json`;
const LATEST_FEED = { movie: 'https://vidsrc.sh/movies/latest/page-1.json', tv: 'https://vidsrc.sh/tvshows/latest/page-1.json' };
const UA = 'FlickAdda catalogue metadata audit';

// Site counts measured on 2026-12-13 from https://flickadda.duckdns.org HTML
// (Pagination totals) and the provider ID lists behind them. Used for the
// count-reconciliation section only.
const SITE_COUNTS_MEASURED = {
  measuredAt: '2026-12-13',
  moviesFullLibrary: 97124,
  showsFullLibrary: 21053,
  moviesLatest: 250,
  showsLatest: 250,
  liveIdList: { movie: 97124, tv: 21053 },
  liveImdbIdList: { movie: 97440, tv: 21055 },
  bundledIdList: { movie: 97003, tv: 21019 },
  audit20261211IdList: { movie: 97050, tv: 21041 },
};

const TODAY = new Date().toISOString().slice(0, 10);
const CURRENT_YEAR = Number(TODAY.slice(0, 4));
// The app has no media database schema: these are the canonical catalogue
// fields and the related detail/index fields the validator can inspect.
const SCHEMA_FIELDS = {
  mediaRecord: {
    present: ['id (TMDB id)', 'type (movie|tv)', 'imdbId?', 'title', 'overview', 'year', 'releaseDate', 'rating', 'voteCount', 'runtime', 'genres', 'status', 'originalLanguage', 'country?', 'posterPath', 'backdropPath', 'numberOfSeasons?', 'numberOfEpisodes?'],
    absent: ['original_title', 'separate tmdb_id', 'poster_url'],
    notes: ['id is the TMDB id; type is the media_type.', 'posterPath is a local /assets/media/posters path or an absolute URL, not a separate poster_url field.', 'originalLanguage and country are stored as codes in the current data model.'],
  },
  detail: {
    present: ['cast[] (id,name,character,profilePath)', 'seasons[] (seasonNumber,name,episodeCount,airDate,episodes[])', 'episodes[] (id,seasonNumber,episodeNumber,name,overview,airDate,runtime,stillPath)'],
    notes: ['Detail records are keyed by type:id and derived from catalogue plus generated detail data.'],
  },
  search: {
    present: ['runtime searchCatalogue over ALL_MEDIA_ITEMS', 'provider-index movie.txt/tv.txt (IDs only)'],
    notes: ['No separate persistent search-index table/file was found.'],
  },
};

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------
const keyOf = (item) => `${item.type}:${item.id}`;
const csvCell = (value) => {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Deterministic random sample of an array. */
function sampleArray(items, count, rng) {
  if (count <= 0 || items.length <= count) return items;
  const pool = [...items];
  for (let i = pool.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

/** The app's own search normalization (src/lib/search.ts): Latin alphanumerics only. */
function normalize(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const posterHash = (posterPath) => {
  if (!posterPath) return '';
  const base = posterPath.split('/').pop() ?? '';
  return base.replace(/\.(jpg|jpeg|png|webp)$/i, '').toLowerCase();
};

const SEVERITY = {
  // P0 — the record's identity or artwork belongs to a different ID
  title_mismatch: 'P0',
  wrong_type: 'P0',
  imdb_mismatch: 'P0',
  poster_cross_title: 'P0',
  tmdb_missing: 'P0',
  poster_placeholder_shared: 'P0',
  // P1 — wrong or missing value for the correct work
  year_mismatch: 'P1',
  release_date_mismatch: 'P1',
  rating_card_detail_mismatch: 'P1',
  live_title_mismatch: 'P1',
  poster_404: 'P1',
  overview_corrupt: 'P1',
  overview_not_clean: 'P1',
  unfindable_by_title: 'P1',
  unfindable_by_alias: 'P1',
  duplicate_provider_id: 'P1',
  provider_unavailable: 'P1',
  poster_missing: 'P1',
  poster_placeholder: 'P1',
  past_title_upcoming: 'P1',
  show_episode_runtime_missing: 'P1',
  show_status_invalid: 'P1',
  show_status_missing: 'P1',
  show_seasons_mismatch: 'P1',
  show_season_gap: 'P1',
  show_episode_dup: 'P1',
  show_episode_names_generic: 'P1',
  show_episode_runtime_uniform: 'P1',
  tmdb_type_unconfirmed: 'P1',
  cross_type_conflict: 'P1',
  latest_provider_identity: 'P1',
  // P2 — cosmetic / informational
  title_alias_only: 'P2',
  title_format_only: 'P2',
  year_alias_only: 'P2',
  release_date_placeholder: 'P2',
  poster_replaced: 'P2',
  poster_local_missing: 'P1',
  poster_shared_same_work: 'P2',
  overview_divergent_source: 'P2',
  runtime_divergent: 'P2',
  slug_empty: 'P2',
  date_incomplete: 'P2',
  raw_language_code: 'P2',
  raw_country_code: 'P2',
};

// ---------------------------------------------------------------------------
// Rate-limited fetching with a JSONL resume cache
// ---------------------------------------------------------------------------
const caches = {
  tmdb: { file: path.join(CACHE_DIR, 'tmdb-page-cache.jsonl'), map: new Map(), pending: [] },
  info: { file: path.join(CACHE_DIR, 'provider-info-cache.jsonl'), map: new Map(), pending: [] },
  head: { file: path.join(CACHE_DIR, 'poster-head-cache.jsonl'), map: new Map(), pending: [] },
  latest: { file: path.join(CACHE_DIR, 'latest-feed-cache.jsonl'), map: new Map(), pending: [] },
};

async function loadJsonlCaches() {
  for (const cache of Object.values(caches)) {
    if (!existsSync(cache.file)) continue;
    const body = await readFile(cache.file, 'utf8');
    for (const line of body.split('\n')) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        cache.map.set(row.k, row); // last write wins
      } catch { /* truncated tail from an interrupted run */ }
    }
  }
}

function cacheGet(cache, key, maxAgeMs) {
  const row = cache.map.get(key);
  if (!row) return undefined;
  if (REFRESH && cache !== caches.head) return undefined;
  if (maxAgeMs && row.at && Date.now() - row.at > maxAgeMs) return undefined;
  return row;
}

async function cachePut(cache, key, value) {
  const row = { k: key, at: Date.now(), ...value };
  cache.map.set(key, row);
  cache.pending.push(JSON.stringify(row));
  if (cache.pending.length >= 25) await flushCaches();
  return row;
}

async function flushCaches() {
  for (const cache of Object.values(caches)) {
    if (!cache.pending.length) continue;
    await mkdir(path.dirname(cache.file), { recursive: true });
    await appendFile(cache.file, cache.pending.join('\n') + '\n', 'utf8');
    cache.pending = [];
  }
}

let nextSlot = 0;
async function pacedFetch(url, { timeoutMs = 15000, accept = 'text/html,application/json', method = 'GET' } = {}) {
  const now = Date.now();
  const wait = Math.max(0, nextSlot - now);
  nextSlot = Math.max(now, nextSlot) + MIN_INTERVAL_MS;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      const response = await fetch(url, {
        method,
        headers: { Accept: accept, 'Accept-Language': 'en-US', 'User-Agent': UA },
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.status === 429 || response.status === 502 || response.status === 503 || response.status === 504) {
        if (attempt < 4) {
          nextSlot += 1500 * attempt;
          await new Promise((r) => setTimeout(r, 2000 * attempt));
          continue;
        }
      }
      return { status: response.status, body: method === 'HEAD' ? '' : await response.text() };
    } catch {
      if (attempt < 4) {
        await new Promise((r) => setTimeout(r, 1500 * attempt));
        continue;
      }
      return { status: 0, body: '' };
    }
  }
}

// ---------------------------------------------------------------------------
// TMDB official page parsing (by ID, no API key) — mirrors docs/tmdb-audit
// ---------------------------------------------------------------------------
function matchesTmdbPageUrl(value, type, id) {
  try {
    const url = new URL(String(value ?? ''));
    const parts = url.pathname.split('/').filter(Boolean);
    return url.protocol === 'https:' && url.hostname === 'www.themoviedb.org' &&
      parts.length === 2 && parts[0] === type &&
      (parts[1] === String(id) || parts[1].startsWith(`${id}-`));
  } catch {
    return false;
  }
}

export function parseTmdbPage(html, type, id) {
  const result = { http: 200, mediaType: null, title: '', originalTitle: '', year: 0, releaseDate: '',
    posterUrl: '', posterHash: '', imdbId: '', rating: null, ratingCount: 0, description: '',
    durationMin: null, genres: [], country: '' };
  let ld = null;
  for (const block of html.matchAll(/<script type="application\/ld\+json">\s*(.*?)\s*<\/script>/gs)) {
    try {
      const data = JSON.parse(block[1]);
      if (data && typeof data === 'object' && !Array.isArray(data) &&
        ['Movie', 'TVSeries'].includes(data['@type']) &&
        matchesTmdbPageUrl(data.url, type, id)) {
        ld = data;
        break;
      }
    } catch { /* not JSON */ }
  }
  if (!ld) {
    // A page may exist without a matching JSON-LD block (guard pages etc.).
    const titleTag = /<title>(.*?)<\/title>/s.exec(html)?.[1] ?? '';
    if (/The Movie Database/.test(titleTag) && !/\(\d{4}\)/.test(titleTag)) {
      return { ...result, http: 200, mediaType: null, guard: true };
    }
    return null;
  }
  result.mediaType = ld['@type'] === 'Movie' ? 'movie' : 'tv';
  result.title = String(ld.name ?? '').trim();
  result.originalTitle = String(ld.alternateName ?? '').trim();
  result.releaseDate = /^\d{4}-\d{2}-\d{2}/.test(String(ld.datePublished ?? '')) ? String(ld.datePublished).slice(0, 10) : '';
  result.year = Number(String(ld.datePublished ?? '').slice(0, 4)) || 0;
  const poster = String(ld.image ?? '');
  if (poster.startsWith('http')) {
    result.posterUrl = poster;
    result.posterHash = posterHash(poster);
  }
  const sameAs = Array.isArray(ld.sameAs) ? ld.sameAs.join(' ') : String(ld.sameAs ?? '');
  result.imdbId = /imdb\.com\/title\/(tt\d+)/.exec(sameAs)?.[1] ?? '';
  const agg = ld.aggregateRating;
  if (agg && typeof agg === 'object') {
    result.rating = Number(agg.ratingValue) || null;
    result.ratingCount = Number(agg.ratingCount) || 0;
  }
  result.description = String(ld.description ?? '').trim();
  const duration = String(ld.duration ?? '');
  if (/^PT/.test(duration)) result.durationMin = parseRuntimeMinutes(duration.replace(/^PT/, '').toLowerCase().replace(/h/, 'h ').replace(/m/, 'm'));
  if (Array.isArray(ld.genre)) result.genres = ld.genre.map(String);
  else if (typeof ld.genre === 'string') result.genres = [ld.genre];
  const country = Array.isArray(ld.countryOfOrigin) ? ld.countryOfOrigin[0]?.name : ld.countryOfOrigin?.name;
  result.country = country ? String(country) : '';
  if (!result.year) {
    const tag = /class="tag release_date">\s*\((\d{4})\)/.exec(html);
    if (tag) { result.year = Number(tag[1]); result.releaseDate = ''; }
  }
  return result;
}

async function fetchTmdbPage(type, id) {
  const cacheKey = `${type}:${id}`;
  const cached = cacheGet(caches.tmdb, cacheKey, REFRESH ? 0 : 72 * 3600_000);
  if (cached && cached.parsed !== undefined) return cached.parsed;
  const { status, body } = await pacedFetch(TMDB_PAGE_URL(type, id));
  let parsed;
  if (status === 404) parsed = { http: 404, missing: true };
  else if (status !== 200) parsed = { http: status, error: true };
  else parsed = parseTmdbPage(body, type, id) ?? { http: 200, unparseable: true };
  await cachePut(caches.tmdb, cacheKey, { http: status, parsed });
  return parsed;
}

async function fetchProviderInfo(type, id) {
  const cacheKey = `${type}:${id}`;
  const cached = cacheGet(caches.info, cacheKey, REFRESH ? 0 : 96 * 3600_000);
  if (cached && cached.row !== undefined) return cached.row;
  const { status, body } = await pacedFetch(PROVIDER_INFO_URL(type, id), { accept: 'application/json', timeoutMs: 20000 });
  let row;
  try {
    const data = JSON.parse(body);
    row = status === 200 && data?.status_code === 200 ? {
      status: 200, title: String(data.title ?? ''), year: Number(data.year) || 0,
      poster: typeof data.poster === 'string' ? data.poster : '', imdbId: /^tt\d+$/.test(String(data.imdb_id ?? '')) ? data.imdb_id : '',
      rating: Number(data.imdb_rating) || null,
    } : { status, unavailable: true };
  } catch {
    row = { status, unavailable: true };
  }
  await cachePut(caches.info, cacheKey, { http: status, row });
  return row;
}

async function headPoster(url) {
  const cached = cacheGet(caches.head, url, 0);
  if (cached && cached.status !== undefined) return cached.status;
  const { status } = await pacedFetch(url, { timeoutMs: 12000, accept: '*/*', method: 'HEAD' });
  // HEAD checks reachability without downloading poster bodies.
  await cachePut(caches.head, url, { status });
  return status;
}

// ---------------------------------------------------------------------------
// Bulk provider caches (the endpoint the catalogue metadata pipeline used)
// ---------------------------------------------------------------------------
async function loadBulkProviderCache() {
  const files = [
    path.join(PROJECT_ROOT, 'temp/bulk-provider-cache.jsonl'),
    path.join(PROJECT_ROOT, 'temp/bulk-movies-cache.jsonl'),
    path.join(PROJECT_ROOT, 'temp/bulk-tv-cache.jsonl'),
  ];
  const map = new Map();
  for (const file of files) {
    if (!existsSync(file)) continue;
    const body = await readFile(file, 'utf8');
    for (const line of body.split('\n')) {
      if (!line.trim()) continue;
      try {
        const row = JSON.parse(line);
        map.set(`${row.type}:${row.id}`, row); // last write wins
      } catch { /* truncated tail */ }
    }
  }
  return map;
}

async function inspectProviderIndexes(cachedProviderKeys = new Set()) {
  const byType = {};
  const typedKeys = new Map();
  const missingCacheRecords = [];
  for (const type of ['movie', 'tv']) {
    const file = path.join(PROJECT_ROOT, `src/data/provider-index/${type}.txt`);
    const body = await readFile(file, 'utf8');
    const ids = body.trim().split(/\s+/).filter((value) => /^[1-9]\d*$/.test(value));
    const counts = new Map();
    for (const value of ids) {
      const id = Number(value);
      counts.set(id, (counts.get(id) ?? 0) + 1);
      const key = `${type}:${id}`;
      typedKeys.set(key, (typedKeys.get(key) ?? 0) + 1);
      if (!cachedProviderKeys.has(key)) missingCacheRecords.push(key);
    }
    const duplicates = [...counts.entries()].filter(([, count]) => count > 1).map(([id, count]) => ({ id, count }));
    byType[type] = { rows: ids.length, uniqueIds: counts.size, duplicates };
  }
  return {
    byType,
    duplicateTypedIds: [...typedKeys.entries()].filter(([, count]) => count > 1).map(([key, count]) => ({ key, count })),
    missingCacheRecords,
    cacheRecordsNotInIndex: [...cachedProviderKeys].filter((key) => !typedKeys.has(key)),
  };
}

// ---------------------------------------------------------------------------
// Failure bookkeeping
// ---------------------------------------------------------------------------
const failures = [];      // one entry per failed check
const recordFailures = new Map(); // key -> { record, checks: [] }

function fail(record, check, detail, extra = {}) {
  const severity = extra.severity ?? SEVERITY[check] ?? 'P1';
  const entry = {
    key: record.key, type: record.type, id: record.id,
    tmdbId: record.id, imdbId: record.imdbId ?? '',
    storedTitle: record.title, sourceTitle: extra.sourceTitle ?? '',
    storedPoster: record.posterPath ?? '', sourcePoster: extra.sourcePoster ?? '',
    year: record.year, check, severity, detail,
    tier: record.tier, proposed: extra.proposed ?? '',
  };
  failures.push(entry);
  if (!recordFailures.has(record.key)) recordFailures.set(record.key, { record, checks: [], worst: 'P3' });
  const bucket = recordFailures.get(record.key);
  bucket.checks.push({ check, severity, detail, proposed: extra.proposed ?? '', sourceTitle: extra.sourceTitle ?? '', sourcePoster: extra.sourcePoster ?? '' });
  const rank = { P0: 0, P1: 1, P2: 2, P3: 3 };
  if (rank[severity] < rank[bucket.worst]) bucket.worst = severity;
  return entry;
}

// ---------------------------------------------------------------------------
// Overview checks (wrong-encyclopedia / wrong-title text)
// ---------------------------------------------------------------------------
const DEFINITION_TERMS = new Set([
  'common year', 'species', 'genus', 'family', 'relationship', 'word', 'term', 'concept',
  'offspring', 'author', 'poet', 'playwright', 'unit', 'element', 'organism', 'branch',
  'process', 'state', 'form', 'type', 'kind', 'structure', 'part',
]);
const WRONG_MEDIUM_TERMS = new Set([
  'novel', 'book', 'poem', 'painting', 'song', 'album', 'play', 'magazine',
  'newspaper article', 'video game',
]);
const ENCYCLOPEDIC_RE = /^[^,.]{2,60}\s+(?:is|was|are|were)\s+(?:a|an|the)\s+\d{4}\b|\bdirected by\b/i;
const HINGLISH_RE = /\b(?:hindi\s+mein|ki\s+kahani|kya\s+hai|mein\s+demons?|aur\s+uske|nahi\s+hai|bhi\s+hai|se\s+milte)\b/i;
const NON_LATIN_RE = /[\u0900-\u097F\u0600-\u06FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0400-\u04FF]/;
const PLACEHOLDER_TEXT_RE = /catalogue\s+listing|no\s+synopsis|lorem ipsum|placeholder/i;

function startsWithDefinitionCategory(text, terms, allowPlural = true) {
  const match = (allowPlural
    ? /^[^,.]{2,60}\s+(?:is|was|are|were)\s+(?:a|an|the)\s+(.+)$/i
    : /^[^,.]{2,60}\s+(?:is|was)\s+(?:a|an|the)\s+(.+)$/i).exec(text);
  if (!match) return false;
  const words = match[1].toLowerCase().split(/\s+/).slice(0, 5)
    .map((word) => word.replace(/[^a-z0-9-]/g, ''));
  for (let index = 0; index < Math.min(words.length, 4); index += 1) {
    if (terms.has(words[index])) return true;
    if (index + 1 < words.length && terms.has(`${words[index]} ${words[index + 1]}`)) return true;
  }
  return false;
}

function overviewIssues(text) {
  const issues = [];
  if (!text || !text.trim()) return ['empty'];
  const trimmed = text.trim();
  if (trimmed.length < 15) issues.push('too short');
  if (HINGLISH_RE.test(trimmed)) issues.push('hinglish fragments');
  if (NON_LATIN_RE.test(trimmed)) issues.push('non-latin script');
  if (PLACEHOLDER_TEXT_RE.test(trimmed)) issues.push('placeholder copy');
  if (startsWithDefinitionCategory(trimmed, DEFINITION_TERMS)) issues.push('encyclopedia definition');
  if (startsWithDefinitionCategory(trimmed, WRONG_MEDIUM_TERMS, false)) issues.push('wrong-medium description');
  if (ENCYCLOPEDIC_RE.test(trimmed) || isEncyclopedicOverview(trimmed)) issues.push('encyclopedic wording');
  return issues;
}

function tokenSet(text) {
  return new Set(normalizeIdentityTitle(text).split(' ').filter((t) => t.length > 2));
}
function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const t of a) if (b.has(t)) shared += 1;
  return shared / (a.size + b.size - shared);
}

// ---------------------------------------------------------------------------
// Poster groups (cover reuse)
// ---------------------------------------------------------------------------
const PLACEHOLDER_ASSET_RE = /placeholder|no[-_ ]?poster|default|unknown|missing|blank/i;
function sameWorkTitle(a, b) {
  const na = normalizeIdentityTitle(cleanProviderTitle(a).title);
  const nb = normalizeIdentityTitle(cleanProviderTitle(b).title);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const baseA = na.split(' and ')[0];
  const baseB = nb.split(' and ')[0];
  return (na.startsWith(nb) || nb.startsWith(na) || baseA === baseB) &&
    Math.min(na.length, nb.length) >= 6;
}

// ===========================================================================
// MAIN
// ===========================================================================
async function main() {
  const started = Date.now();
  if (SKIP_NETWORK) console.log('Network disabled: structural checks only, cached data reused where present.');

  const sourceDir = path.resolve(process.cwd(), 'src');
  const relative = path.relative(sourceDir, OUT_DIR);
  if (relative && !relative.startsWith('..') && !path.isAbsolute(relative)) {
    throw new Error(`refusing to write reports inside src/: ${OUT_DIR}`);
  }

  await mkdir(CACHE_DIR, { recursive: true });
  await mkdir(OUT_DIR, { recursive: true });
  await loadJsonlCaches();

  // -----------------------------------------------------------------------
  // Build the stored-record universe (the database analogue)
  // -----------------------------------------------------------------------
  const curatedKeys = new Set(BASE_CATALOG.map(keyOf));
  const records = ALL_MEDIA_ITEMS.map((item) => {
    const k = keyOf(item);
    const detail = getTitleDetail(item.type, item.id);
    const enriched = ENRICHMENT_BY_KEY[k];
    const official = TMDB_IDENTITIES[k];
    return {
      key: k,
      type: item.type,
      id: item.id,
      title: item.title,
      imdbId: item.imdbId ?? '',
      overview: item.overview ?? '',
      year: item.year,
      releaseDate: item.releaseDate ?? '',
      rating: item.rating ?? null,
      voteCount: item.voteCount ?? 0,
      runtime: item.runtime ?? null,
      genres: item.genres ?? [],
      status: item.status ?? '',
      originalLanguage: item.originalLanguage ?? '',
      country: item.country ?? '',
      posterPath: item.posterPath ?? null,
      backdropPath: item.backdropPath ?? null,
      tier: curatedKeys.has(k) ? 'curated' : 'catalogue',
      castCount: Math.max(CAST_BY_TITLE_KEY[k]?.length ?? 0, enriched?.cast?.length ?? 0),
      directorCount: Math.max(DIRECTORS_BY_TITLE_KEY[k]?.length ?? 0, enriched?.directors?.length ?? 0),
      creatorCount: CREATORS_BY_TITLE_KEY[k]?.length ?? 0,
      seasons: detail?.seasons ?? [],
      declaredSeasons: item.numberOfSeasons ?? 0,
      declaredEpisodes: item.numberOfEpisodes ?? 0,
      official,
      isUpcoming: isUpcomingItem(item),
    };
  });

  const rng = mulberry32(SEED);
  const tmdbTargets = SAMPLE > 0 ? sampleArray(records, SAMPLE, rng) : records;
  const storedRecordKeys = new Set(records.map((record) => record.key));
  const checkedTargets = {
    stored: new Set(tmdbTargets.map((record) => record.key)),
    bulk: new Set(),
    crossType: new Set(),
    latest: new Set(),
    posters: new Set(),
  };
  console.log(`Stored records: ${records.length} (curated ${curatedKeys.size}, catalogue ${records.length - curatedKeys.size})`);
  console.log(`TMDB verification: ${tmdbTargets.length} stored records` +
    (BULK_SAMPLE ? ` + ${BULK_SAMPLE} bulk-layer sample` : '') +
    (CROSS_SAMPLE ? ` + ${CROSS_SAMPLE} cross-type sample` : '') +
    (LATEST_SAMPLE ? ` + ${LATEST_SAMPLE} latest-feed sample` : ''));

  // -----------------------------------------------------------------------
  // CHECK 1 — ID sanity (structural, no network)
  // -----------------------------------------------------------------------
  const byKey = new Map();
  const idTypes = new Map();
  const imdbGroups = new Map();
  for (const r of records) {
    if (byKey.has(r.key)) fail(r, 'duplicate_provider_id', `key ${r.key} stored more than once`);
    byKey.set(r.key, r);
    if (!Number.isSafeInteger(r.id) || r.id <= 0 || r.id > 100_000_000) {
      fail(r, 'duplicate_provider_id', `invalid tmdb id ${r.id}`);
    }
    if (!['movie', 'tv'].includes(r.type)) {
      fail(r, 'wrong_type', `invalid media_type ${r.type}`);
    }
    const types = idTypes.get(r.id) ?? new Set();
    types.add(r.type);
    idTypes.set(r.id, types);
    if (r.imdbId) {
      if (!/^tt\d+$/.test(r.imdbId)) {
        fail(r, 'imdb_mismatch', `imdbId "${r.imdbId}" does not match tt + digits`);
      }
      imdbGroups.set(r.imdbId, [...(imdbGroups.get(r.imdbId) ?? []), r.key]);
    }
  }
  for (const [imdbId, keys] of imdbGroups) {
    if (keys.length > 1) {
      for (const key of keys) fail(byKey.get(key), 'imdb_mismatch', `imdbId ${imdbId} shared by ${keys.join(', ')}`);
    }
  }
  for (const [id, types] of idTypes) {
    if (types.size > 1) {
      for (const type of types) fail(byKey.get(`${type}:${id}`), 'cross_type_conflict', `id ${id} exists as both movie and tv in the stored catalogue`);
    }
  }

  // -----------------------------------------------------------------------
  // CHECK 3 — cover reuse groups (structural)
  // -----------------------------------------------------------------------
  const posterGroups = new Map();
  for (const r of records) {
    if (!r.posterPath) {
      fail(r, 'poster_missing', 'poster path is missing');
      continue;
    }
    if (PLACEHOLDER_ASSET_RE.test(String(r.posterPath))) {
      fail(r, 'poster_placeholder', `poster path looks like a placeholder: ${r.posterPath}`);
    }
    const hash = posterHash(r.posterPath);
    if (!hash) continue;
    posterGroups.set(hash, [...(posterGroups.get(hash) ?? []), r]);
  }
  for (const [hash, group] of posterGroups) {
    if (group.length < 2) continue;
    if (PLACEHOLDER_ASSET_RE.test(hash)) {
      for (const r of group) fail(r, 'poster_placeholder_shared', `poster filename looks like a placeholder: ${hash}`, { sourcePoster: r.posterPath });
      continue;
    }
    // Distinguish legitimate same-work artwork from cross-title reuse.
    for (let i = 0; i < group.length; i += 1) {
      for (let j = i + 1; j < group.length; j += 1) {
        const a = group[i], b = group[j];
        if (sameWorkTitle(a.title, b.title)) {
          if (i === 0) fail(a, 'poster_shared_same_work', `poster ${hash} also used by "${b.title}" (same work)`, { sourceTitle: b.title, sourcePoster: b.posterPath });
          fail(b, 'poster_shared_same_work', `poster ${hash} also used by "${a.title}" (same work)`, { sourceTitle: a.title, sourcePoster: a.posterPath });
        } else {
          fail(a, 'poster_cross_title', `poster ${hash} belongs to "${b.title}" as well`, { sourceTitle: b.title, sourcePoster: b.posterPath });
          fail(b, 'poster_cross_title', `poster ${hash} belongs to "${a.title}" as well`, { sourceTitle: a.title, sourcePoster: a.posterPath });
        }
      }
    }
  }

  // -----------------------------------------------------------------------
  // CHECK 4 — card vs detail consistency (stored record vs detail view)
  // -----------------------------------------------------------------------
  for (const r of records) {
    const detail = getTitleDetail(r.type, r.id);
    if (!detail) continue;
    if ((detail.rating ?? null) !== (r.rating ?? null)) {
      fail(r, 'rating_card_detail_mismatch', `card renders ${r.rating} but detail renders ${detail.rating}`, { proposed: `use ${detail.rating ?? r.rating} in both views` });
    }
    if (detail.title !== r.title) {
      fail(r, 'rating_card_detail_mismatch', `card title "${r.title}" != detail title "${detail.title}"`);
    }
    if ((detail.posterPath ?? null) !== (r.posterPath ?? null)) {
      fail(r, 'rating_card_detail_mismatch', `card poster != detail poster`);
    }
  }

  // -----------------------------------------------------------------------
  // CHECK 5 — slug / URL integrity
  // -----------------------------------------------------------------------
  for (const r of records) {
    const slug = slugForTitle(r.type, r.id, r.title);
    const parsed = parseTitleSegment(slug);
    if (!parsed || parsed.id !== r.id) {
      fail(r, 'slug_empty', `slug "${slug}" does not round-trip to id ${r.id}`);
    }
    if (!slugifyTitle(r.title)) {
      fail(r, 'slug_empty', `title "${r.title}" slugifies to an empty slug (URL is id-only)`);
    }
    if (!matchesCatalogueSlug(r, slugifyTitle(r.title))) {
      fail(r, 'slug_empty', `slugified stored title does not match its own slug rule`);
    }
  }
  const slugCounts = new Map();
  for (const r of records) slugCounts.set(`${r.type}:${slugForTitle(r.type, r.id, r.title)}`, (slugCounts.get(`${r.type}:${slugForTitle(r.type, r.id, r.title)}`) ?? 0) + 1);
  for (const [slug, count] of slugCounts) {
    if (count > 1) fail(byKey.get(slug.split(':').slice(0, 2).join(':')) ?? records[0], 'slug_empty', `slug ${slug} used ${count} times`);
  }

  // -----------------------------------------------------------------------
  // CHECK 6 — field completeness by tier + raw-code detection
  // -----------------------------------------------------------------------
  const coverageFields = [
    ['overview', (r) => Boolean(r.overview?.trim())],
    ['cast', (r) => Boolean(r.castCount)],
    ['runtime', (r) => Boolean(r.runtime && r.runtime > 0)],
    ['rating', (r) => r.isUpcoming || (r.rating !== null && r.rating > 0)],
    ['voteCount', (r) => r.isUpcoming || r.voteCount > 0],
    ['genres', (r) => r.genres.length > 0],
    ['language', (r) => Boolean(r.originalLanguage)],
    ['country', (r) => Boolean(r.country)],
    ['poster', (r) => Boolean(r.posterPath)],
    ['backdrop', (r) => Boolean(r.backdropPath)],
  ];
  const coverage = {};
  for (const tier of ['curated', 'catalogue', 'overall']) {
    const pool = tier === 'curated' ? records.filter((r) => r.tier === 'curated')
      : tier === 'catalogue' ? records.filter((r) => r.tier === 'catalogue') : records;
    coverage[tier] = {};
    for (const [field, present] of coverageFields) {
      const have = pool.filter(present).length;
      coverage[tier][field] = { total: pool.length, present: have, missing: pool.length - have, pct: pool.length ? Number(((have / pool.length) * 100).toFixed(1)) : 100 };
    }
  }
  // The requested presentation check is full names rather than raw ISO codes.
  // Keep the code records visible as P2 findings; do not rewrite stored values.
  const codeStorage = { languageCodeRecords: 0, countryCodeRecords: 0, languageValues: {}, countryValues: {}, languageExamples: [], countryExamples: [] };
  for (const r of records) {
    const lang = (r.originalLanguage ?? '').trim();
    if (/^[a-z]{2,3}$/i.test(lang)) {
      codeStorage.languageCodeRecords += 1;
      codeStorage.languageValues[lang.toLowerCase()] = (codeStorage.languageValues[lang.toLowerCase()] ?? 0) + 1;
      if (codeStorage.languageExamples.length < 10) codeStorage.languageExamples.push(`${r.key}:${lang}`);
      fail(r, 'raw_language_code', `originalLanguage "${lang}" is stored as a code, not a full language name`, { severity: 'P2' });
    }
    const country = (r.country ?? '').trim();
    if (/^[A-Z]{2}$/i.test(country)) {
      codeStorage.countryCodeRecords += 1;
      codeStorage.countryValues[country.toUpperCase()] = (codeStorage.countryValues[country.toUpperCase()] ?? 0) + 1;
      if (codeStorage.countryExamples.length < 10) codeStorage.countryExamples.push(`${r.key}:${country}`);
      fail(r, 'raw_country_code', `country "${country}" is stored as a code, not a full country name`, { severity: 'P2' });
    }
  }

  // -----------------------------------------------------------------------
  // CHECK 7 — shows
  // -----------------------------------------------------------------------
  for (const r of records.filter((x) => x.type === 'tv')) {
    const status = (r.status ?? '').trim();
    if (!status) fail(r, 'show_status_missing', 'show has no status');
    else if (!['Ended', 'Returning', 'In Production', 'Canceled'].includes(status)) {
      fail(r, 'show_status_invalid', `status "${status}" is not a valid show status`, { proposed: `set a valid status (Ended / Returning / In Production)` });
    }
    if (r.isUpcoming && !['In Production'].includes(status) && status) {
      fail(r, 'show_status_invalid', `upcoming show has status "${status}"`);
    }
    const seasons = r.seasons;
    const episodes = seasons.flatMap((s) => s.episodes ?? []);
    if (r.declaredEpisodes > 0 && seasons.length === 0) {
      fail(r, 'show_seasons_mismatch', `declares ${r.declaredEpisodes} episodes but ships no season rows`);
    }
    if (seasons.length > 0 && r.declaredSeasons > 0 && seasons.length !== r.declaredSeasons) {
      fail(r, 'show_seasons_mismatch', `declares ${r.declaredSeasons} seasons but ships ${seasons.length} season rows`);
    }
    if (episodes.length > 0 && r.declaredEpisodes > 0 && episodes.length !== r.declaredEpisodes) {
      fail(r, 'show_seasons_mismatch', `declares ${r.declaredEpisodes} episodes but ships ${episodes.length} episode rows`);
    }
    const missingEpisodeRuntimes = episodes.filter((ep) => !Number.isFinite(ep.runtime) || ep.runtime <= 0);
    if (missingEpisodeRuntimes.length > 0) {
      fail(r, 'show_episode_runtime_missing', `${missingEpisodeRuntimes.length}/${episodes.length} episode rows have no positive runtime`);
    }
    const seenEp = new Map();
    for (const ep of episodes) {
      const ek = `${r.key}:${ep.seasonNumber}:${ep.episodeNumber}`;
      if (seenEp.has(ek)) fail(r, 'show_episode_dup', `duplicate episode row ${ek}`);
      seenEp.set(ek, true);
    }
    const numbers = seasons.map((s) => s.seasonNumber).sort((a, b) => a - b);
    if (numbers.length > 1 && numbers[0] > 1) {
      fail(r, 'show_season_gap', `season rows start at ${numbers[0]}; seasons 1-${numbers[0] - 1} missing while later seasons exist`);
    }
    if (numbers.length > 1 && !numbers.every((n, i) => n === (numbers[0] ?? 1) + i)) {
      fail(r, 'show_season_gap', `season numbers have gaps: ${numbers.join(', ')}`);
    }
    for (const s of seasons) {
      if ((s.episodes ?? []).length > 0 && s.episodeCount > 0 && s.episodes.length !== s.episodeCount) {
        fail(r, 'show_seasons_mismatch', `season ${s.seasonNumber} declares ${s.episodeCount} episodes but ships ${s.episodes.length} rows`);
      }
    }
    if (episodes.length >= 3) {
      const generic = episodes.filter((ep) => /^episode\s+\d+$/i.test((ep.name ?? '').trim()) && !ep.airDate && !ep.overview);
      if (generic.length === episodes.length) {
        fail(r, 'show_episode_names_generic', `all ${episodes.length} episodes are generic placeholders`);
      }
      const runtimes = [...new Set(episodes.map((ep) => ep.runtime).filter((v) => typeof v === 'number' && v > 0))];
      if (runtimes.length === 1 && episodes.length >= 3) {
        fail(r, 'show_episode_runtime_uniform', `all ${episodes.length} episodes share runtime ${runtimes[0]}m (copied placeholder)`);
      }
    }
  }

  // -----------------------------------------------------------------------
  // CHECK 8 — dates
  // -----------------------------------------------------------------------
  for (const r of records) {
    const date = /^\d{4}-\d{2}-\d{2}$/.test(r.releaseDate) ? r.releaseDate : '';
    if (date && r.year > 0 && Number(date.slice(0, 4)) !== r.year) {
      fail(r, 'year_mismatch', `year ${r.year} != release date ${date}`, { proposed: `set year ${date.slice(0, 4)} or fix the release date` });
    }
    if (date && date.slice(5) === '01-01') {
      fail(r, 'release_date_placeholder', `release date ${date} looks like a Jan 1 placeholder`, { severity: 'P2' });
    }
    if (date && date <= TODAY && UPCOMING_STATUS_PATTERN.test(r.status ?? '')) {
      fail(r, 'past_title_upcoming', `past release date ${date} has unreleased status "${r.status}"`, { proposed: 'confirm the source release date/status; do not mark a past title Upcoming' });
    }
    if (r.isUpcoming && r.rating !== null) {
      fail(r, 'rating_card_detail_mismatch', `upcoming title carries rating ${r.rating}`, { proposed: 'clear the rating until release' });
    }
    if (r.isUpcoming && r.voteCount > 0) {
      fail(r, 'rating_card_detail_mismatch', `upcoming title carries ${r.voteCount} votes`, { proposed: 'clear the vote count until release' });
    }
    if (!r.isUpcoming && r.releaseDate && !date && r.year > 0) {
      fail(r, 'release_date_placeholder', `releaseDate "${r.releaseDate}" is not a full ISO date`, { severity: 'P2' });
    }
  }

  // -----------------------------------------------------------------------
  // CHECK 9 — searchability
  // -----------------------------------------------------------------------
  const pubPool = records.filter((r) => {
    const item = ALL_MEDIA_ITEMS.find((i) => keyOf(i) === r.key);
    // Publication gating already applied upstream; ALL_MEDIA_ITEMS is the pool.
    return Boolean(item);
  });
  for (const r of pubPool) {
    const res = searchCatalogue(ALL_MEDIA_ITEMS, r.title, { limit: 20 });
    if (!res.items.some((hit) => hit.id === r.id && hit.type === r.type)) {
      fail(r, 'unfindable_by_title', `exact stored title "${r.title}" does not resolve in the search index`);
    }
    const official = r.official;
    if (official?.titles?.length) {
      const alias = official.titles[0];
      // The search index normalizes to Latin alphanumerics; non-Latin
      // aliases (CJK, Arabic) can never resolve there by design, so they
      // are excluded from this check rather than reported as failures.
      const aliasLatin = normalize(alias);
      if (aliasLatin && normalizeIdentityTitle(alias) !== normalizeIdentityTitle(r.title)) {
        const aliasRes = searchCatalogue(ALL_MEDIA_ITEMS, alias, { limit: 20 });
        if (!aliasRes.items.some((hit) => hit.id === r.id && hit.type === r.type)) {
          fail(r, 'unfindable_by_alias', `official title alias "${alias}" does not resolve to the record`);
        }
      }
    }
  }

  // -----------------------------------------------------------------------
  // Provider layer (bulk /info cache from the enrichment pipeline)
  // -----------------------------------------------------------------------
  const bulkCache = await loadBulkProviderCache();
  const bulkRows = [...bulkCache.values()].filter((row) => row && row.type && row.id);
  console.log(`Provider layer: ${bulkRows.length} cached /info records (movie ${bulkRows.filter((r) => r.type === 'movie').length}, tv ${bulkRows.filter((r) => r.type === 'tv').length})`);

  // Provider-layer structural checks.
  const bulkStructural = [];
  const bulkImdb = new Map();
  const bulkCross = new Map();
  for (const row of bulkRows) {
    const types = bulkCross.get(row.id) ?? new Set();
    types.add(row.type);
    bulkCross.set(row.id, types);
    if (row.imdbId) {
      const imdbId = String(row.imdbId);
      if (!/^tt\d+$/.test(imdbId)) {
        bulkStructural.push({ key: `${row.type}:${row.id}`, type: row.type, id: row.id, title: row.title ?? '', check: 'imdb_id_invalid', detail: `IMDb id "${imdbId}" does not match tt + digits` });
      }
      bulkImdb.set(imdbId, [...(bulkImdb.get(imdbId) ?? []), `${row.type}:${row.id}`]);
    }
  }
  const bulkDuplicateImdbIds = [...bulkImdb.entries()]
    .filter(([, keys]) => keys.length > 1)
    .map(([imdbId, keys]) => ({ imdbId, keys }));
  const bulkUnavailable = bulkRows.filter((r) => r.unavailable).length;
  for (const row of bulkRows) {
    for (const issue of checkBulkRecord(row, CURRENT_YEAR)) {
      bulkStructural.push({ key: `${row.type}:${row.id}`, type: row.type, id: row.id, title: row.title ?? '', check: issue.check, detail: issue.detail });
    }
  }
  const bulkOverlap = [...bulkCross.entries()].filter(([, t]) => t.size > 1);

  // -----------------------------------------------------------------------
  // TMDB-by-ID verification (network, resumable)
  // -----------------------------------------------------------------------
  const compareTitles = (stored, source, official) => {
    const s = cleanProviderTitle(String(stored ?? ''), undefined).title;
    const t = cleanProviderTitle(String(source ?? ''), undefined).title;
    const ns = normalizeIdentityTitle(s);
    const nt = normalizeIdentityTitle(t);
    if (!nt) return 'missing';
    if (ns === nt) return 'match';
    if (official?.titles?.some((alias) => normalizeIdentityTitle(cleanProviderTitle(alias).title) === ns)) return 'alias';
    return 'mismatch';
  };

  async function verifyAgainstTmdb(record, sourceRow, context) {
    if (record.type === 'tv' && record.id === EVOLUTION_ID) {
      const key = 'tv:4057:season:16';
      let cached = cacheGet(caches.tmdb, key, 0);
      if (!cached && !SKIP_NETWORK) {
        const { status, body } = await pacedFetch('https://www.themoviedb.org/tv/4057-criminal-minds/season/16?language=en-US');
        const valid = status === 200 && /property="og:title" content="Season 16"/.test(body) &&
          body.includes('/tv/4057-criminal-minds/season/16') && body.includes('4R3NdjNPfA2RTIrFnvFmoP4KGZQ');
        cached = { http: status, valid };
        await cachePut(caches.tmdb, key, cached);
      }
      if (!cached?.valid) fail(record, 'tmdb_type_unconfirmed', 'Could not verify the TMDB season behind the Evolution catalogue entry.');
      return;
    }
    // sourceRow: the catalogue-side values being verified
    const page = SKIP_NETWORK
      ? (cacheGet(caches.tmdb, `${record.type}:${record.id}`, 0)?.parsed ?? undefined)
      : await fetchTmdbPage(record.type, record.id);
    if (!page || page.error || page.unparseable) {
      fail(record, 'tmdb_type_unconfirmed', `TMDB page could not be fetched (http ${page?.http ?? 'n/a'}) ${context}`);
      return;
    }
    if (page.missing || page.guard) {
      fail(record, 'tmdb_missing', `official TMDB page ${record.type}/${record.id} ${page.missing ? 'does not exist (404)' : 'did not return identity data'}`, context);
      return;
    }
    // Record the source values on the failure entries for this record.
    const withSource = (extra) => ({ sourceTitle: page.title, sourcePoster: page.posterUrl || page.posterHash, ...extra });

    if (page.mediaType !== record.type) {
      fail(record, 'wrong_type', `stored as ${record.type} but TMDB id ${record.id} is a ${page.mediaType} ("${page.title}")`, withSource({}));
      return;
    }
    const titleVerdict = compareTitles(record.title, page.title, record.official);
    if (titleVerdict === 'mismatch') {
      fail(record, 'title_mismatch', `stored title "${record.title}" does not match TMDB title "${page.title}" for id ${record.id}`, withSource({ proposed: `retitle to "${page.title}" or verify the id` }));
    } else if (titleVerdict === 'alias') {
      fail(record, 'title_alias_only', `stored title "${record.title}" is an accepted alias of TMDB "${page.title}"`, withSource({ severity: 'P2' }));
    } else if (titleVerdict === 'missing') {
      fail(record, 'title_mismatch', `TMDB page for ${record.id} has no title`, withSource({}));
    }
    if (record.year && page.year && record.year !== page.year) {
      const isAlias = record.official?.alternateYears?.includes(record.year);
      fail(record, isAlias ? 'year_alias_only' : 'year_mismatch',
        `stored year ${record.year} != TMDB ${page.year}${isAlias ? ' (recorded alternate year)' : ''}`,
        withSource({ proposed: isAlias ? undefined : `set year ${page.year}` }));
    }
    if (record.releaseDate && page.releaseDate && record.releaseDate !== page.releaseDate) {
      fail(record, 'release_date_mismatch', `stored releaseDate ${record.releaseDate} != TMDB ${page.releaseDate}`, withSource({ proposed: `set releaseDate ${page.releaseDate}` }));
    }
    if (record.imdbId && page.imdbId && record.imdbId !== page.imdbId) {
      fail(record, 'imdb_mismatch', `stored imdbId ${record.imdbId} != TMDB ${page.imdbId} for id ${record.id}`, withSource({ proposed: `set imdbId ${page.imdbId}` }));
    }
    if (record.posterPath) {
      const storedHash = posterHash(record.posterPath);
      if (page.posterHash && storedHash !== page.posterHash) {
        // Cross-check: does the stored hash belong to another record?
        const owner = [...posterGroups.entries()].find(([hash, group]) => hash === storedHash && group.length > 0);
        const crossOwner = owner && owner[1].some((other) => other.key !== record.key && !sameWorkTitle(other.title, record.title));
        if (crossOwner) {
          fail(record, 'poster_cross_title', `stored poster ${storedHash} is shared across different titles`, withSource({}));
        } else {
          fail(record, 'poster_replaced', `stored poster ${storedHash} differs from current TMDB artwork ${page.posterHash}`, withSource({ severity: 'P2' }));
        }
      }
    }
    if (record.overview) {
      const issues = overviewIssues(record.overview);
      if (issues.some((i) => i !== 'too short')) {
        fail(record, 'overview_corrupt', `overview issues: ${issues.join(', ')} — "${record.overview.slice(0, 110)}"`,
          withSource({ proposed: `replace with the TMDB synopsis for id ${record.id}` }));
      } else if (page.description && jaccard(tokenSet(record.overview), tokenSet(page.description)) < 0.06) {
        fail(record, 'overview_divergent_source', `overview shares almost no vocabulary with the TMDB synopsis (different-source text)`, withSource({ severity: 'P2' }));
      }
    } else if (record.tier !== 'provider-layer' && record.tier !== 'latest-feed') {
      fail(record, 'overview_corrupt', 'overview is empty', withSource({ severity: 'P1' }));
    }
    if (page.durationMin && record.runtime && Math.abs(page.durationMin - record.runtime) / Math.max(page.durationMin, record.runtime) > 0.12) {
      fail(record, 'runtime_divergent', `stored runtime ${record.runtime}m vs TMDB ${page.durationMin}m`, withSource({ severity: 'P2' }));
    }
  }

  async function runPool(pool, worker, label) {
    let cursor = 0;
    let done = 0;
    const reportEvery = Math.max(10, Math.floor(pool.length / 10));
    const run = async () => {
      while (cursor < pool.length) {
        const item = pool[cursor++];
        await worker(item);
        done += 1;
        if (done % reportEvery === 0) {
          await flushCaches();
          console.log(`  ${label}: ${done}/${pool.length}`);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, Math.max(1, pool.length)) }, run));
    await flushCaches();
  }

  if (!SKIP_NETWORK || SAMPLE === 0) {
    await runPool(tmdbTargets, (r) => verifyAgainstTmdb(r, r, ''), 'stored');
  }

  // Bulk-layer sample: verify provider rows against TMDB by ID.
  if (BULK_SAMPLE > 0 && !SKIP_NETWORK) {
    const bulkSample = sampleArray(bulkRows.filter((r) => !r.unavailable && r.title), BULK_SAMPLE, rng);
    for (const row of bulkSample) checkedTargets.bulk.add(`${row.type}:${row.id}`);
    await runPool(bulkSample, async (row) => {
      const record = {
        key: `${row.type}:${row.id}`, type: row.type, id: row.id, title: row.title ?? '',
        imdbId: row.imdbId ?? '', year: row.year ?? 0, posterPath: row.poster ?? null,
        overview: '', releaseDate: '', rating: row.rating ?? null, runtime: null,
        official: TMDB_IDENTITIES[`${row.type}:${row.id}`], tier: 'provider-layer',
      };
      await verifyAgainstTmdb(record, row, '(provider layer)');
    }, 'bulk sample');
  }

  // Cross-type id overlap sample: same numeric id listed as movie AND tv.
  if (CROSS_SAMPLE > 0 && !SKIP_NETWORK && bulkOverlap.length) {
    const crossSample = sampleArray(bulkOverlap.map(([id]) => id), CROSS_SAMPLE, rng);
    const pairs = [];
    for (const id of crossSample) {
      for (const type of ['movie', 'tv']) {
        const row = bulkCache.get(`${type}:${id}`);
        if (row && !row.unavailable) pairs.push(row);
      }
    }
    for (const row of pairs) checkedTargets.crossType.add(`${row.type}:${row.id}`);
    await runPool(pairs, async (row) => {
      const page = await fetchTmdbPage(row.type, row.id);
      if (page && !page.error && !page.missing && page.mediaType !== row.type) {
        const record = { key: `${row.type}:${row.id}`, type: row.type, id: row.id, title: row.title ?? '', imdbId: row.imdbId ?? '', year: row.year ?? 0, posterPath: row.poster ?? null, tier: 'provider-layer' };
        fail(record, 'cross_type_conflict', `provider lists id ${row.id} as ${row.type} but TMDB says ${page.mediaType} ("${page.title}")`, { sourceTitle: page.title });
      } else if (page?.missing) {
        const record = { key: `${row.type}:${row.id}`, type: row.type, id: row.id, title: row.title ?? '', imdbId: row.imdbId ?? '', year: row.year ?? 0, posterPath: row.poster ?? null, tier: 'provider-layer' };
        fail(record, 'cross_type_conflict', `provider lists id ${row.id} as ${row.type} but TMDB has no such ${row.type} (404)`);
      }
    }, 'cross-type');
  }

  // Latest-feed sample: newest provider rows as actually displayed.
  if (LATEST_SAMPLE > 0 && !SKIP_NETWORK) {
    for (const type of ['movie', 'tv']) {
      const cached = cacheGet(caches.latest, type, 12 * 3600_000);
      let rows = cached?.rows;
      if (!rows) {
        const { status, body } = await pacedFetch(LATEST_FEED[type], { accept: 'application/json', timeoutMs: 20000 });
        try {
          const data = JSON.parse(body);
          rows = status === 200 && Array.isArray(data?.result) ? data.result.slice(0, 250) : [];
        } catch { rows = []; }
        await cachePut(caches.latest, type, { rows });
      }
      const sampled = sampleArray(rows, Math.ceil(LATEST_SAMPLE / 2), rng);
      for (const row of sampled) {
        const id = Number(row.tmdb_id);
        if (Number.isSafeInteger(id) && id > 0) checkedTargets.latest.add(`${type}:${id}:latest`);
      }
      await runPool(sampled, async (row) => {
        const id = Number(row.tmdb_id);
        if (!Number.isSafeInteger(id) || id <= 0) return;
        const info = await fetchProviderInfo(type, id);
        const record = {
          key: `${type}:${id}:latest`, type, id, title: String(row.title ?? ''), imdbId: /^tt\d+$/.test(String(row.imdb_id ?? '')) ? row.imdb_id : '',
          year: info.year || 0, posterPath: info.poster || null, overview: '', releaseDate: '', rating: info.rating, runtime: null,
          official: TMDB_IDENTITIES[`${type}:${id}`], tier: 'latest-feed',
        };
        if (info.unavailable) {
          fail(record, 'latest_provider_identity', `latest-feed row "${row.title}" (${type}:${id}) has no /info record (unavailable upstream)`);
          return;
        }
        if (info.imdbId && row.imdb_id && info.imdbId !== row.imdb_id) {
          fail(record, 'latest_provider_identity', `feed imdb ${row.imdb_id} != /info imdb ${info.imdbId} for ${type}:${id}`, { sourceTitle: info.title });
        }
        await verifyAgainstTmdb(record, info, '(latest feed)');
      }, `latest ${type}`);
    }
  }

  // -----------------------------------------------------------------------
  // Poster reachability (HEAD-style, sampled; local assets checked on disk)
  // -----------------------------------------------------------------------
  const localPosterRoot = path.join(PROJECT_ROOT, 'public');
  const remotePosters = new Map();
  for (const r of records) {
    if (!r.posterPath) continue;
    if (r.posterPath.startsWith('/assets/')) {
      const file = path.join(localPosterRoot, r.posterPath.replace(/^\//, ''));
      if (!existsSync(file)) fail(r, 'poster_local_missing', `local poster asset missing on disk: ${r.posterPath}`);
    } else if (/^https?:\/\//.test(r.posterPath)) {
      remotePosters.set(r.posterPath, [...(remotePosters.get(r.posterPath) ?? []), r]);
    }
  }
  if (POSTER_HEAD > 0 && !SKIP_NETWORK) {
    const urls = [...remotePosters.keys()];
    const chosen = sampleArray(urls, POSTER_HEAD, rng);
    for (const url of chosen) for (const record of remotePosters.get(url) ?? []) checkedTargets.posters.add(record.key);
    console.log(`Poster reachability: ${chosen.length}/${urls.length} remote posters`);
    await runPool(chosen, async (url) => {
      const status = await headPoster(url);
      if (status !== 200) {
        for (const r of remotePosters.get(url)) {
          fail(r, 'poster_404', `poster URL returned HTTP ${status}: ${url}`);
        }
      }
    }, 'posters');
  }

  // -----------------------------------------------------------------------
  // CHECK 10 — count reconciliation
  // -----------------------------------------------------------------------
  const summary = getLibrarySummary();
  const providerIndexStats = await inspectProviderIndexes(new Set(bulkCache.keys()));
  const counts = {
    stored: { total: records.length, ...summary },
    providerIndex: providerIndexStats,
    site: SITE_COUNTS_MEASURED,
    siteVsProviderIndex: {
      movies: providerIndexStats.byType.movie.uniqueIds - SITE_COUNTS_MEASURED.moviesFullLibrary,
      shows: providerIndexStats.byType.tv.uniqueIds - SITE_COUNTS_MEASURED.showsFullLibrary,
    },
    providerLayer: {
      cachedRecords: bulkRows.length,
      unavailable: bulkUnavailable,
      duplicateImdbIdCount: bulkDuplicateImdbIds.length,
      duplicateImdbIdList: bulkDuplicateImdbIds,
      crossTypeIds: bulkOverlap.length,
      crossTypeIdList: bulkOverlap.map(([id, types]) => ({ id, types: [...types] })),
      duplicateKeys: providerIndexStats.duplicateTypedIds.length,
    },
    explanation: {
      fullLibrary: 'The local provider-index files contain typed IDs only (no title metadata); their unique row counts are compared with the site counts measured on 2026-12-13. These are not counts of the 391 metadata-rich app catalogue records.',
      latest: 'Latest counts are the site pagination totals measured on 2026-12-13: 250 movie cards and 250 show cards.',
      showsDrop: 'The current local TV provider index has 21,053 unique IDs and the Dec 13 site measurement is also 21,053. The available historical artifacts show 21,019 IDs on Dec 10 and 21,041 on Dec 11, so those snapshots grew rather than explaining a drop to 21,053. No repository artifact or source file records the earlier 30,842 figure; its exact cause cannot be established from this checkout. The evidence supports a change in count source/scope or a stale earlier display, not a deletion from the 391-record app catalogue.',
    },
  };

  // -----------------------------------------------------------------------
  // Report
  // -----------------------------------------------------------------------
  await flushCaches();

  const checkedRecords = records.length;
  const storedFailingKeys = new Set([...recordFailures.keys()].filter((key) => storedRecordKeys.has(key)));
  const storedFailing = storedFailingKeys.size;
  const checkedRecordKeys = new Set([
    ...storedRecordKeys,
    ...checkedTargets.stored,
    ...checkedTargets.bulk,
    ...checkedTargets.crossType,
    ...checkedTargets.latest,
  ]);
  const auditFailingKeys = new Set([...recordFailures.keys()].filter((key) => checkedRecordKeys.has(key)));
  const auditRecordsChecked = checkedRecordKeys.size;
  const auditFailing = auditFailingKeys.size;
  const bySeverity = { P0: new Set(), P1: new Set(), P2: new Set() };
  const storedBySeverity = { P0: new Set(), P1: new Set(), P2: new Set() };
  for (const [key, bucket] of recordFailures) {
    bySeverity[bucket.worst].add(key);
    if (storedRecordKeys.has(key)) storedBySeverity[bucket.worst].add(key);
  }

  const tmdbScopeKeys = new Set([
    ...checkedTargets.stored,
    ...checkedTargets.bulk,
    ...checkedTargets.crossType,
    ...checkedTargets.latest,
  ]);
  const perCheck = new Map(Object.entries(SEVERITY).map(([check, severity]) => [
    check,
    { check, severity, failedRecords: new Set() },
  ]));
  for (const f of failures) perCheck.get(f.check)?.failedRecords.add(f.key);
  const tmdbChecks = new Set([
    'title_mismatch', 'wrong_type', 'imdb_mismatch', 'tmdb_missing', 'year_mismatch',
    'year_alias_only', 'release_date_mismatch', 'poster_cross_title', 'poster_replaced',
    'overview_corrupt', 'overview_divergent_source', 'runtime_divergent', 'tmdb_type_unconfirmed',
    'title_alias_only',
  ]);
  const checkTargets = (check) => {
    if (check === 'poster_404') return checkedTargets.posters;
    if (check === 'latest_provider_identity') return checkedTargets.latest;
    if (check === 'cross_type_conflict') return new Set([...storedRecordKeys, ...checkedTargets.crossType]);
    if (['poster_cross_title', 'imdb_mismatch', 'year_mismatch', 'overview_corrupt', 'wrong_type'].includes(check)) {
      return new Set([...storedRecordKeys, ...tmdbScopeKeys]);
    }
    if (tmdbChecks.has(check)) return tmdbScopeKeys;
    return storedRecordKeys;
  };
  const checks = [...perCheck.values()].map(({ failedRecords, ...check }) => {
    const targetKeys = checkTargets(check.check);
    const failed = [...failedRecords].filter((key) => targetKeys.has(key)).length;
    const total = targetKeys.size;
    return {
      ...check,
      total,
      failed,
      passed: Math.max(0, total - failed),
      failPct: total ? Number(((failed / total) * 100).toFixed(2)) : 0,
      passPct: total ? Number((((total - failed) / total) * 100).toFixed(2)) : 100,
    };
  }).sort((a, b) => a.severity.localeCompare(b.severity) || b.failed - a.failed);

  // Worst offenders: P0 first, then P1, curated tier first.
  const worst = [...recordFailures.values()]
    .sort((a, b) => {
      const rank = { P0: 0, P1: 1, P2: 2, P3: 3 };
      if (rank[a.worst] !== rank[b.worst]) return rank[a.worst] - rank[b.worst];
      const tierRank = { curated: 0, catalogue: 1, 'provider-layer': 2, 'latest-feed': 3 };
      if ((tierRank[a.record.tier] ?? 9) !== (tierRank[b.record.tier] ?? 9)) return (tierRank[a.record.tier] ?? 9) - (tierRank[b.record.tier] ?? 9);
      return b.checks.length - a.checks.length;
    })
    .slice(0, 20);

  const report = {
    generatedAt: new Date().toISOString(),
    schema: SCHEMA_FIELDS,
    codeStorage,
    durationSec: Number(((Date.now() - started) / 1000).toFixed(1)),
    options: { SAMPLE, BULK_SAMPLE, LATEST_SAMPLE, CROSS_SAMPLE, POSTER_HEAD, SKIP_NETWORK, SEED },
    totals: {
      storedRecords: checkedRecords,
      storedFailing,
      storedClean: checkedRecords - storedFailing,
      storedPassRate: checkedRecords ? Number((((checkedRecords - storedFailing) / checkedRecords) * 100).toFixed(2)) : 100,
      auditRecordsChecked,
      auditFailing,
      auditClean: auditRecordsChecked - auditFailing,
      auditPassRate: auditRecordsChecked ? Number((((auditRecordsChecked - auditFailing) / auditRecordsChecked) * 100).toFixed(2)) : 100,
      p0Records: bySeverity.P0.size,
      p1Records: bySeverity.P1.size,
      p2Records: bySeverity.P2.size,
      storedP0Records: storedBySeverity.P0.size,
      storedP1Records: storedBySeverity.P1.size,
      storedP2Records: storedBySeverity.P2.size,
      failureRows: failures.length,
      bulkStructuralFailures: bulkStructural.length,
    },
    checks,
    coverage,
    counts,
    worst: worst.map((bucket) => ({
      key: bucket.record.key, tier: bucket.record.tier, worst: bucket.worst,
      stored: {
        title: bucket.record.title, year: bucket.record.year, imdbId: bucket.record.imdbId,
        poster: bucket.record.posterPath, releaseDate: bucket.record.releaseDate, status: bucket.record.status,
      },
      failures: bucket.checks,
    })),
    proposedFixes: failures.filter((f) => f.proposed && f.severity !== 'P2').slice(0, 200).map((f) => ({
      key: f.key, check: f.check, field: f.check.replace(/_.*/, ''), proposed: f.proposed,
    })),
  };

  // CSV: one row per failing record.
  const csvHeader = ['id', 'media_type', 'tmdb_id', 'imdb_id', 'stored_title', 'source_title', 'stored_poster', 'source_poster', 'year', 'failed_checks', 'severity'];
  const csvRows = [];
  for (const bucket of recordFailures.values()) {
    const r = bucket.record;
    const src = bucket.checks.find((c) => c.sourceTitle || c.sourcePoster) ?? {};
    csvRows.push([
      r.id, r.type, r.id, r.imdbId ?? '', r.title, src.sourceTitle ?? '',
      r.posterPath ?? '', src.sourcePoster ?? '', r.year,
      bucket.checks.map((c) => c.check).join(';'), bucket.worst,
    ].map(csvCell).join(','));
  }
  const csv = [csvHeader.join(','), ...csvRows].join('\n') + '\n';

  // CSV: one row per failed check.
  const detailCsv = [
    ['id', 'media_type', 'tmdb_id', 'imdb_id', 'stored_title', 'source_title', 'stored_poster', 'source_poster', 'year', 'check', 'severity', 'detail', 'proposed_fix', 'tier'].join(','),
    ...failures.map((f) => [f.id, f.type, f.tmdbId, f.imdbId, f.storedTitle, f.sourceTitle, f.storedPoster, f.sourcePoster, f.year, f.check, f.severity, f.detail, f.proposed, f.tier].map(csvCell).join(',')),
  ].join('\n') + '\n';

  const summaryLines = [
    'FlickAdda raw data integrity report',
    `Generated: ${report.generatedAt} (${report.durationSec}s)`,
    '',
    `Stored records checked: ${checkedRecords} | failing ${storedFailing} | clean ${report.totals.storedClean} (${report.totals.storedPassRate}%)`,
    `Unique audited record keys (stored + samples): ${auditRecordsChecked} | failing ${auditFailing} | clean ${report.totals.auditClean} (${report.totals.auditPassRate}%)`,
    `Severity across audited keys: P0 ${bySeverity.P0.size} | P1 ${bySeverity.P1.size} | P2 ${bySeverity.P2.size}; stored only: P0 ${storedBySeverity.P0.size} | P1 ${storedBySeverity.P1.size} | P2 ${storedBySeverity.P2.size}`,
    'Catalogue: TypeScript data files/provider ID lists; no media database table found.',
    'Absent fields: original_title, separate tmdb_id, poster_url. id is TMDB id; type is media_type.',
    `Raw code values: language ${codeStorage.languageCodeRecords}/${checkedRecords}; country ${codeStorage.countryCodeRecords}/${checkedRecords}.`,
    '',
    'Per-check results (failed records / total; pass rate):',
    ...checks.map((c) => `  ${c.severity}  ${c.check.padEnd(34)} ${String(c.failed).padStart(6)}/${c.total}  ${c.passPct}% pass`),
    '',
    'Coverage by tier (% present; curated / catalogue / overall):',
    ...coverageFields.map(([field]) => {
      const c = coverage.curated[field], e = coverage.catalogue[field], o = coverage.overall[field];
      return `  ${field.padEnd(12)} ${String(c.pct).padStart(6)}% ${String(e.pct).padStart(7)}% ${String(o.pct).padStart(8)}%   (missing ${o.missing}/${o.total})`;
    }),
    '',
    'Provider layer (cached /info): ' +
      `${bulkRows.length} rows, ${bulkUnavailable} unavailable, ${bulkDuplicateImdbIds.length} duplicate IMDb IDs, ${bulkOverlap.length} IDs listed as both movie and tv, ${bulkStructural.length} structural failures`,
    '',
    'Count reconciliation:',
    `  site Movies Full Library  ${counts.site.moviesFullLibrary.toLocaleString('en-US')}  = live movie ID list (${counts.site.liveIdList.movie.toLocaleString('en-US')})`,
    `  site Shows Full Library   ${counts.site.showsFullLibrary.toLocaleString('en-US')}  = live tv ID list (${counts.site.liveIdList.tv.toLocaleString('en-US')})`,
    `  site Latest (movies/shows) ${counts.site.moviesLatest} / ${counts.site.showsLatest}  = 5 feed pages x 50`,
    `  local provider indexes    movies ${providerIndexStats.byType.movie.uniqueIds}/${providerIndexStats.byType.movie.rows} unique; shows ${providerIndexStats.byType.tv.uniqueIds}/${providerIndexStats.byType.tv.rows} unique; duplicate typed IDs ${providerIndexStats.duplicateTypedIds.length}; index IDs missing cached provider metadata ${providerIndexStats.missingCacheRecords.length}; stale cache keys ${providerIndexStats.cacheRecordsNotInIndex.length}`,
    `  stored catalogue          ${checkedRecords} (movies ${summary.movies}, shows ${summary.shows})`,
    `  Shows Full Library 30,842 -> 21,053: ${counts.explanation.showsDrop}`,
    '',
    'Proposed fixes (NOT applied): ' + report.proposedFixes.length,
  ].join('\n');

  await writeFile(path.join(OUT_DIR, 'integrity-report.json'), JSON.stringify(report, null, 2), 'utf8');
  await writeFile(path.join(OUT_DIR, 'integrity-failures.csv'), csv, 'utf8');
  await writeFile(path.join(OUT_DIR, 'integrity-failure-details.csv'), detailCsv, 'utf8');
  await writeFile(path.join(OUT_DIR, 'integrity-summary.txt'), summaryLines + '\n', 'utf8');
  // Provider-layer structural failures as their own CSV.
  await writeFile(path.join(OUT_DIR, 'integrity-provider-structural.csv'), [
    ['type', 'id', 'key', 'title', 'check', 'detail'].join(','),
    ...bulkStructural.map((row) => [row.type, row.id, row.key, row.title, row.check, row.detail].map(csvCell).join(',')),
  ].join('\n') + '\n', 'utf8');

  console.log('\n' + summaryLines);

  console.log('\nTop 20 worst offenders:');
  for (const bucket of worst) {
    const r = bucket.record;
    const top = [...bucket.checks].sort((a, b) => {
      const rank = { P0: 0, P1: 1, P2: 2, P3: 3 };
      return (rank[a.severity] ?? 9) - (rank[b.severity] ?? 9);
    })[0];
    console.log(`  [${bucket.worst}] ${r.key} "${r.title}" (${r.year || '?'}) tier=${r.tier}`);
    console.log(`      ${top.check}: ${top.detail}`);
    if (top.sourceTitle) console.log(`      source title: "${top.sourceTitle}"${top.sourcePoster ? ` | source poster: ${top.sourcePoster}` : ''}`);
    if (top.proposed) console.log(`      proposed fix (not applied): ${top.proposed}`);
  }

  console.log(`\nReports written to ${OUT_DIR}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
