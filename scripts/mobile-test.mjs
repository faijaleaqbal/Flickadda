import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';

const origin = new URL(process.env.MOBILE_BASE_URL || 'http://localhost:3170');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname), 'Use a local server. My List checks create guest data.');
const out = process.env.MOBILE_EVIDENCE_DIR || 'reports/mobile';
const channel = process.env.MOBILE_BROWSER_CHANNEL;
const browser = await chromium.launch(channel ? { channel } : {});
const evidence = [];

function resultCount(text) {
  const count = text.match(/[\d,]+/);
  assert.ok(count, text);
  return Number(count[0].replaceAll(',', ''));
}

async function layout(page, width, selectors = '') {
  const problems = await page.evaluate(({ width, selectors }) => {
    const failures = [];
    const box = (element) => element.getBoundingClientRect();
    const visible = (element) => element.getClientRects().length && getComputedStyle(element).visibility === 'visible' && !element.closest('[aria-hidden=true]');
    if (innerWidth !== width || document.documentElement.scrollWidth > width + 1) failures.push('page overflows at ' + width + 'px');
    const groups = [
      '.bottom-nav-item',
      '.filter-controls > .filter-field',
      '.grid > .poster',
      '.language-discovery-links > a',
    ];
    for (const selector of groups) {
      const elements = [...document.querySelectorAll(selector)].filter(visible);
      for (const [i, element] of elements.entries()) {
        const a = box(element);
        if (a.left < -1 || a.right > width + 1) failures.push(selector + ' is clipped');
        for (const other of elements.slice(i + 1)) {
          const b = box(other);
          if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) failures.push(selector + ' overlaps');
        }
      }
    }
    for (const element of [...document.querySelectorAll('.bottom-nav-item,.header-auth-btn' + (selectors ? ',' + selectors : ''))].filter(visible)) {
      const bounds = box(element);
      if (bounds.width < 43.9 || bounds.height < 43.9) {
        failures.push((element.textContent.trim() || element.getAttribute('aria-label') || element.className) +
          ' is ' + Math.round(bounds.width) + '×' + Math.round(bounds.height));
      }
    }
    return failures;
  }, { width, selectors });
  assert.deepEqual(problems, []);
}

async function open(page, path) {
  const response = await page.goto(new URL(path, origin).href, { waitUntil: 'domcontentloaded' });
  assert.equal(response?.status(), 200, path);
  await page.getByRole('navigation', { name: 'Primary mobile' }).waitFor();
}

async function mobilePoster(page, poster) {
  await poster.evaluate((img) => img.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForFunction((img) => img.complete && img.naturalWidth > 0 && !img.currentSrc.startsWith('data:'), await poster.elementHandle());
  const uncovered = await poster.evaluate((img) => {
    const frame = img.getBoundingClientRect();
    const header = document.querySelector('.site-header').getBoundingClientRect();
    const nav = document.querySelector('.bottom-nav').getBoundingClientRect();
    return frame.top >= header.bottom - 1 && frame.bottom <= nav.top + 1;
  });
  assert.ok(uncovered, 'the focused poster fits between the header and bottom navigation');
  assert.match(await poster.evaluate((image) => image.currentSrc), /(?:\/w185\/|-185\.webp$)/);
}

async function firstRow(page) {
  const cards = page.locator('.grid .poster:visible');
  await cards.first().waitFor();
  const count = Math.min(2, await cards.count());
  const widths = [];
  for (let i = 0; i < count; i++) {
    const frame = cards.nth(i).locator('.poster-media');
    const poster = frame.locator('img');
    const before = await frame.boundingBox();
    assert.ok(before && Math.abs(1.5 * before.width - before.height) <= 1.5, 'poster slot should be 2:3');
    assert.equal(await poster.getAttribute('loading'), 'eager');
    assert.equal(await poster.getAttribute('fetchpriority'), 'high');
    const srcset = await poster.getAttribute('srcset');
    assert.match(srcset, /185w/);
    assert.equal(await page.locator('link[rel="preload"][as="image"]').evaluateAll((links, srcset) =>
      links.some((link) => link.getAttribute('imagesrcset') === srcset), srcset), true, 'first row has responsive preload');
    await mobilePoster(page, poster);
    const after = await frame.boundingBox();
    assert.ok(after && Math.abs(after.height - before.height) < 1 && Math.abs(after.width - before.width) < 1, 'poster decode preserves layout');
    widths.push(await poster.evaluate((img) => img.naturalWidth));
  }
  if (await cards.count() > 6) assert.equal(await cards.nth(6).locator('img').getAttribute('loading'), 'lazy');
  return widths;
}

try {
  await mkdir(out, { recursive: true });
  for (const width of [360, 390]) {
    const context = await browser.newContext({
      viewport: { width, height: 844 }, isMobile: true, hasTouch: true,
      deviceScaleFactor: 1, reducedMotion: 'reduce',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15_000);

    async function check(name, exercise) {
      const screenshot = width + '-' + name + '.png';
      const screenshotPath = join(out, screenshot);
      try {
        const details = await exercise();
        await page.screenshot({ path: screenshotPath, animations: 'disabled' });
        evidence.push({ width, name, status: 'pass', details, screenshot });
      } catch (error) {
        await page.screenshot({ path: screenshotPath, animations: 'disabled', timeout: 5000 }).catch(() => {});
        evidence.push({ width, name, status: 'fail', error: String(error), screenshot });
      }
    }

    await check('home', async () => {
      await open(page, '/');
      await layout(page, width, '.hero-dot,.watch-shelf-more,.hero-play');
      const rail = page.locator('main .watch-rail:visible').filter({ has: page.locator('.watch-poster img') }).first();
      assert.equal(await rail.evaluate((e) => e.scrollWidth > e.clientWidth), true, 'home rail can scroll independently');
      const first = rail.locator('.watch-poster').first();
      await first.locator('img').waitFor();
      await first.locator('img').evaluate((img) => img.scrollIntoView({ block: 'center', behavior: 'instant' }));
      await page.waitForFunction((img) => img.complete && img.naturalWidth > 0, await first.locator('img').elementHandle());
      assert.match(await first.locator('img').evaluate((img) => img.currentSrc), /\/w185\//);
      return 'Home rail scrolls independently and loads mobile-size artwork.';
    });

    await check('catalogue', async () => {
      const delay = async (route) => { await new Promise((ready) => setTimeout(ready, 650)); await route.continue(); };
      await page.route('https://image.tmdb.org/**', delay);
      try {
        await open(page, '/shows?sort=popular');
        await page.locator('.grid .poster img').first().waitFor();
        await layout(page, width, '.sorts .sort-pill,.filter-field select,.filter-segment,.page-step,.page-number');
        assert.equal(await page.locator('.grid .poster:visible img').count(), 20);
        const decoded = await firstRow(page);
        await mobilePoster(page, page.locator('.grid .poster:visible img').first());
        return { rankedPosterElements: 20, decoded };
      } finally {
        await page.unrouteAll({ behavior: 'wait' });
      }
    });

    await check('filters', async () => {
      await open(page, '/movies?sort=popular');
      const chips = page.locator('.language-discovery-links');
      const hindi = chips.getByRole('link', { name: /^Hindi/ });
      const expected = resultCount(await hindi.innerText());
      await hindi.tap();
      await page.waitForURL((url) => url.searchParams.get('language') === 'hi');
      await chips.locator('a[aria-current="true"]').waitFor();
      assert.equal(resultCount(await page.locator('.filter-bar-result').innerText()), expected);
      assert.equal(await page.locator('.sorts a[aria-current="page"]').count(), 1);
      await layout(page, width, '.sort-pill,.filter-field select,.filter-segment');
      await chips.scrollIntoViewIfNeeded();
      return { hindi: expected };
    });

    await check('shows-chips', async () => {
      await open(page, '/shows?sort=library');
      const chips = page.locator('.language-discovery-links');
      const counts = {};
      for (const [language, code] of [['Hindi', 'hi'], ['Tamil', 'ta'], ['Telugu', 'te']]) {
        const chip = chips.getByRole('link', { name: new RegExp('^' + language) });
        const expected = resultCount(await chip.innerText());
        await chip.tap();
        await page.waitForURL((url) => url.searchParams.get('sort') === 'library' && url.searchParams.get('language') === code);
        await chip.and(page.locator('[aria-current="true"]')).waitFor();
        assert.equal(resultCount(await page.locator('.filter-bar-result').innerText()), expected);
        counts[language] = expected;
      }
      await layout(page, width, '.sort-pill,.filter-field select,.filter-segment');
      await chips.scrollIntoViewIfNeeded();
      return counts;
    });

    await check('search', async () => {
      await open(page, '/search?q=Inception');
      assert.equal(await page.locator('.poster-title').first().innerText(), 'Inception');
      await layout(page, width, '.search-page-form input,.search-page-form button,.search-tabs a,.filter-field select,.filter-segment');
      const decoded = await firstRow(page);
      return { decoded };
    });

    await check('detail', async () => {
      await open(page, '/movie/27205-inception');
      assert.match(await page.locator('h1').innerText(), /Inception/i);
      await layout(page, width, '.hero-play,.dialog-pill');
      assert.match(await page.locator('main').innerText(), /Science Fiction/);
      await mobilePoster(page, page.locator('.detail-poster img'));
      return 'Inception renders inside the mobile viewport.';
    });

    await check('my-list', async () => {
      await open(page, '/');
      const session = await page.evaluate(async () => (await fetch('/api/auth/guest', {
        method: 'POST', headers: { 'x-flickadda-login': '1' },
      })).status);
      assert.equal(session, 200);
      await open(page, '/movie/27205-inception');
      await page.getByRole('button', { name: 'Save for later', exact: true }).tap();
      await page.getByRole('button', { name: 'Saved', pressed: true, exact: true }).waitFor();
      await page.getByRole('navigation', { name: 'Primary mobile' }).getByRole('link', { name: 'My List' }).tap();
      await page.waitForURL('**/my-list');
      await page.getByText('Inception', { exact: true }).first().waitFor();
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByText('Inception', { exact: true }).first().waitFor();
      await layout(page, width, '.my-list-remove,.my-list-delete');
      await mobilePoster(page, page.locator('.my-list-card img').first());
      return 'My List opened from bottom navigation and retained its guest save after reload.';
    });

    await context.close();
  }
} finally {
  await browser.close();
  await writeFile(join(out, 'results.json'), JSON.stringify(evidence, null, 2) + '\n');
}
for (const row of evidence) console.log(row.width, row.name, row.status, row.error || '');
if (evidence.some((row) => row.status === 'fail')) process.exitCode = 1;
