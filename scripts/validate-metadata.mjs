#!/usr/bin/env node
// Server-side metadata validation for the FlickAdda catalogue.
//
// Reads the catalogue data layer directly (no live scraping) and reports every
// title that fails one or more metadata checks, split by curated vs catalogue tier.
//
// Read-only: it imports the catalogue modules and never writes to src/.
// Reports are written to reports/metadata-validation/.
//
// Usage:
//   node --experimental-strip-types --experimental-loader ./scripts/ts-resolve-loader.mjs \
//     scripts/validate-metadata.mjs [--json] [--out <dir>]

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { ALL_MEDIA_ITEMS, BASE_CATALOG, getTitleDetail } from '../src/data/catalog.ts';
import { EXTRA_CATALOG } from '../src/data/catalogExtra.generated.ts';
import { ENRICHMENT_BY_KEY } from '../src/data/catalogEnrichment.generated.ts';
import {
  CAST_BY_TITLE_KEY,
  DIRECTORS_BY_TITLE_KEY,
  CREATORS_BY_TITLE_KEY,
  EPISODE_RUNTIME_SOURCE_BY_KEY,
} from '../src/data/catalogDetails.ts';
import { isUpcomingItem } from '../src/lib/titleAvailability.ts';
import {
  checkTitle,
  CHECK_LABELS,
  CHECK_SEVERITY,
  CURATED_TIER,
  CATALOGUE_TIER,
  classifySeedPoster,
} from './lib/metadata-checks.mjs';

const args = process.argv.slice(2);
const outIndex = args.indexOf('--out');
const targetDir =
  outIndex >= 0 && args[outIndex + 1]
    ? path.resolve(process.cwd(), args[outIndex + 1])
    : path.resolve(process.cwd(), 'reports/metadata-validation');
const wantJson = args.includes('--json');

const key = (item) => `${item.type}:${item.id}`;
const normalize = (value) =>
  String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const CURRENT_YEAR = new Date().getUTCFullYear();
const MAX_YEAR = CURRENT_YEAR + 2;

// Tier split: the curated tier is the hand-maintained catalogue, the catalogue
// tier is the generated bulk catalogue produced by scripts/ingest-catalog.mjs.
const curatedKeys = new Set(BASE_CATALOG.map(key));
const tierOf = (item) => (curatedKeys.has(key(item)) ? CURATED_TIER : CATALOGUE_TIER);

// Provider ids used more than once across the two seed files.
const providerIdCounts = new Map();
for (const item of [...BASE_CATALOG, ...EXTRA_CATALOG]) {
  const k = key(item);
  providerIdCounts.set(k, (providerIdCounts.get(k) ?? 0) + 1);
}

// Same title + year stored more than once.
const titleYearGroups = new Map();
for (const item of [...BASE_CATALOG, ...EXTRA_CATALOG]) {
  const groupKey = `${normalize(item.title)}|${item.year}`;
  if (!titleYearGroups.has(groupKey)) titleYearGroups.set(groupKey, []);
  titleYearGroups.get(groupKey).push(key(item));
}

// Franchise sequels filed under the original's year ("Criminal Minds:
// Evolution" stored as the 2005 original).
const franchiseMembers = new Map();
for (const item of ALL_MEDIA_ITEMS) {
  const title = item.title ?? '';
  if (!title.includes(':')) continue;
  const base = normalize(title.split(':')[0]);
  if (!base) continue;
  if (!franchiseMembers.has(base)) franchiseMembers.set(base, []);
  franchiseMembers.get(base).push(item);
}

// Poster assets shared by many titles indicate placeholder artwork.
const posterUsage = new Map();
for (const item of ALL_MEDIA_ITEMS) {
  if (!item.posterPath) continue;
  const asset = item.posterPath.split('/').pop();
  if (!asset) continue;
  posterUsage.set(asset, (posterUsage.get(asset) ?? 0) + 1);
}

function buildRecords() {
  const records = [];
  for (const item of ALL_MEDIA_ITEMS) {
    const k = key(item);
    const tier = tierOf(item);
    const detail = getTitleDetail(item.type, item.id);
    const enriched = ENRICHMENT_BY_KEY[k];
    const seed =
      BASE_CATALOG.find((entry) => key(entry) === k) ??
      EXTRA_CATALOG.find((entry) => key(entry) === k);
    const isUpcoming = isUpcomingItem(item);

    const castCount = Math.max(
      CAST_BY_TITLE_KEY[k]?.length ?? 0,
      enriched?.cast?.length ?? 0
    );
    const directorCount = Math.max(
      DIRECTORS_BY_TITLE_KEY[k]?.length ?? 0,
      enriched?.directors?.length ?? 0
    );
    const creatorCount = CREATORS_BY_TITLE_KEY[k]?.length ?? 0;

    const groupKey = `${normalize(item.title)}|${item.year}`;
    const duplicates = (titleYearGroups.get(groupKey) ?? []).filter((entry) => entry !== k);

    // A sequel whose base title is stored under the same year is misfiled.
    const baseName = normalize((item.title ?? '').split(':')[0]);
    const sequelBase = (item.title ?? '').includes(':')
      ? (franchiseMembers.get(baseName) ?? []).find(
          (candidate) =>
            candidate.id !== item.id &&
            candidate.year === item.year &&
            candidate.type === item.type &&
            normalize(candidate.title) === baseName
        )
      : undefined;

    records.push({
      key: k,
      type: item.type,
      id: item.id,
      title: item.title,
      year: item.year,
      releaseDate: item.releaseDate,
      tier,
      status: item.status,
      isUpcoming,
      rating: item.rating ?? null,
      voteCount: item.voteCount ?? 0,
      certification: item.certification ?? '',
      runtime: item.runtime ?? null,
      genres: item.genres ?? [],
      language: item.originalLanguage ?? '',
      country: item.country ?? '',
      overview: item.overview ?? '',
      posterPath: item.posterPath ?? null,
      seedPoster: seed?.poster ?? null,
      seedPosterKind: classifySeedPoster(seed?.poster),
      posterSharedWith: item.posterPath
        ? (posterUsage.get(item.posterPath.split('/').pop()) ?? 0)
        : 0,
      castCount,
      directorCount,
      creatorCount,
      // Rating views of the same title: the card value stored in the
      // catalogue record, what a card renders, and the provider detail value.
      seedRating: seed?.rating ?? null,
      cardRating: item.rating ?? null,
      detailRating: detail?.rating ?? null,
      providerRating: enriched?.rating ?? null,
      seedStatus: seed?.status ?? '',
      // A show with a verified per-episode runtime source is allowed to
      // carry one runtime across its episodes.
      runtimeVerified: Boolean(EPISODE_RUNTIME_SOURCE_BY_KEY[k]),
      declaredSeasons: item.numberOfSeasons ?? 0,
      declaredEpisodes: item.numberOfEpisodes ?? 0,
      seasons: detail?.seasons ?? [],
      duplicateProviderIds: providerIdCounts.get(k) ?? 0,
      duplicateTitleYears: duplicates,
      sequelMisfiledAs: sequelBase ? sequelBase.year : null,
      sequelBaseTitle: sequelBase ? sequelBase.title : null,
      maxYear: MAX_YEAR,
    });
  }
  return records;
}

function buildReport(records) {
  const perCheck = new Map();
  const failures = [];
  const failedTitles = [];

  for (const record of records) {
    const issues = checkTitle(record);
    if (issues.length === 0) continue;

    failedTitles.push(record);
    for (const issue of issues) {
      if (!perCheck.has(issue.check)) {
        perCheck.set(issue.check, {
          check: issue.check,
          label: CHECK_LABELS[issue.check] ?? issue.check,
          severity: CHECK_SEVERITY[issue.check] ?? 'error',
          failed: 0,
          titles: [],
        });
      }
      const bucket = perCheck.get(issue.check);
      bucket.failed += 1;
      bucket.titles.push(`${record.key} ${record.title}`);
      failures.push({
        ...record,
        check: issue.check,
        checkLabel: bucket.label,
        severity: issue.severity,
        detail: issue.detail,
      });
    }
  }

  const tierTotals = { [CURATED_TIER]: 0, [CATALOGUE_TIER]: 0 };
  for (const record of records) tierTotals[record.tier] += 1;

  const tierFailures = { [CURATED_TIER]: 0, [CATALOGUE_TIER]: 0 };
  const tierErrorTitles = { [CURATED_TIER]: new Set(), [CATALOGUE_TIER]: new Set() };
  const tierCoverageTitles = { [CURATED_TIER]: new Set(), [CATALOGUE_TIER]: new Set() };
  for (const failure of failures) {
    tierFailures[failure.tier] += 1;
    const bucket =
      failure.severity === 'error' ? tierErrorTitles[failure.tier] : tierCoverageTitles[failure.tier];
    bucket.add(failure.key);
  }

  const checks = [...perCheck.values()]
    .map((bucket) => ({
      check: bucket.check,
      label: bucket.label,
      severity: bucket.severity,
      failed: bucket.failed,
      passed: records.length - bucket.failed,
      passRate: records.length
        ? Number((((records.length - bucket.failed) / records.length) * 100).toFixed(2))
        : 100,
      failRate: records.length ? Number(((bucket.failed / records.length) * 100).toFixed(2)) : 0,
      titleCount: bucket.titles.length,
      titles: bucket.titles.slice(0, 25),
    }))
    .sort(
      (a, b) =>
        a.severity === b.severity
          ? b.failed - a.failed || a.check.localeCompare(b.check)
          : a.severity === 'error'
            ? -1
            : 1
    );

  const tierSummary = (tier) => {
    const total = tierTotals[tier];
    const errors = tierErrorTitles[tier].size;
    const coverage = tierCoverageTitles[tier].size;
    return {
      total,
      failing: errors + coverage,
      errorFailing: errors,
      coverageFailing: coverage,
      clean: total - new Set([...tierErrorTitles[tier], ...tierCoverageTitles[tier]]).size,
      passRate: total
        ? Number((((total - new Set([...tierErrorTitles[tier], ...tierCoverageTitles[tier]]).size) / total) * 100).toFixed(2))
        : 100,
    };
  };

  const errorKeys = new Set(failures.filter((f) => f.severity === 'error').map((f) => f.key));
  const coverageKeys = new Set(failures.filter((f) => f.severity === 'coverage').map((f) => f.key));
  const cleanTitles = records.length - new Set([...errorKeys, ...coverageKeys]).size;

  return {
    generatedAt: new Date().toISOString(),
    totalTitles: records.length,
    cleanTitles,
    errorFailingTitles: errorKeys.size,
    coverageFailingTitles: coverageKeys.size,
    passRate: records.length ? Number(((cleanTitles / records.length) * 100).toFixed(2)) : 100,
    tiers: {
      [CURATED_TIER]: tierSummary(CURATED_TIER),
      [CATALOGUE_TIER]: tierSummary(CATALOGUE_TIER),
    },
    checks,
    coverage: buildCoverage(records),
    failures,
  };
}

// Descriptive coverage, reported overall and split by curated vs catalogue tier.
const COVERAGE_FIELDS = [
  ['runtime', 'Runtime', (r) => Boolean(r.runtime && r.runtime > 0)],
  ['genres', 'Genres', (r) => Boolean(r.genres && r.genres.length > 0)],
  ['language', 'Language', (r) => Boolean(r.language)],
  ['country', 'Country', (r) => Boolean(r.country)],
  ['cast', 'Cast', (r) => Boolean(r.castCount)],
  ['director', 'Director / creator', (r) => Boolean(r.directorCount || r.creatorCount)],
  ['poster', 'Poster', (r) => Boolean(r.posterPath)],
  ['rating', 'Rating', (r) => Boolean(r.rating)],
  ['votes', 'Vote count', (r) => Boolean(r.voteCount)],
  ['overview', 'Overview', (r) => Boolean(r.overview)],
  // Episode rows only apply to series, so the denominator is the show count.
  [
    'episodes',
    'Episode rows (shows)',
    (r) => r.type === 'tv' && (r.seasons ?? []).length > 0,
    (r) => r.type === 'tv',
  ],
];

function buildCoverage(records) {
  const tiers = [CURATED_TIER, CATALOGUE_TIER, 'overall'];
  const pools = {
    [CURATED_TIER]: records.filter((r) => r.tier === CURATED_TIER),
    [CATALOGUE_TIER]: records.filter((r) => r.tier === CATALOGUE_TIER),
    overall: records,
  };
  const coverage = {};
  for (const tier of tiers) {
    const pool = pools[tier];
    const fields = {};
    for (const [field, label, present, applies] of COVERAGE_FIELDS) {
      const applicable = applies ? pool.filter(applies) : pool;
      const count = applicable.filter(present).length;
      fields[field] = {
        label,
        present: count,
        total: applicable.length,
        pct: applicable.length ? Number(((count / applicable.length) * 100).toFixed(1)) : 100,
      };
    }
    coverage[tier] = fields;
  }
  return coverage;
}

function csvCell(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** One row per failing title: id, title and the checks it failed. */
function buildFailingTitlesCsv(failures) {
  const byKey = new Map();
  for (const failure of failures) {
    if (!byKey.has(failure.key)) {
      byKey.set(failure.key, {
        key: failure.key,
        type: failure.type,
        id: failure.id,
        title: failure.title,
        year: failure.year,
        tier: failure.tier,
        status: failure.status,
        checks: [],
        errors: [],
      });
    }
    const row = byKey.get(failure.key);
    row.checks.push(failure.check);
    if (failure.severity === 'error') row.errors.push(failure.check);
  }

  const header = [
    'type',
    'id',
    'key',
    'title',
    'year',
    'tier',
    'status',
    'severity',
    'failed_checks',
    'error_checks',
    'failed_check_count',
  ];
  const rows = [...byKey.values()].map((row) =>
    [
      row.type,
      row.id,
      row.key,
      row.title,
      row.year,
      row.tier,
      row.status,
      row.errors.length > 0 ? 'error' : 'coverage',
      row.checks.join(';'),
      row.errors.join(';'),
      row.checks.length,
    ]
      .map(csvCell)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n') + '\n';
}

/** One row per individual failed check, with the detail message. */
function buildFailureDetailCsv(failures) {
  const header = [
    'type',
    'id',
    'key',
    'title',
    'year',
    'tier',
    'status',
    'severity',
    'check',
    'check_label',
    'detail',
  ];
  const rows = failures.map((failure) =>
    [
      failure.type,
      failure.id,
      failure.key,
      failure.title,
      failure.year,
      failure.tier,
      failure.status,
      failure.severity,
      failure.check,
      failure.checkLabel,
      failure.detail,
    ]
      .map(csvCell)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n') + '\n';
}

function buildSummaryText(report) {
  const lines = [];
  lines.push('FlickAdda metadata validation');
  lines.push(`Generated: ${report.generatedAt}`);
  lines.push('');
  lines.push(`Total titles:      ${report.totalTitles}`);
  lines.push(`Fully clean:        ${report.cleanTitles} (${report.passRate}%)`);
  lines.push(`Failing (errors):   ${report.errorFailingTitles}`);
  lines.push(`Failing (coverage): ${report.coverageFailingTitles}`);
  lines.push('');
  lines.push('Tier split');
  for (const tier of [CURATED_TIER, CATALOGUE_TIER]) {
    const t = report.tiers[tier];
    lines.push(
      `  ${tier.padEnd(10)} ${String(t.total).padStart(4)} titles | clean ${String(t.clean).padStart(4)} (${t.passRate}%) | errors ${String(t.errorFailing).padStart(4)} | coverage ${String(t.coverageFailing).padStart(4)}`
    );
  }
  lines.push('');
  lines.push('Coverage % (present / total)');
  lines.push(
    `  ${'field'.padEnd(22)} ${'overall'.padStart(14)} ${'curated'.padStart(14)} ${'catalogue'.padStart(14)}`
  );
  for (const [field, value] of Object.entries(report.coverage.overall)) {
    const curated = report.coverage.curated[field];
    const catalogue = report.coverage.catalogue[field];
    lines.push(
      `  ${value.label.padEnd(22)} ${`${value.pct}% (${value.present}/${value.total})`.padStart(14)} ${`${curated.pct}%`.padStart(14)} ${`${catalogue.pct}%`.padStart(14)}`
    );
  }
  lines.push('');
  lines.push('Per-check results (failed / total, fail rate)');
  lines.push(`  ${'severity'.padEnd(9)} ${'check'.padEnd(36)} ${'failed'.padStart(6)}  fail%`);
  for (const check of report.checks) {
    lines.push(
      `  ${check.severity.padEnd(9)} ${check.check.padEnd(36)} ${String(check.failed).padStart(6)}  ${check.failRate.toFixed(2).padStart(6)}%  ${check.label}`
    );
  }
  return lines.join('\n') + '\n';
}

async function main() {
  // The validator is read-only with respect to the app. Guard the output
  // directory so a mistyped --out can never write into the source tree.
  const sourceDir = path.resolve(process.cwd(), 'src');
  const relative = path.relative(sourceDir, targetDir);
  if (relative && !relative.startsWith('..') && !path.isAbsolute(relative)) {
    throw new Error(`refusing to write reports inside src/: ${targetDir}`);
  }

  const records = buildRecords();
  const report = buildReport(records);

  await mkdir(targetDir, { recursive: true });
  await writeFile(
    path.join(targetDir, 'metadata-validation-failures.csv'),
    buildFailingTitlesCsv(report.failures),
    'utf8'
  );
  await writeFile(
    path.join(targetDir, 'metadata-validation-failure-details.csv'),
    buildFailureDetailCsv(report.failures),
    'utf8'
  );
  await writeFile(path.join(targetDir, 'metadata-validation-report.json'), JSON.stringify(report, null, 2), 'utf8');
  await writeFile(path.join(targetDir, 'metadata-validation-summary.txt'), buildSummaryText(report), 'utf8');

  // Also write daily unenriched titles report under reports/
  const reportsRoot = path.resolve(process.cwd(), 'reports');
  const today = new Date().toISOString().slice(0, 10);
  let heldPending = [];
  try {
    const rawHeld = JSON.parse(await readFile(path.join(reportsRoot, 'unenriched-titles.json'), 'utf8'));
    heldPending = Array.isArray(rawHeld?.items) ? rawHeld.items : [];
  } catch {
    heldPending = [];
  }
  const catalogUnenriched = records
    .map((r) => {
      const missing = [];
      if (!r.posterPath) missing.push('poster');
      if (!r.year || r.year <= 0) missing.push('year');
      if (!r.isUpcoming && (!r.rating || r.rating <= 0)) missing.push('rating');
      if (!r.isUpcoming && (!r.voteCount || r.voteCount <= 0)) missing.push('voteCount');
      if (!r.overview) missing.push('overview');
      if (!r.isUpcoming && (!r.runtime || r.runtime <= 0)) missing.push('runtime');
      if (!r.genres || r.genres.length === 0) missing.push('genres');
      if (!r.castCount) missing.push('cast');
      return missing.length > 0
        ? { key: r.key, type: r.type, id: r.id, title: r.title, year: r.year, tier: r.tier, missing }
        : null;
    })
    .filter(Boolean);

  const dailyReport = {
    date: today,
    generatedAt: report.generatedAt,
    heldOutCount: heldPending.length,
    catalogUnenrichedCount: catalogUnenriched.length,
    heldOut: heldPending,
    catalogUnenriched,
  };
  await mkdir(reportsRoot, { recursive: true });
  await writeFile(path.join(reportsRoot, 'unenriched-daily.json'), JSON.stringify(dailyReport, null, 2), 'utf8');
  await writeFile(path.join(reportsRoot, `unenriched-daily-${today}.json`), JSON.stringify(dailyReport, null, 2), 'utf8');
  const mdLines = [
    `# Daily Unenriched Titles Report (${today})`,
    '',
    `- Generated: ${report.generatedAt}`,
    `- Held out by ingestion gate: ${heldPending.length}`,
    `- Published catalog titles with metadata gaps: ${catalogUnenriched.length}`,
    '',
    '## Held-Out Pending Titles',
    ...(heldPending.length === 0
      ? ['_None_']
      : heldPending.slice(0, 100).map((item) => `- \`${item.key}\` **${item.title}** (${item.year || 'TBA'}): ${(item.reasons ?? []).join(', ')}`)),
    '',
    '## Catalog Titles with Remaining Metadata Gaps',
    ...(catalogUnenriched.length === 0
      ? ['_None_']
      : catalogUnenriched.slice(0, 100).map((item) => `- \`${item.key}\` **${item.title}** (${item.year || 'TBA'}, ${item.tier}): missing ${item.missing.join(', ')}`)),
    '',
  ];
  await writeFile(path.join(reportsRoot, 'unenriched-daily.md'), mdLines.join('\n'), 'utf8');

  process.stdout.write(buildSummaryText(report));
  if (wantJson) {
    // The per-failure rows are large, so the console dump carries the summary only.
    const summary = { ...report };
    delete summary.failures;
    process.stdout.write('\n' + JSON.stringify(summary, null, 2) + '\n');
  }
  process.stdout.write(`\nReports written to ${targetDir}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
