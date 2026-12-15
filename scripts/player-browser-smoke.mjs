import assert from 'node:assert/strict';
import { DEFAULT_STREAM_PROVIDER, STREAM_PROVIDERS, buildAllowedProviderEmbedUrl } from '../src/data/providers.ts';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const packaged = process.env.CHROMIUM_MODULE
  ? (await import(process.env.CHROMIUM_MODULE)).default
  : null;
const browser = await chromium.launch(packaged
  ? { args: packaged.args, executablePath: await packaged.executablePath() }
  : { executablePath: process.env.PLAYWRIGHT_EXECUTABLE, channel: process.env.PLAYWRIGHT_CHANNEL });
const base = process.env.FLICKADDA_URL || 'http://127.0.0.1:3117';
const origin = new URL(base).origin;
const sandbox = 'allow-scripts allow-same-origin allow-presentation';
const embedUrl = (provider, type, id, season, episode) =>
  buildAllowedProviderEmbedUrl(provider, { type, id, season, episode });

async function guest(context) {
  const response = await context.request.post(base + '/api/auth/guest', { headers: { origin, 'x-flickadda-login': '1' } });
  assert.ok(response.ok(), 'local guest authentication');
  await context.addInitScript(() => sessionStorage.setItem('flickadda:profile-session:v1', '1'));
}

try {
  for (const [width, height] of [[320, 720], [390, 900], [1280, 720], [1363, 936], [1875, 1009]]) {
    const context = await browser.newContext({ viewport: { width, height } });
    await guest(context);
    const external = [];
    // Never request third-party content in this test. The mock verifies our navigation only.
    await context.route('**/*', async (route) => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      external.push(route.request().url());
      if (route.request().isNavigationRequest()) {
        return route.fulfill({
          contentType: 'text/html',
          body: `<!doctype html>
            <title>Player fixture</title>
            <style>
              body { display: grid; min-height: 100vh; margin: 0; place-content: center; gap: 12px; }
              h1 { margin: 0; }
              button { min-height: 44px; }
            </style>
            <h1>Mock player</h1>
            <button onclick="this.textContent = 'Played'; window.open('about:blank')">Play</button>`,
        });
      }
      return route.abort();
    });

    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    const group = page.getByRole('group', { name: 'Stream providers' });
    const frame = page.locator('main iframe');
    const fixture = page.frameLocator('main iframe');
    const mock = fixture.getByRole('heading', { name: 'Mock player' });
    async function playFixture() {
      await fixture.getByRole('button', { name: 'Play', exact: true }).press('Enter');
      await fixture.getByRole('button', { name: 'Played' }).waitFor();
      assert.equal(context.pages().length, 1, 'activating Play does not open a popup');
    }
    if (width === 390) {
      for (const [type, id, title, season, episode] of [
        ['movie', 157336, 'Interstellar'],
        ['movie', 1233413, 'Sinners'],
        ['movie', 20453, '3 Idiots'],
        ['tv', 1396, 'Breaking Bad', 1, 1],
        ['tv', 1396, 'Breaking Bad', 5, 14],
        ['tv', 37854, 'One Piece', 1, 1],
      ]) {
        const query = season ? `?season=${season}&episode=${episode}` : '';
        await page.goto(`${base}/watch/${type}/${id}${query}`);
        await page.getByRole('heading', { name: title, exact: true }).waitFor();
        await mock.waitFor();
        assert.equal(await frame.getAttribute('src'), embedUrl(DEFAULT_STREAM_PROVIDER, type, id, season, episode));
        await playFixture();
      }
      console.log('All six title and episode routes reached the expected Nexus fixture without a popup');
      external.length = 0;
    }
    const movieId = 693134;
    await page.goto(base + '/watch/movie/' + movieId);
    await mock.waitFor();
    assert.equal(external.length, 1, 'only the default provider loads');
    assert.equal(await page.getByRole('button', { name: /^Open Stream/i }).count(), 0);
    assert.equal(await frame.getAttribute('src'), embedUrl(DEFAULT_STREAM_PROVIDER, 'movie', movieId));
    assert.equal(await frame.getAttribute('sandbox'), sandbox);
    await playFixture();

    async function checkAll(type, id, season, episode) {
      const externalAtStart = external.length;
      const buttons = group.getByRole('button');
      assert.deepEqual(await buttons.allTextContents(), ['Nexus', 'Filix (backup)', 'VidSrc']);
      for (const provider of [...STREAM_PROVIDERS.filter(({ id }) => id !== DEFAULT_STREAM_PROVIDER.id), DEFAULT_STREAM_PROVIDER]) {
        const button = group.getByRole('button', { name: provider.label, exact: true });
        await button.click();
        assert.equal(await button.getAttribute('aria-pressed'), 'true');
        if (provider.id === 'vidsrc') {
          assert.equal(await frame.count(), 0);
          assert.equal(await page.getByRole('link', { name: 'Open VidSrc in a new tab' }).getAttribute('href'),
            embedUrl(provider, type, id, season, episode));
          continue;
        }
        assert.equal(await frame.count(), 1);
        assert.equal(await frame.getAttribute('src'), embedUrl(provider, type, id, season, episode));
        await page.frameLocator('main iframe').getByRole('heading', { name: 'Mock player' }).waitFor();
        assert.equal(await frame.getAttribute('sandbox'), sandbox);
      }
      assert.equal(external.length - externalAtStart, 2);
    }
    async function checkFit() {
      const box = await frame.boundingBox();
      assert.ok(box && box.width > 0 && box.y + box.height <= height + 1, JSON.stringify(box));
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }
    await checkFit();
    if (width === 390 || width === 1363) await checkAll('movie', movieId, 1, 1);
    const beforeReload = external.length;
    await page.getByRole('button', { name: 'Reload player', exact: true }).click();
    await page.frameLocator('main iframe').getByRole('heading', { name: 'Mock player' }).waitFor();
    assert.equal(external.length, beforeReload + 1);
    await page.goto(base + '/watch/movie/1170608');
    await page.getByText('This title is marked as upcoming. No player is available yet.').filter({ visible: true }).waitFor();
    assert.equal(await frame.count(), 0);
    await page.goto(base + '/watch/tv/57775');
    await page.getByRole('heading', { name: 'Chibi Maruko-chan', exact: true }).waitFor();
    await page.getByText(/^Source unavailable\./).filter({ visible: true }).waitFor();
    assert.equal(await frame.count(), 0);

    await page.goto(base + '/watch/tv/2734?season=1&episode=1');
    await page.getByRole('link', { name: /^2\./ }).click();
    await page.waitForURL('**/watch/tv/2734?season=1&episode=2');
    await mock.waitFor();
    assert.equal(await frame.getAttribute('src'), embedUrl(DEFAULT_STREAM_PROVIDER, 'tv', 2734, 1, 2));
    if (width === 390 || width === 1363) await checkAll('tv', 2734, 1, 2);
    await page.getByRole('link', { name: 'Season 2', exact: true }).click();
    await page.waitForURL('**/watch/tv/2734?season=2&episode=1');
    await mock.waitFor();
    assert.equal(await frame.getAttribute('src'), embedUrl(DEFAULT_STREAM_PROVIDER, 'tv', 2734, 2, 1));
    assert.equal(await page.evaluate(() => Object.keys(localStorage)
      .some((key) => key.startsWith('flickadda:progress:') || key === 'flickadda:guest:progress:v1')), false);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

    // Dune (2021) movie:438631 must block Filix across default load, reload, Try another player, saved preference, and deep link
    const duneBefore = external.length;
    await page.goto(base + '/watch/movie/438631');
    await mock.waitFor();
    assert.deepEqual(await group.getByRole('button').allTextContents(), ['Nexus', 'VidSrc']);
    assert.equal(await group.getByRole('button', { name: 'Filix (backup)', exact: true }).count(), 0);
    assert.equal(await page.locator('a[href*="nhdapi.com"]').count(), 0);
    assert.equal(await frame.getAttribute('src'), embedUrl(DEFAULT_STREAM_PROVIDER, 'movie', 438631));
    assert.equal(await frame.getAttribute('sandbox'), sandbox);
    await page.getByRole('button', { name: 'Reload player', exact: true }).click();
    await mock.waitFor();
    assert.equal(await frame.getAttribute('src'), embedUrl(DEFAULT_STREAM_PROVIDER, 'movie', 438631));
    await page.getByRole('button', { name: 'Try another player', exact: true }).click();
    await page.getByRole('link', { name: 'Open VidSrc in a new tab' }).waitFor();
    assert.equal(await frame.count(), 0);
    await page.evaluate(() => localStorage.setItem('flickadda:stream-provider:v1', 'filix'));
    await page.goto(base + '/watch/movie/438631');
    await mock.waitFor();
    assert.equal(await frame.getAttribute('src'), embedUrl(DEFAULT_STREAM_PROVIDER, 'movie', 438631));
    assert.equal(await page.locator('a[href*="nhdapi.com"]').count(), 0);
    await page.evaluate(() => localStorage.removeItem('flickadda:stream-provider:v1'));
    await page.goto(base + '/watch/movie/438631?provider=filix');
    await mock.waitFor();
    assert.equal(await frame.getAttribute('src'), embedUrl(DEFAULT_STREAM_PROVIDER, 'movie', 438631));
    assert.equal(await page.locator('a[href*="nhdapi.com"]').count(), 0);
    assert.equal(external.slice(duneBefore).some((url) => url.includes('nhdapi.com')), false);

    // Same numeric ID (438631) for TV must keep Filix available
    await page.goto(base + '/watch/tv/438631?season=1&episode=1');
    await mock.waitFor();
    assert.deepEqual(await group.getByRole('button').allTextContents(), ['Nexus', 'Filix (backup)', 'VidSrc']);
    await group.getByRole('button', { name: 'Filix (backup)', exact: true }).click();
    await mock.waitFor();
    const filix = STREAM_PROVIDERS.find((provider) => provider.id === 'filix');
    assert.equal(await frame.getAttribute('src'), embedUrl(filix, 'tv', 438631, 1, 1));
    assert.equal(await page.getByRole('combobox', { name: 'Audio preference' }).count(), 0);
    await page.goto(base + '/watch/tv/2734?season=2&episode=1');
    await mock.waitFor();
    assert.equal(await frame.getAttribute('src'), embedUrl(DEFAULT_STREAM_PROVIDER, 'tv', 2734, 2, 1));
    assert.equal(await page.getByRole('combobox', { name: 'Audio preference' }).count(), 0);

    for (const path of ['/watch/tv/2734?season=999&episode=1', '/watch/tv/2734?season=1&episode=999', '/watch/tv/2734?season=1&season=2', '/watch/movie/99999999']) {
      await page.goto(base + path);
      await page.getByText('The page you requested is not in the catalogue.').filter({ visible: true }).waitFor();
      assert.equal(await frame.count(), 0, path);
    }
    assert.equal((await context.request.get(base + '/api/player')).status(), 404);
    assert.deepEqual(pageErrors, []);
    if (width === 390) {
      const outage = await page.goto(base + '/watch/movie/98765003');
      assert.equal(outage.status(), 200);
      await page.getByRole('heading', { name: 'Playback details are temporarily unavailable' }).waitFor();
      assert.equal(await frame.count(), 0);
      await page.getByRole('button', { name: 'Check again' }).click();
      await page.getByRole('heading', { name: 'Recovering Title' }).waitFor();
      await mock.waitFor();

      await page.goto(base + '/watch/tv/1396?season=5&episode=14');
      await group.getByRole('button', { name: 'Filix (backup)', exact: true }).click();
      await mock.waitFor();
      assert.equal(await frame.getAttribute('src'), embedUrl(filix, 'tv', 1396, 5, 14));
      await playFixture();
      await page.getByLabel('Save a resume point (minutes)').fill('12');
      await page.getByRole('button', { name: 'Save progress' }).click();
      await page.getByText(/Last saved at 12:00/).waitFor();
      await page.goto(base + '/my-list');
      const resume = page.locator('main a[href="/watch/tv/1396?season=5&episode=14"]').first();
      await resume.click();
      await page.getByText(/Last saved at 12:00/).waitFor();
      await group.getByRole('button', { name: 'Filix (backup)', exact: true }).click();
      await mock.waitFor();
      assert.equal(await frame.getAttribute('src'), embedUrl(filix, 'tv', 1396, 5, 14));
      console.log('Transient watch retry and Filix manual resume at 12:00 passed');

      const feedRes = await context.request.get(base + '/api/movies/latest?page=1');
      assert.equal(feedRes.status(), 200);
      const feed = await feedRes.json();
      assert.deepEqual(feed.items.filter(item => item.id === 916224).map(item => item.title), ['Suzume']);
      assert.equal((await context.request.get(base + '/api/title/movie/940551?title=Suzume')).status(), 404);
      for (const [query, href, availability] of [
        ['Suzume', '/movie/916224-suzume', 'Watch'],
        ['Loki', '/tv/84958-loki', 'Watch'],
        ['Chibi Maruko-chan', '/tv/57775-chibi-maruko-chan', 'Check source'],
      ]) {
        await page.goto(base + '/search?q=' + encodeURIComponent(query));
        await page.locator(`main a.poster[href="${href}"]`).first().click();
        await page.getByRole('heading', { name: query, exact: true }).first().waitFor();
        await page.getByRole('link', { name: availability, exact: true }).first().click();
        await page.getByRole('heading', { name: query, exact: true }).first().waitFor();
        if (query === 'Chibi Maruko-chan') {
          assert.equal(await frame.count(), 0);
          await page.getByText(/^Source unavailable\./).filter({ visible: true }).waitFor();
        } else {
          await mock.waitFor();
          const path = new URL(await frame.getAttribute('src')).pathname;
          assert.ok(path.endsWith(query === 'Loki' ? '/84958/1/1' : '/916224'), path);
        }
        if (query === 'Loki') {
          await page.getByRole('link', { name: 'Season 2', exact: true }).click();
          await page.getByRole('link', { name: /^2\./ }).click();
          await page.waitForURL((url) => url.pathname === '/watch/tv/84958'
            && url.searchParams.get('season') === '2' && url.searchParams.get('episode') === '2');
          await mock.waitFor();
          assert.ok(new URL(await frame.getAttribute('src')).pathname.endsWith('/84958/2/2'));
        }
      }
      await page.goto(base + '/movie/940551-suzume');
      await page.waitForURL('**/movie/916224-suzume');
      await page.goto(base + '/watch/movie/940551');
      await page.getByRole('heading', { name: 'Migration', exact: true }).waitFor();
      await mock.waitFor();
      assert.ok(new URL(await frame.getAttribute('src')).pathname.endsWith('/940551'));
      await page.goto(base + '/watch/movie/1007757');
      await page.getByRole('heading', { name: 'Swapped', exact: true }).waitFor();
      await page.getByText(/^Source unavailable\./).filter({ visible: true }).waitFor();
      assert.equal(await frame.count(), 0);
      console.log('Search → Details → Watch, verified alias, old slug, numeric collision and conflicting source passed');
    }
    await context.close();
    console.log(width + '×' + height + ': auto-load, fit, reload, unavailable movie, episode switching, invalid routes and no fake progress passed');
  }

  const ctx = await browser.newContext();
  assert.ok(process.env.FLICKADDA_SMOKE_ACCOUNT_SESSION, 'use the local browser smoke runner for the profile fixture');
  await ctx.addCookies([{
    name: 'flickadda_session', value: process.env.FLICKADDA_SMOKE_ACCOUNT_SESSION,
    url: origin, httpOnly: true, sameSite: 'Lax',
  }]);
  const externalNavigation = [];
  await ctx.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    if (route.request().isNavigationRequest()) externalNavigation.push(route.request().url());
    return route.abort();
  });
  const page = await ctx.newPage();
  await page.goto(base + '/profiles?next=%2Fwatch%2Fmovie%2F693134');
  await page.getByRole('button', { name: 'Add profile' }).click();
  await page.getByLabel('Profile name').fill('Player two');
  await page.getByRole('button', { name: 'Create profile' }).click();
  await page.locator('.profile-entry-continue').click();
  await page.waitForURL('**/watch/movie/693134');
  await page.getByRole('group', { name: 'Stream providers' }).waitFor();
  console.log('Secondary profile: provider selection renders inside its own session');
  await ctx.close();
} finally {
  await browser.close();
}
