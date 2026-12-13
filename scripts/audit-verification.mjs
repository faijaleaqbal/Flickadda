import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const BASE = (process.env.FLICKADDA_URL || 'http://127.0.0.1:3100').replace(/\/$/, '');
const OUT = path.join(process.cwd(), '.verify');
fs.mkdirSync(OUT, { recursive: true });

async function loadPlaywright() {
  if (process.env.PLAYWRIGHT_MODULE) return import(process.env.PLAYWRIGHT_MODULE);
  try {
    return await import('playwright');
  } catch {
    const npxCache = path.join(process.env.LOCALAPPDATA || '', 'npm-cache', '_npx');
    if (fs.existsSync(npxCache)) {
      for (const entry of fs.readdirSync(npxCache)) {
        const candidate = path.join(npxCache, entry, 'node_modules', 'playwright', 'index.mjs');
        if (fs.existsSync(candidate)) return import(pathToFileURL(candidate).href);
      }
    }
  }
  throw new Error('Playwright not found. Set PLAYWRIGHT_MODULE or install playwright.');
}

function chromeExecutable() {
  return [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/google-chrome',
  ].filter(Boolean).find((candidate) => fs.existsSync(candidate));
}

const { chromium } = await loadPlaywright();
let browser;
try {
  browser = await chromium.launch({ headless: true });
} catch {
  const executablePath = chromeExecutable();
  if (!executablePath) throw new Error('No Chromium/Chrome/Edge executable found');
  browser = await chromium.launch({ executablePath, headless: true });
}

const report = { baseUrl: BASE, checks: [], viewports: [], screenshots: [] };
const passed = (name, details) => {
  report.checks.push({ name, status: 'passed', ...(details ? { details } : {}) });
  console.log(`PASS ${name}${details ? ` — ${JSON.stringify(details)}` : ''}`);
};

async function newPage(viewport) {
  const context = await browser.newContext({
    viewport,
    reducedMotion: 'reduce',
    isMobile: viewport.width === 360,
    hasTouch: viewport.width === 360,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20_000);
  return { context, page };
}

async function goto(page, route) {
  const response = await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 30_000 });
  assert.ok(response, `No response for ${route}`);
  assert.equal(response.status(), 200, `${route} returned ${response.status()}`);
  await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {});
}

async function checkViewport(page, viewport, route, screenshotName) {
  await goto(page, route);
  await page.waitForTimeout(350);
  const metrics = await page.evaluate(() => ({
    width: window.innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
    h1: [...document.querySelectorAll('h1')].map((node) => node.textContent?.trim() ?? '').filter(Boolean),
    brokenImages: [...document.querySelectorAll('main img')]
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.currentSrc || img.src),
    bottomNavDisplay: document.querySelector('.bottom-nav')
      ? getComputedStyle(document.querySelector('.bottom-nav')).display
      : 'missing',
    bottomNavLinks: [...document.querySelectorAll('.bottom-nav a')].map((a) => a.getAttribute('href')),
  }));
  assert.ok(metrics.scrollWidth <= viewport.width + 1, `${route} overflows at ${viewport.width}px: ${metrics.scrollWidth}`);
  assert.ok(metrics.h1.length > 0 && metrics.h1.some(Boolean), `${route} has no text H1`);
  assert.deepEqual(metrics.brokenImages, [], `${route} has broken poster/backdrop images`);
  if (viewport.width === 360) {
    assert.equal(metrics.bottomNavDisplay, 'grid');
    assert.ok(metrics.bottomNavLinks.includes('/my-list'));
  }
  report.viewports.push({ route, ...metrics });
  if (screenshotName) {
    const target = path.join(OUT, screenshotName);
    await page.screenshot({ path: target, fullPage: false });
    report.screenshots.push(target);
  }
}

try {
  const { context, page } = await newPage({ width: 1280, height: 800 });

  for (const route of ['/', '/movies', '/shows', '/search?q=Inception&type=movie', '/movie/27205-inception', '/tv/1396-breaking-bad']) {
    await goto(page, route);
    assert.equal(await page.getByText("Who's watching?", { exact: true }).count(), 0, `${route} forced the profile gate`);
  }
  passed('Public routes and detail deep links open without a profile gate');

  await goto(page, '/');
  const homeH1 = await page.locator('h1').first().innerText();
  assert.ok(homeH1.trim().length > 0);
  const occurrences = await page.evaluate(() => {
    const selectors = ['.home-hero .home-hero-poster', '.home-latest a.poster', '.watch-shelf a.watch-poster'];
    return selectors.flatMap((selector) => [...document.querySelectorAll(selector)].map((node) => node.getAttribute('href') || ''))
      .map((href) => /^\/(movie|tv)\/(\d+)/.exec(href)?.[0] ?? '')
      .filter(Boolean);
  });
  assert.equal(new Set(occurrences).size, occurrences.length, `Duplicate homepage title links: ${occurrences.join(', ')}`);
  for (const slug of ['1003596', '1368337']) {
    assert.ok(occurrences.filter((key) => key.endsWith(`/${slug}`)).length <= 1, `${slug} appears more than once`);
  }
  passed('Hero text H1 and global homepage de-duplication', { cardsChecked: occurrences.length });

  await checkViewport(page, { width: 1280, height: 800 }, '/', 'home-desktop-1280x800.png');
  await checkViewport(page, { width: 1280, height: 800 }, '/movies?sort=popular&page=2', 'movies-desktop-1280x800.png');

  for (const [from, to] of [['/anime', '/shows'], ['/kids', '/']]) {
    const response = await context.request.get(`${BASE}${from}`, { maxRedirects: 0 });
    assert.equal(response.status(), 301, `${from} must 301`);
    assert.equal(new URL(response.headers().location, BASE).pathname, to, `${from} must land on ${to}`);
  }
  passed('Retired /anime and /kids 301 to /shows and /');

  for (const [query, title] of [['Inception', 'Inception'], ['Dangal', 'Dangal']]) {
    await goto(page, `/search?q=${query}&type=movie`);
    assert.ok(await page.locator('.poster-title', { hasText: title }).count() > 0, `${query} missing from search`);
  }
  await goto(page, '/search?q=Doraemon&type=tv');
  assert.ok(await page.locator('.poster-title', { hasText: 'Doraemon' }).count() > 0);
  const searchTabs = await page.locator('.search-tabs').innerText();
  assert.ok(!/anime/i.test(searchTabs), 'Anime tab still rendered');
  assert.ok(!/kids/i.test(searchTabs), 'Kids tab still rendered');
  passed('Inception and Dangal search, with no Anime or Kids tabs');

  await goto(page, '/tv/1396-breaking-bad');
  const breakingBadText = await page.locator('main').innerText();
  assert.ok(breakingBadText.includes('Ended'));
  assert.ok(breakingBadText.includes('Pilot'));
  assert.ok(!breakingBadText.includes('Returning Series'));
  assert.ok(!breakingBadText.includes('TMDB ID'));
  passed('Breaking Bad status, real episode metadata and hidden internal IDs');

  const legacy = await context.request.get(`${BASE}/title/movie/27205`, { maxRedirects: 0 });
  assert.equal(legacy.status(), 308);
  assert.equal(new URL(legacy.headers().location, BASE).pathname, '/movie/27205-inception');
  const idOnly = await context.request.get(`${BASE}/movie/27205`, { maxRedirects: 0 });
  assert.equal(idOnly.status(), 308);
  assert.equal(new URL(idOnly.headers().location, BASE).pathname, '/movie/27205-inception');
  await goto(page, '/movie/27205-inception');
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute('href'), 'https://flickadda.duckdns.org/movie/27205-inception');
  assert.ok(await page.locator('meta[name="description"]').getAttribute('content'));
  assert.ok(await page.locator('meta[property="og:title"]').getAttribute('content'));
  assert.ok(await page.locator('meta[property="og:url"]').getAttribute('content'));
  passed('Slug redirects, canonical URL, description and Open Graph tags');

  const robots = await (await context.request.get(`${BASE}/robots.txt`)).text();
  assert.ok(robots.includes('Sitemap: https://flickadda.duckdns.org/sitemap.xml'));
  const sitemap = await (await context.request.get(`${BASE}/sitemap.xml`)).text();
  for (const entry of ['/movie/27205-inception', '/tv/1396-breaking-bad', '/contact']) {
    assert.ok(sitemap.includes(`https://flickadda.duckdns.org${entry}<`), `Sitemap missing ${entry}`);
  }
  for (const retired of ['/anime', '/kids']) {
    assert.ok(
      !sitemap.includes(`https://flickadda.duckdns.org${retired}<`),
      `Sitemap still lists retired route ${retired}`
    );
  }
  passed('robots.txt and sitemap.xml include static and detail routes');

  const hindi = await (await context.request.get(`${BASE}/api/search?q=Dangal&type=movie&language=hi`)).json();
  assert.equal(hindi.total, 1);
  const telugu = await (await context.request.get(`${BASE}/api/search?q=Dangal&type=movie&language=te`)).json();
  assert.equal(telugu.total, 0);
  const pageOne = await (await context.request.get(`${BASE}/api/search?q=the&type=all&page=1`)).json();
  const pageTwo = await (await context.request.get(`${BASE}/api/search?q=the&type=all&page=2`)).json();
  assert.ok(pageOne.totalPages > 1);
  assert.notDeepEqual(pageOne.items[0]?.id, pageTwo.items[0]?.id);
  passed('Search API applies filters before totals and paginates deterministically');

  await goto(page, '/movies?sort=popular');
  const languageField = page.locator('.filter-field').filter({
    has: page.locator('span').getByText('Language', { exact: true }),
  });
  await languageField.locator('select').selectOption('hi');
  await page.waitForURL(/language=hi/);
  const genreField = page.locator('.filter-field').filter({
    has: page.locator('span').getByText('Genre', { exact: true }),
  });
  await genreField.locator('select').selectOption('Action');
  await page.waitForURL(/genre=Action/);
  assert.ok(!page.url().includes('page=2'));
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.waitForURL((url) => !url.searchParams.has('language') && !url.searchParams.has('genre'));
  assert.ok(page.url().includes('sort=popular'));
  await goto(page, '/movies?sort=popular&page=2');
  const paginationText = await page.locator('.pagination-summary').innerText();
  assert.ok(paginationText.includes('189'), paginationText);
  assert.ok(paginationText.includes('21–40'), paginationText);
  assert.equal(await page.locator('.page-number[aria-current="page"]').innerText(), '2');
  assert.ok(await page.getByRole('link', { name: 'Previous page' }).count() > 0);
  assert.ok(await page.getByRole('link', { name: 'Next page' }).count() > 0);
  passed('URL-synced filters, clear-all, numbered pagination and total counts');

  await goto(page, '/search');
  await page.locator('#catalogue-search').fill('Incep');
  await page.getByRole('option').filter({ hasText: 'Inception' }).first().waitFor();
  await goto(page, '/search?q=Incepton&type=all');
  assert.ok((await page.locator('.did-you-mean').innerText()).includes('Inception'));
  passed('Autocomplete, fuzzy matching and Did you mean');

  await goto(page, '/contact?category=dmca');
  assert.ok((await page.locator('a[href^="mailto:"]').first().getAttribute('href')).includes('@'));
  assert.equal(await page.locator('form[action="/api/contact"]').count(), 1);
  const invalidContact = await context.request.post(`${BASE}/api/contact`, {
    headers: { Origin: BASE, 'Content-Type': 'application/json' },
    data: {},
  });
  assert.equal(invalidContact.status(), 400);
  passed('DMCA/contact route, configured email and form validation');

  await goto(page, '/');
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'domcontentloaded' }),
    page.getByRole('button', { name: 'Continue as Guest' }).click(),
  ]);
  await page.getByLabel('Profile menu for Guest').waitFor();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.getByLabel('Profile menu for Guest').waitFor();
  await goto(page, '/my-list');
  assert.equal(await page.getByText("Who's watching?", { exact: true }).count(), 0);
  assert.ok((await page.locator('main').innerText()).includes('GUEST SESSION'));
  passed('Guest entry is remembered and My List opens without a profile gate');

  await goto(page, '/watch/movie/27205');
  await page.locator('#watch-position-minutes').fill('74');
  await page.getByRole('button', { name: 'Save progress' }).click();
  await page.getByText('Progress saved.', { exact: false }).waitFor();
  await goto(page, '/my-list');
  assert.ok(await page.getByRole('button', { name: 'Remove Inception from Continue watching' }).count() > 0);
  const continueText = await page.locator('#continue-title').locator('..').locator('..').innerText();
  assert.ok(continueText.includes('50%'));
  await page.getByRole('button', { name: 'Remove Inception from Continue watching' }).click();
  assert.equal(await page.getByRole('button', { name: 'Remove Inception from Continue watching' }).count(), 0);
  passed('Manual Continue Watching percentage, resume state and remove-from-row');

  await context.close();

  const mobile = await newPage({ width: 360, height: 800 });
  await mobile.page.route('**/assets/media/logos/**', (route) => route.abort());
  await checkViewport(mobile.page, { width: 360, height: 800 }, '/', 'home-mobile-360.png');
  await checkViewport(mobile.page, { width: 360, height: 800 }, '/shows', 'shows-mobile-360.png');
  await checkViewport(mobile.page, { width: 360, height: 800 }, '/search?q=Dangal&type=movie', 'search-mobile-360.png');
  passed('360px layout, logo-failure H1, poster fallbacks and bottom navigation');
  await mobile.context.close();

  fs.writeFileSync(path.join(OUT, 'audit-report.json'), JSON.stringify(report, null, 2));
  console.log(`\n${report.checks.length} production audit groups passed. Report: ${path.join(OUT, 'audit-report.json')}`);
} finally {
  await browser.close();
}
