import assert from 'node:assert/strict';
import { normalizeLiveMoviePage } from '../src/lib/liveMovies.ts';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const packaged = process.env.CHROMIUM_MODULE
  ? (await import(process.env.CHROMIUM_MODULE)).default
  : null;
const browser = await chromium.launch(packaged
  ? { args: packaged.args, executablePath: await packaged.executablePath() }
  : { headless: true });
const base = process.env.FLICKADDA_URL || 'http://127.0.0.1:3118';
const origin = new URL(base).origin;
const fixture = normalizeLiveMoviePage({
  result: [{ tmdb_id: 1141595, title: 'Aurora Catalogue Fixture 2022' }],
  pages: 2,
}, 1);
try {
  for (const width of [320, 390, 1363]) {
    const context = await browser.newContext({ viewport: { width, height: 850 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === origin && url.pathname === '/api/movies/latest') {
        return route.fulfill({ status: 200, json: fixture });
      }
      if (url.origin === origin) return route.continue();
      if (route.request().isNavigationRequest()) {
        return route.fulfill({ status: 200, contentType: 'text/html', body: '<h1>Player test fixture</h1>' });
      }
      return route.abort();
    });
    await page.goto(base + '/');
    await page.getByRole('button', { name: 'Continue as guest' }).click();
    await page.getByRole('heading', { name: 'Find your next movie or show' }).waitFor();
    const search = page.getByLabel('Search by title');
    const searchBox = await search.boundingBox();
    assert.ok(searchBox && searchBox.y > 0 && searchBox.y + searchBox.height < 420);
    await page.getByRole('heading', { name: 'Latest added movies' }).waitFor();
    await page.getByText('Does Latest Added mean a new release?').click();
    assert.equal(await page.getByText('No. Older movies can also be added to the source catalogue.').isVisible(), true);

    // Linking to the recently opened FAQ scrolls the page; go back to search via the real input.
    await search.fill('Aurora Catalogue Fixture');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.getByText('Searching saved titles and the newest catalogue page.').waitFor();
    await page.getByRole('button', { name: /Aurora Catalogue Fixture/ }).waitFor();
    await page.getByRole('link', { name: 'Movies', exact: true }).and(
      page.getByRole('navigation', { name: 'Filter search results' }).getByRole('link')
    ).click();
    assert.equal(await page.getByLabel('Movie or series title').inputValue(), 'Aurora Catalogue Fixture');
    await page.getByLabel('Movie or series title').fill('qzx-no-title-xyz');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await page.getByText(/No titles matched/).waitFor();
    assert.equal(await page.getByRole('link', { name: 'browse latest movies', exact: true }).count(), 1);

    await page.goto(base + '/title/movie/693134');
    await page.getByRole('link', { name: 'Watch', exact: true }).click();
    const frame = page.locator('main iframe');
    await page.frameLocator('main iframe').getByRole('heading', { name: 'Player test fixture' }).waitFor();
    const group = page.getByRole('group', { name: 'Stream providers' });
    assert.deepEqual(await group.getByRole('button').allTextContents(), ['Nexus','Filix','VidSrc','Videasy']);
    await page.getByRole('button', { name: 'Try another player', exact: true }).click();
    assert.equal(await group.getByRole('button', { name: 'Filix', exact: true }).getAttribute('aria-pressed'), 'true');
    assert.equal(await frame.getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-presentation');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.deepEqual(errors, []);
    await context.close();
    console.log(width + 'px: guest, home search, FAQ, latest search, filters, no results and watch recovery passed');
  }
} finally {
  await browser.close();
}
