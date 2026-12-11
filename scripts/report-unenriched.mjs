#!/usr/bin/env node
// Generates the daily unenriched titles report (offline catalog + optional live Latest p.1 check).
// Usage:
//   node --experimental-strip-types --experimental-loader ./scripts/ts-resolve-loader.mjs scripts/report-unenriched.mjs [--live]

import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { ALL_MEDIA_ITEMS } from '../src/data/catalog.ts';
import { reviewLatestPage } from '../src/lib/movieCatalogue.server.ts';
import { isUpcomingItem } from '../src/lib/titleAvailability.ts';
import { getIngestionGateFailures } from './enrich-catalog.mjs';

const wantLive = process.argv.includes('--live');
const reportsDir = path.resolve(process.cwd(), 'reports');
const today = new Date().toISOString().slice(0, 10);

async function main() {
  let heldPending = [];
  try {
    const rawHeld = JSON.parse(await readFile(path.join(reportsDir, 'unenriched-titles.json'), 'utf8'));
    heldPending = Array.isArray(rawHeld?.items) ? rawHeld.items : [];
  } catch {
    heldPending = [];
  }

  const catalogGaps = [];
  for (const item of ALL_MEDIA_ITEMS) {
    const gateFailures = getIngestionGateFailures(
      { ...item, poster: item.posterPath },
      today
    );
    const missing = [...gateFailures];
    if (!item.overview) missing.push('overview');
    if (!isUpcomingItem(item, today) && (!item.voteCount || item.voteCount <= 0)) {
      missing.push('voteCount');
    }
    if (!isUpcomingItem(item, today) && (!item.runtime || item.runtime <= 0)) {
      missing.push('runtime');
    }
    if (!item.genres || item.genres.length === 0) missing.push('genres');
    if (missing.length > 0) {
      catalogGaps.push({
        key: `${item.type}:${item.id}`,
        title: item.title,
        year: item.year,
        missing,
      });
    }
  }

  let liveLatest = null;
  if (wantLive) {
    const [moviesP1, showsP1] = await Promise.all([
      reviewLatestPage(1, 'movie').catch(() => null),
      reviewLatestPage(1, 'tv').catch(() => null),
    ]);
    liveLatest = {
      moviesPage1: moviesP1
        ? {
            publishedCount: moviesP1.page.items.length,
            heldCount: moviesP1.held.length,
            held: moviesP1.held,
          }
        : null,
      showsPage1: showsP1
        ? {
            publishedCount: showsP1.page.items.length,
            heldCount: showsP1.held.length,
            held: showsP1.held,
          }
        : null,
    };
  }

  const report = {
    date: today,
    generatedAt: new Date().toISOString(),
    heldPendingCount: heldPending.length,
    catalogGapsCount: catalogGaps.length,
    heldPending,
    catalogGaps,
    ...(liveLatest ? { liveLatest } : {}),
  };

  await mkdir(reportsDir, { recursive: true });
  const outJson = path.join(reportsDir, `unenriched-daily-${today}.json`);
  const latestJson = path.join(reportsDir, 'unenriched-daily.json');
  await writeFile(outJson, JSON.stringify(report, null, 2), 'utf8');
  await writeFile(latestJson, JSON.stringify(report, null, 2), 'utf8');
  console.log(
    `Daily unenriched report (${today}): ${heldPending.length} held out, ${catalogGaps.length} catalog gaps` +
      (liveLatest ? `, live Movies p.1 held=${liveLatest.moviesPage1?.heldCount ?? 'n/a'}` : '')
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
