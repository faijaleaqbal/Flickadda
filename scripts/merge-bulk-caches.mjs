#!/usr/bin/env node
// Merge the per-type bulk caches into one catalogue-wide report.
//
// Usage:
//   node scripts/merge-bulk-caches.mjs --cache temp/bulk-movies-cache.jsonl,temp/bulk-tv-cache.jsonl \
//     --out reports/metadata-validation

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { checkBulkRecord, normalizeText } from './lib/bulk-checks.mjs';

const args = process.argv.slice(2);
const argValue = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};

const CACHES = argValue('--cache', 'temp/bulk-movies-cache.jsonl,temp/bulk-tv-cache.jsonl')
  .split(',')
  .map((p) => path.resolve(process.cwd(), p.trim()))
  .filter(Boolean);
const OUT_DIR = path.resolve(process.cwd(), argValue('--out', 'reports/metadata-validation'));

const rows = new Map();
for (const cachePath of CACHES) {
  let body;
  try {
    body = await readFile(cachePath, 'utf8');
  } catch {
    console.log(`skipping missing cache ${cachePath}`);
    continue;
  }
  let added = 0;
  for (const line of body.split('\n')) {
    if (!line.trim()) continue;
    try {
      const row = JSON.parse(line);
      const key = `${row.type}:${row.id}`;
      if (!rows.has(key)) { rows.set(key, row); added += 1; }
    } catch {
      // A truncated final line from an interrupted run is skipped.
    }
  }
  console.log(`${cachePath}: ${added} new records`);
}

const all = [...rows.values()];
console.log(`Merged catalogue: ${all.length} unique titles`);

const perCheck = new Map();
const failing = [];
const failedTitles = new Map();
const seenTitleYear = new Map();
const seenTitle = new Map();

for (const record of all) {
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

for (const record of all) {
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
    passRate: Number((((all.length - bucket.failed) / all.length) * 100).toFixed(2)),
    failRate: Number(((bucket.failed / all.length) * 100).toFixed(2)),
    titles: bucket.titles,
  }))
  .sort((a, b) => b.failed - a.failed || a.check.localeCompare(b.check));

const report = {
  generatedAt: new Date().toISOString(),
  scope: 'provider index (src/data/provider-index)',
  totalTitles: all.length,
  movies: all.filter((r) => r.type === 'movie').length,
  shows: all.filter((r) => r.type === 'tv').length,
  resolvedTitles: all.filter((r) => !r.unavailable).length,
  unavailableTitles: all.filter((r) => r.unavailable).length,
  cleanTitles: all.length - failedTitles.size,
  passRate: Number((((all.length - failedTitles.size) / all.length) * 100).toFixed(2)),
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
  `Titles in index:    ${report.totalTitles} (movies ${report.movies}, shows ${report.shows})`,
  `Resolved:           ${report.resolvedTitles}`,
  `Unavailable:        ${report.unavailableTitles}`,
  `Clean:              ${report.cleanTitles} (${report.passRate}%)`,
  `Failing:            ${failedTitles.size}`,
  `Duplicate title groups (any year): ${report.duplicateTitleGroups}`,
  '',
  'Per-check results (failed / total, fail rate)',
  ...checks.map((c) => `  ${c.check.padEnd(28)} ${String(c.failed).padStart(7)} / ${all.length}  ${c.failRate.toFixed(2)}%`),
  '',
].join('\n');

await mkdir(OUT_DIR, { recursive: true });
await writeFile(path.join(OUT_DIR, 'metadata-validation-bulk-failures.csv'), csv, 'utf8');
await writeFile(path.join(OUT_DIR, 'metadata-validation-bulk-report.json'), JSON.stringify(report, null, 2), 'utf8');
await writeFile(path.join(OUT_DIR, 'metadata-validation-bulk-summary.txt'), summary, 'utf8');

process.stdout.write(summary);
process.stdout.write(`\nReports written to ${OUT_DIR}\n`);
