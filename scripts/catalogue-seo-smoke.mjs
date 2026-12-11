import assert from 'node:assert/strict';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const browser = await chromium.launch({ headless: true });
const base = process.env.FLICKADDA_URL || 'http://127.0.0.1:3117';
const origin = 'https://flickadda.duckdns.org';
const categories = ['/movies', '/shows'];
const movie = '/title/movie/693134';
const show = '/title/tv/2734';

try {
  for (const mobile of [false, true]) {
    const context = await browser.newContext({
      viewport: { width: mobile ? 390 : 1366, height: 860 },
      isMobile: mobile, hasTouch: mobile,
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    for (const path of ['/', ...categories, movie, show]) {
      await page.goto(base + path, { waitUntil: 'domcontentloaded' });
      await page.evaluate(() => window.scrollTo(0, 100));
      await page.waitForSelector('.site-header[data-solid="true"]');
      // Opening the React modal is also an observable hydration check.
      if (path === '/' || categories.includes(path)) {
        const card = page.locator('a.watch-poster, a.poster').first();
        if (!mobile && path === '/shows') {
          const href = await card.getAttribute('href');
          const [tab] = await Promise.all([
            context.waitForEvent('page'),
            card.click({ modifiers: ['Control'] }),
          ]);
          await tab.waitForURL(base + href);
          await tab.close();
        }
        await card.focus();
        await card.press('Enter');
        await page.getByRole('dialog').waitFor();
        await page.getByRole('button', { name: 'Close modal' }).click();
      } else {
        await page.getByRole('button', { name: 'Save for later' }).click();
        await page.locator('.watchlist-list-label input').first().waitFor();
      }
      assert.equal(page.url(), base + path);
    }
    await page.locator('.watchlist-list-label input').first().check();
    await page.goto(base + '/profiles?next=%2Fmovies');
    await page.getByRole('button', { name: 'Add profile' }).click();
    await page.getByLabel('Profile name').fill('Family');
    await page.getByRole('button', { name: 'Create profile' }).click();
    await page.locator('.profile-entry-continue').click();
    await page.waitForURL(base + '/movies');
    await page.getByLabel('Profile menu for Family').waitFor();
    await page.goto(base + show);
    await page.getByRole('button', { name: 'Save for later' }).waitFor();
    await page.getByLabel('Profile menu for Family').click();
    await page.locator('.profile-mini-card').filter({ hasText: 'You' }).click();
    await page.getByLabel('Profile menu for You').click();
    await page.getByRole('button', { name: /1 · Watchlist/ }).click();
    assert.equal(await page.locator('.watchlist-list-label input').first().isChecked(), true);
    await page.getByRole('link', { name: 'Watch', exact: true }).click();
    await page.locator('main iframe').waitFor();
    await page.getByRole('link', { name: /^2\./ }).click();
    await page.waitForURL(base + '/watch/tv/2734?season=1&episode=2');
    assert.match(await page.locator('main iframe').getAttribute('src'), /2734\/1\/2/);
    assert.deepEqual(errors, []);
    console.log(mobile ? 'Mobile guest and profile flows passed' : 'Desktop guest and profile flows passed');
    await context.close();
  }

  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  for (const path of categories) {
    await page.goto(base + path);
    const links = page.locator('main a.poster[href^="/title/"]');
    assert.ok(await links.count() > 0);
    const heading = await page.locator('h1').innerText();
    const first = await links.first().getAttribute('href');
    await page.getByRole('navigation', { name: 'Pagination' }).getByText('NEXT').click();
    assert.equal(page.url(), base + path + '?page=2');
    assert.notEqual(await links.first().getAttribute('href'), first);
    console.log(heading, 'page 2 reached with JavaScript disabled');
  }
  const sitemap = await (await context.request.get(base + '/sitemap.xml')).text();
  const urls = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), m => m[1]);
  assert.ok(urls.length > 9);
  assert.equal(new Set(urls).size, urls.length);
  for (const url of urls) {
    assert.equal(new URL(url).origin, origin);
    assert.doesNotMatch(url, /sort=|\/(profiles|search|watch|api)(?:[/?]|$)/);
  }
  assert.match(await (await context.request.get(base + '/robots.txt')).text(), /Sitemap: https:\/\/flickadda.duckdns.org\/sitemap.xml/);
  for (const path of ['/', ...categories, '/shows?page=2', movie, show, '/privacy', '/credits', '/terms', '/dmca']) {
    assert.ok(urls.includes(origin + path));
    const response = await page.goto(base + path);
    assert.equal(response.status(), 200);
    assert.doesNotMatch(response.headers()['x-robots-tag'] ?? '', /noindex/i);
    assert.equal(new URL(await page.locator('link[rel=canonical]').getAttribute('href')).href, origin + path);
    assert.equal(await page.locator('meta[name=robots][content*=noindex]').count(), 0);
    if (path === '/' || path.startsWith('/title')) {
      const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').textContent());
      assert.equal(schema['@type'], path === '/' ? 'WebSite' : path === movie ? 'Movie' : 'TVSeries');
    }
  }
  for (const path of ['/profiles', '/search?q=test', '/watch/movie/693134', '/watch/tv/2734?season=1&episode=2']) {
    const response = await page.goto(base + path);
    assert.equal(response.status(), 200);
    assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);
  }
  await page.goto(base + '/shows?sort=top');
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'), origin + '/shows');

  // Retired sections must 301 to a live page instead of 404.
  for (const [from, to] of [
    ['/anime', '/shows'],
    ['/anime/anything', '/shows'],
    ['/kids', '/'],
    ['/kids/anything', '/'],
  ]) {
    const response = await context.request.get(base + from, { maxRedirects: 0 });
    assert.equal(response.status(), 301, `${from} must 301`);
    assert.equal(new URL(response.headers()['location'], base).pathname, to, `${from} must land on ${to}`);
  }
  console.log('Retired /anime and /kids 301 redirects passed');
  console.log(urls.length + ' unique sitemap URLs, sampled canonicals, robots and structured data passed');
} finally {
  await browser.close();
}
