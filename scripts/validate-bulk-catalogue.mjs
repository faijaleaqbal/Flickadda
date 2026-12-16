#!/usr/bin/env node
// Bulk metadata validation across the full provider catalogue.
//
// The curated catalogue in src/data is only ~430 titles. The site can also
// browse every title in the provider's ID index (src/data/provider-index),
// which is ~118k titles. This script resolves each indexed ID against the
// metadata provider and applies provider-scope metadata checks to it.
//
// Read-only with respect to the app and the provider: it only issues GET
// requests against /info/{type}/{id}.json and writes a local report. Every
// resolved record is cached, so an interrupted run resumes instead of
// re-fetching.
//
// Usage:
//   node --experimental-strip-types --experimental-loader ./scripts/ts-resolve-loader.mjs \
//     scripts/validate-bulk-catalogue.mjs [--limit N] [--concurrency N] [--out <dir>] [--cache <file>]

import { mkdir, readFile, appendFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';

import { checkBulkRecord, normalizeText } from './lib/bulk-checks.mjs';

const args = process.argv.slice(2);
const argValue = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const LIMIT = Number(argValue('--limit', '0')) || 0;
// 'movie', 'tv' or 'both'. Splitting the run lets the two index halves be
// fetched concurrently; the caches are merged afterwards.
const SCOPE = argValue('--type', 'both');
const CONCURRENCY = Number(argValue('--concurrency', '48')) || 48;
const OUT_DIR = path.resolve(process.cwd(), argValue('--out', 'reports/metadata-validation'));
const CACHE_PATH = path.resolve(process.cwd(), argValue('--cache', 'temp/bulk-provider-cache.jsonl'));

const PROVIDER = 'https://vidsrc.sh';
const USER_AGENT = 'MovieDekho catalogue metadata audit';

async function loadIndex() {
  const root = path.resolve(process.cwd(), 'src/data/provider-index');
  const entries = [];
  for (const [type, file] of [['movie', 'movie.txt'], ['tv', 'tv.txt']]) {
    const body = await readFile(path.join(root, file), 'utf8');
    for (const token of body.trim().split(/\s+/)) {
      if (/^[1-9]\d*$/.test(token)) entries.push({ type, id: Number(token) });
    }
  }
  return entries;
}

async function loadCache() {
  if (!existsSync(CACHE_PATH)) return new Map();
  const body = await readFile(CACHE_PATH, 'utf8');
  const map = new Map();
  for (const line of body.split('\n')) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line);
      map.set(`${row.type}:${row.id}`, row);
    } catch {
      // A truncated final line from an interrupted run is simply skipped.
    }
  }
  return map;
}

async function fetchRecord(entry) {
  const url = `${PROVIDER}/info/${entry.type}/${entry.id}.json`;
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
        signal: AbortSignal.timeout(20000),
      });
      if (res.status === 429) {
        await new Promise((s) => setTimeout(s, 3000 * (attempt + 1)));
        continue;
      }
      const text = await res.text();
      let body = {};
      try {
        body = JSON.parse(text);
      } catch {
        return { type: entry.type, id: entry.id, http: res.status, unavailable: true, reason: 'unparseable' };
      }
      if (body.status_code !== 200 || !body.title) {
        return {
          type: entry.type,
          id: entry.id,
          http: res.status,
          unavailable: true,
          reason: body.status_code === 404 ? 'not found' : `status ${body.status_code}`,
        };
      }
      const seasons = Array.isArray(body.seasons) ? body.seasons : [];
      return {
        type: entry.type,
        id: entry.id,
        http: res.status,
        unavailable: false,
        title: String(body.title),
        year: Number(body.year) || 0,
        rating: typeof body.imdb_rating === 'number' ? body.imdb_rating : null,
        poster: typeof body.poster === 'string' ? body.poster : null,
        adult: body.adult === true,
        imdbId: typeof body.imdb_id === 'string' ? body.imdb_id : '',
        seasonCount: seasons.length,
        seasonNumbers: seasons.map((s) => Number(s.season)).filter((n) => Number.isFinite(n)),
        episodeSum: seasons.reduce((sum, s) => sum + (Number(s.episodes) || 0), 0),
        totalEpisodes: Number(body.total_episodes) || 0,
      };
    } catch {
      await new Promise((s) => setTimeout(s, 1000 * (attempt + 1)));
    }
  }
  return { type: entry.type, id: entry.id, http: 0, unavailable: true, reason: 'network' };
}
async function main() {
  const started = Date.now();
  const index = await loadIndex();
  const scoped = SCOPE === 'both' ? index : index.filter((entry) => entry.type === SCOPE);
  const target = LIMIT > 0 ? scoped.slice(0, LIMIT) : scoped;
  const cache = await loadCache();

  console.log(`Provider index: ${index.length} ids (movies ${index.filter((e) => e.type === 'movie').length}, tv ${index.filter((e) => e.type === 'tv').length})`);
  console.log(`Target: ${target.length} ids | concurrency ${CONCURRENCY} | cache ${CACHE_PATH}`);

  await mkdir(path.dirname(CACHE_PATH), { recursive: true });
  await mkdir(OUT_DIR, { recursive: true });

  let cursor = 0;
  let fetched = 0;
  let reused = 0;
  let pending = [];
  const rows = [];

  const flush = async () => {
    if (!pending.length) return;
    await appendFile(CACHE_PATH, pending.map((row) => JSON.stringify(row)).join('\n') + '\n', 'utf8');
    pending = [];
  };

  const worker = async () => {
    while (cursor < target.length) {
      const entry = target[cursor++];
      const cacheKey = `${entry.type}:${entry.id}`;
      let record = cache.get(cacheKey);
      if (record) {
        reused += 1;
      } else {
        record = await fetchRecord(entry);
        cache.set(cacheKey, record);
        pending.push(record);
        fetched += 1;
        if (pending.length >= 200) await flush();
      }
      rows.push(record);
    }
  };

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  await flush();

  const elapsed = (Date.now() - started) / 1000;
  console.log(`Resolved ${rows.length} ids in ${elapsed.toFixed(0)}s (${fetched} fetched, ${reused} cached) -> ${(rows.length / elapsed).toFixed(1)} rps`);

  // --- checks ---------------------------------------------------------
  const perCheck = new Map();
  const failing = [];
  const failedTitles = new Map();
  const seenTitleYear = new Map();
  const seenTitle = new Map();

  for (const record of rows) {
    const issues = checkBulkRecord(record);
    if (!issues.length) continue;
    failedTitles.set(`${record.type}:${record.id}`, record);
    for (const issue of issues) {
      if (!perCheck.has(issue.check)) perCheck.set(issue.check, { check: issue.check, failed: 0, titles: [] });
      const bucket = perCheck.get(issue.check);
      bucket.failed += 1;
      if (bucket.titles.length < 25) bucket.titles.push(`${record.type}:${record.id} ${record.title ?? ''}`);
      failing.push({ ...record, check: issue.check, detail: issue.detail });
    }
  }

  // --- duplicate titles across the whole provider catalogue --------------
  for (const record of rows) {
    if (record.unavailable || !record.title) continue;
    const yearKey = `${normalizeText(record.title)}|${record.year}`;
    const titleKey = normalizeText(record.title);
    if (!seenTitleYear.has(yearKey)) seenTitleYear.set(yearKey, []);
    seenTitleYear.get(yearKey).push(record);
    if (!seenTitle.has(titleKey)) seenTitle.set(titleKey, []);
    seenTitle.get(titleKey).push(record);
  }

  const duplicateYearGroups = [...seenTitleYear.values()].filter((group) => group.length > 1);
  const duplicateTitleGroups = [...seenTitle.values()].filter((group) => group.length > 1);

  for (const group of duplicateYearGroups) {
    const keys = group.map((r) => `${r.type}:${r.id}`);
    for (const record of group) {
      const others = keys.filter((k) => k !== `${record.type}:${record.id}`);
      if (!perCheck.has('duplicate_title_year')) {
        perCheck.set('duplicate_title_year', { check: 'duplicate_title_year', failed: 0, titles: [] });
      }
      const bucket = perCheck.get('duplicate_title_year');
      bucket.failed += 1;
      if (bucket.titles.length < 25) bucket.titles.push(`${record.type}:${record.id} ${record.title}`);
      failing.push({
        ...record,
        check: 'duplicate_title_year',
        detail: `title/year is also stored as ${others.join(', ')}`,
      });
    }
  }

  const checks = [...perCheck.values()]
    .map((bucket) => ({
      check: bucket.check,
      failed: bucket.failed,
      passRate: Number((((rows.length - bucket.failed) / rows.length) * 100).toFixed(2)),
      failRate: Number(((bucket.failed / rows.length) * 100).toFixed(2)),
      titles: bucket.titles,
    }))
    .sort((a, b) => b.failed - a.failed || a.check.localeCompare(b.check));

  const report = {
    generatedAt: new Date().toISOString(),
    scope: 'provider index (src/data/provider-index)',
    totalTitles: rows.length,
    resolvedTitles: rows.filter((r) => !r.unavailable).length,
    unavailableTitles: rows.filter((r) => r.unavailable).length,
    cleanTitles: rows.length - failedTitles.size,
    passRate: Number((((rows.length - failedTitles.size) / rows.length) * 100).toFixed(2)),
    duplicateTitleGroups: duplicateTitleGroups.length,
    checks,
  };

  const csvCell = (value) => {
    const text = String(value ?? '');
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };

  const header = ['type', 'id', 'key', 'title', 'year', 'rating', 'check', 'detail'];
  const csv = [
    header.join(','),
    ...failing.map((row) =>
      [row.type, row.id, `${row.type}:${row.id}`, row.title ?? '', row.year ?? '', row.rating ?? '', row.check, row.detail]
        .map(csvCell)
        .join(',')
    ),
  ].join('\n') + '\n';

  const summary = [
    'MovieDekho bulk provider-catalogue validation',
    `Generated: ${report.generatedAt}`,
    `Scope:      ${report.scope}`,
    '',
    `Titles in index:    ${report.totalTitles}`,
    `Resolved:           ${report.resolvedTitles}`,
    `Unavailable:        ${report.unavailableTitles}`,
    `Clean:              ${report.cleanTitles} (${report.passRate}%)`,
    `Failing:            ${failedTitles.size}`,
    `Duplicate title groups (any year): ${report.duplicateTitleGroups}`,
    '',
    'Per-check results (failed / total, fail rate)',
    ...checks.map((c) => `  ${c.check.padEnd(28)} ${String(c.failed).padStart(7)} / ${rows.length}  ${c.failRate.toFixed(2)}%`),
    '',
  ].join('\n');

  await writeFile(path.join(OUT_DIR, 'metadata-validation-bulk-failures.csv'), csv, 'utf8');
  await writeFile(path.join(OUT_DIR, 'metadata-validation-bulk-report.json'), JSON.stringify(report, null, 2), 'utf8');
  await writeFile(path.join(OUT_DIR, 'metadata-validation-bulk-summary.txt'), summary, 'utf8');

  process.stdout.write(summary);
  process.stdout.write(`\nReports written to ${OUT_DIR}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
