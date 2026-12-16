import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { chromium } from 'playwright';

const MOVIE_SHELF_IDS = new Set([
  'trending-movies',
  'in-cinemas-now',
  'popular-movies',
  'top-10',
]);
const TV_SHELF_IDS = new Set([
  'trending-shows',
  'popular-shows',
  'top-rated-shows',
  'on-the-air',
]);

async function launchBrowser() {
  const explicit = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?.trim();
  if (explicit) {
    return chromium.launch({ executablePath: explicit });
  }
  try {
    return await chromium.launch();
  } catch {
    const cacheDir = join(homedir(), '.cache', 'ms-playwright');
    if (existsSync(cacheDir)) {
      const entries = (await readdir(cacheDir)).sort().reverse();
      for (const entry of entries) {
        for (const rel of [
          join(entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
          join(entry, 'chrome-linux64', 'chrome'),
        ]) {
          const candidate = join(cacheDir, rel);
          if (existsSync(candidate)) {
            return chromium.launch({ executablePath: candidate });
          }
        }
      }
    }
    throw new Error('No Playwright Chromium executable found');
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

async function waitForServer(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { redirect: 'manual' });
      if (res.status >= 200 && res.status < 500) return;
    } catch {
      // Server not listening yet.
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Timed out waiting for server at ${url}`);
}

function assertSsrHtmlPurity(html, label) {
  const shelfPattern =
    /<section class="watch-shelf[^"]*" aria-labelledby="shelf-([^"]+)"[\s\S]*?<\/section>/g;
  const shelves = [...html.matchAll(shelfPattern)];
  assert.ok(shelves.length >= 6, `${label}: expected at least 6 home shelves, got ${shelves.length}`);

  const seenShelfIds = new Set();
  for (const match of shelves) {
    const shelfId = match[1];
    const sectionHtml = match[0];
    seenShelfIds.add(shelfId);

    const expectedType = MOVIE_SHELF_IDS.has(shelfId)
      ? 'movie'
      : TV_SHELF_IDS.has(shelfId)
        ? 'tv'
        : null;
    assert.ok(expectedType, `${label}: unexpected shelf id "${shelfId}"`);

    const hrefs = [...sectionHtml.matchAll(/class="watch-poster"[^>]*href="(\/(movie|tv)\/[^"]+)"/g)];
    assert.ok(hrefs.length > 0, `${label}: shelf ${shelfId} must render cards`);
    for (const [, href, linkType] of hrefs) {
      assert.equal(
        linkType,
        expectedType,
        `${label}: shelf ${shelfId} leaked ${linkType} link (${href})`
      );
    }

    const metas = [...sectionHtml.matchAll(/<p class="watch-meta">([^<]+)<\/p>/g)];
    assert.equal(metas.length, hrefs.length, `${label}: shelf ${shelfId} meta count matches cards`);
    for (const [, metaText] of metas) {
      if (expectedType === 'movie') {
        assert.ok(
          metaText.startsWith('Movie'),
          `${label}: movie shelf ${shelfId} rendered non-movie meta "${metaText}"`
        );
      } else {
        assert.ok(
          metaText.startsWith('TV Show') || metaText.startsWith('Live Action'),
          `${label}: TV shelf ${shelfId} rendered non-TV meta "${metaText}"`
        );
      }
    }
  }

  assert.ok(seenShelfIds.has('trending-movies'), `${label}: trending-movies rail missing`);
  assert.ok(seenShelfIds.has('trending-shows'), `${label}: trending-shows rail missing`);

  const latestMatch = html.match(
    /<section class="home-latest" aria-labelledby="home-latest-title">[\s\S]*?<\/section>/
  );
  if (latestMatch) {
    const latestLinks = [...latestMatch[0].matchAll(/class="poster"[^>]*href="(\/(movie|tv)\/[^"]+)"/g)];
    assert.ok(latestLinks.length > 0, `${label}: latest additions must have movie cards`);
    for (const [, href, linkType] of latestLinks) {
      assert.equal(linkType, 'movie', `${label}: latest additions leaked ${linkType} (${href})`);
    }
  }
}

async function assertHydratedDomPurity(page, label) {
  const report = await page.evaluate(() => {
    const shelves = [...document.querySelectorAll('section.watch-shelf[aria-labelledby^="shelf-"]')].map(
      (section) => {
        const labelledBy = section.getAttribute('aria-labelledby') ?? '';
        const shelfId = labelledBy.replace(/^shelf-/, '');
        const title = section.querySelector(`#${CSS.escape(labelledBy)}`)?.textContent?.trim() ?? '';
        const cards = [...section.querySelectorAll('.watch-rail .watch-card')].map((card) => ({
          href: card.querySelector('a.watch-poster')?.getAttribute('href') ?? '',
          title: card.querySelector('.watch-name-link')?.textContent?.trim() ?? '',
          meta: card.querySelector('.watch-meta')?.textContent?.trim() ?? '',
        }));
        return { shelfId, title, cards };
      }
    );
    const latest = [...document.querySelectorAll('.home-latest .grid a.poster')].map((card) => ({
      href: card.getAttribute('href') ?? '',
      badge: card.querySelector('.poster-badge')?.textContent?.trim() ?? '',
      title: card.querySelector('.poster-title')?.textContent?.trim() ?? '',
    }));
    return { shelves, latest };
  });

  assert.ok(report.shelves.length >= 6, `${label}: expected >= 6 hydrated shelves`);
  for (const shelf of report.shelves) {
    const expectedType = MOVIE_SHELF_IDS.has(shelf.shelfId)
      ? 'movie'
      : TV_SHELF_IDS.has(shelf.shelfId)
        ? 'tv'
        : null;
    assert.ok(expectedType, `${label}: unexpected hydrated shelf ${shelf.shelfId}`);
    assert.ok(shelf.cards.length > 0, `${label}: hydrated shelf ${shelf.shelfId} is empty`);

    for (const card of shelf.cards) {
      assert.ok(
        card.href.startsWith(`/${expectedType}/`),
        `${label}: hydrated ${shelf.shelfId} (${shelf.title}) leaked wrong href ${card.href} for "${card.title}"`
      );
      if (expectedType === 'movie') {
        assert.ok(
          card.meta.startsWith('Movie'),
          `${label}: hydrated ${shelf.shelfId} leaked non-movie meta "${card.meta}" for "${card.title}"`
        );
      } else {
        assert.ok(
          card.meta.startsWith('TV Show') || card.meta.startsWith('Live Action'),
          `${label}: hydrated ${shelf.shelfId} leaked non-TV meta "${card.meta}" for "${card.title}"`
        );
      }
    }
  }

  for (const card of report.latest) {
    assert.ok(
      card.href.startsWith('/movie/'),
      `${label}: hydrated latest additions leaked non-movie href ${card.href}`
    );
    assert.equal(card.badge, 'FILM', `${label}: hydrated latest card badge mismatch for ${card.title}`);
  }
}

test('homeRails enforces strict per-rail movie/tv type purity and ignores cross-type bleed', async () => {
  const {
    dedupeHomeShelves,
    enforceRailTypePurity,
    expectedShelfMediaType,
  } = await import('../src/lib/homeRails.ts');
  const { ALL_MEDIA_ITEMS, getMediaItem } = await import('../src/data/catalog.ts');

  for (const id of MOVIE_SHELF_IDS) assert.equal(expectedShelfMediaType(id), 'movie');
  for (const id of TV_SHELF_IDS) assert.equal(expectedShelfMediaType(id), 'tv');

  const sampleMovie = getMediaItem('movie', 278);
  const sampleTv = getMediaItem('tv', 1396);
  assert.ok(sampleMovie && sampleTv);

  const contaminated = [
    {
      id: 'trending-movies',
      title: 'Trending movies',
      moreLabel: 'View all',
      moreHref: '/movies?sort=trending',
      items: [sampleTv, sampleMovie],
    },
    {
      id: 'trending-shows',
      title: 'Trending shows',
      moreLabel: 'View all',
      moreHref: '/shows?sort=trending',
      items: [sampleMovie, sampleTv],
    },
  ];

  const purified = enforceRailTypePurity(contaminated);
  assert.deepEqual(
    purified.find((s) => s.id === 'trending-movies')?.items.map((i) => `${i.type}:${i.id}`),
    [`movie:${sampleMovie.id}`]
  );
  assert.deepEqual(
    purified.find((s) => s.id === 'trending-shows')?.items.map((i) => `${i.type}:${i.id}`),
    [`tv:${sampleTv.id}`]
  );

  // Also ensure dedupeHomeShelves strips injected wrong-type items and only backfills matching type.
  const deduped = dedupeHomeShelves(contaminated, ALL_MEDIA_ITEMS);
  for (const section of deduped) {
    const expectedType = expectedShelfMediaType(section.id);
    assert.ok(
      section.items.every((item) => item.type === expectedType),
      `dedupeHomeShelves leaked wrong type into ${section.id}`
    );
  }
});

test('ranked index loader and homeRankedRails reject cross-type cards on cold and warm loads', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'moviedekho-rail-purity-'));
  const previousDir = process.env.RANKED_INDEX_DIR;
  process.env.RANKED_INDEX_DIR = dir;
  t.after(async () => {
    if (previousDir === undefined) delete process.env.RANKED_INDEX_DIR;
    else process.env.RANKED_INDEX_DIR = previousDir;
    await rm(dir, { recursive: true, force: true });
  });

  const srcDir = join(process.cwd(), 'src', 'data', 'ranked');
  for (const name of await readdir(srcDir)) {
    if (!name.endsWith('.json')) continue;
    await writeFile(join(dir, name), await readFile(join(srcDir, name), 'utf8'));
  }

  // Inject TV cards at the front of trending-movie.json and movie cards at the front of trending-tv.json.
  const trendingMoviePath = join(dir, 'trending-movie.json');
  const trendingTvPath = join(dir, 'trending-tv.json');
  const trendingMovie = JSON.parse(await readFile(trendingMoviePath, 'utf8'));
  const trendingTv = JSON.parse(await readFile(trendingTvPath, 'utf8'));
  const leakedTvCards = trendingTv.items.slice(0, 5);
  const leakedMovieCards = trendingMovie.items.slice(0, 5);

  trendingMovie.items = [...leakedTvCards, ...trendingMovie.items];
  trendingMovie.total = trendingMovie.items.length;
  trendingTv.items = [...leakedMovieCards, ...trendingTv.items];
  trendingTv.total = trendingTv.items.length;

  await writeFile(trendingMoviePath, JSON.stringify(trendingMovie));
  await writeFile(trendingTvPath, JSON.stringify(trendingTv));

  // Also test a type-mismatched file that is later repaired (must not poison cache with null).
  const popularMoviePath = join(dir, 'popular-movie.json');
  const validPopularMovieRaw = await readFile(popularMoviePath, 'utf8');
  const corruptedPopularMovie = JSON.parse(validPopularMovieRaw);
  corruptedPopularMovie.type = 'tv';
  await writeFile(popularMoviePath, JSON.stringify(corruptedPopularMovie));

  const { loadRankedIndex } = await import(`../src/lib/rankedIndexes.server.ts?v=${Date.now()}`);
  const { buildRankedHomeRails } = await import(`../src/lib/homeRankedRails.server.ts?v=${Date.now()}`);

  assert.equal(
    await loadRankedIndex('movie', 'popular'),
    null,
    'mismatched index.type must be rejected'
  );

  // Repair popular-movie.json with a newer mtime and verify the rejected first load wasn't cached as null.
  await new Promise((r) => setTimeout(r, 20));
  await writeFile(popularMoviePath, validPopularMovieRaw);
  const repairedPopular = await loadRankedIndex('movie', 'popular');
  assert.ok(repairedPopular && repairedPopular.type === 'movie' && repairedPopular.items.length > 0);

  // Cold first load + subsequent cached load of contaminated trending indexes.
  for (const phase of ['cold-first-load', 'warm-subsequent-load']) {
    const movieIndex = await loadRankedIndex('movie', 'trending');
    assert.ok(movieIndex, `${phase}: movie trending index loaded`);
    assert.ok(
      movieIndex.items.every((card) => card.type === 'movie'),
      `${phase}: trending-movie index must contain only movie cards`
    );

    const tvIndex = await loadRankedIndex('tv', 'trending');
    assert.ok(tvIndex, `${phase}: tv trending index loaded`);
    assert.ok(
      tvIndex.items.every((card) => card.type === 'tv'),
      `${phase}: trending-tv index must contain only tv cards`
    );

    const { shelves } = await buildRankedHomeRails();
    const movieRail = shelves.find((s) => s.id === 'trending-movies');
    const tvRail = shelves.find((s) => s.id === 'trending-shows');
    assert.ok(movieRail && movieRail.items.length === 20, `${phase}: trending-movies has 20 items`);
    assert.ok(tvRail && tvRail.items.length === 20, `${phase}: trending-shows has 20 items`);
    assert.ok(
      movieRail.items.every((item) => item.type === 'movie'),
      `${phase}: trending-movies rail must contain only movie items`
    );
    assert.ok(
      tvRail.items.every((item) => item.type === 'tv'),
      `${phase}: trending-shows rail must contain only tv items`
    );
  }
});

test('SSR HTML and hydrated client state maintain rail type purity on cold first load and reload', async (t) => {
  const externalOrigin = process.env.RAIL_PURITY_BASE_URL?.trim();
  const hasBuild = existsSync(join(process.cwd(), '.next', 'BUILD_ID'));
  if (!externalOrigin && !hasBuild) {
    if (process.env.REQUIRE_SERVER_PURITY === '1') {
      assert.fail('Next.js production build (.next/BUILD_ID) is required when REQUIRE_SERVER_PURITY=1');
    }
    t.skip('Skipping live Next.js server check because .next/BUILD_ID does not exist yet');
    return;
  }

  let baseUrl = externalOrigin;
  let serverProc = null;
  if (!baseUrl) {
    const port = await freePort();
    baseUrl = `http://127.0.0.1:${port}`;
    const nextBin = join(process.cwd(), 'node_modules', '.bin', 'next');
    serverProc = spawn(nextBin, ['start', '-H', '127.0.0.1', '-p', String(port)], {
      cwd: process.cwd(),
      stdio: 'ignore',
    });
    t.after(() => {
      if (serverProc && !serverProc.killed) serverProc.kill('SIGTERM');
    });
    await waitForServer(baseUrl);
  }

  // 1. Cold first HTTP SSR fetch + subsequent HTTP SSR fetch.
  const firstRes = await fetch(baseUrl + '/', { headers: { 'Cache-Control': 'no-cache' } });
  assert.equal(firstRes.status, 200);
  assertSsrHtmlPurity(await firstRes.text(), 'SSR cold first load');

  const secondRes = await fetch(baseUrl + '/', { headers: { 'Cache-Control': 'no-cache' } });
  assert.equal(secondRes.status, 200);
  assertSsrHtmlPurity(await secondRes.text(), 'SSR subsequent load');

  // 2. Playwright cold first browser load + hydrated reload.
  const browser = await launchBrowser();
  t.after(() => browser.close());
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const runtimeErrors = [];
  page.on('pageerror', (err) => runtimeErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') runtimeErrors.push(msg.text());
  });

  await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded' });
  await page.locator('section.watch-shelf').first().waitFor();
  await assertHydratedDomPurity(page, 'Hydrated cold first load');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('section.watch-shelf').first().waitFor();
  await assertHydratedDomPurity(page, 'Hydrated subsequent reload');

  assert.deepEqual(
    runtimeErrors.filter((msg) => /hydrat|mismatch|typeerror|referenceerror/i.test(msg)),
    [],
    'No hydration or runtime errors on home load'
  );
});
