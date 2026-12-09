import assert from 'node:assert/strict';
import { STREAM_PROVIDERS, buildProviderEmbedUrl } from '../src/data/providers.ts';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const packaged = process.env.CHROMIUM_MODULE
  ? (await import(process.env.CHROMIUM_MODULE)).default
  : null;
const browser = await chromium.launch(packaged
  ? { args: packaged.args, executablePath: await packaged.executablePath() }
  : { headless: true });
const base = process.env.FLICKADDA_URL || 'http://127.0.0.1:3117';
const origin = new URL(base).origin;

try {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 } });
    const external = [];
    // Never request third-party content in this test. The mock verifies our navigation only.
    await context.route('**/*', async (route) => {
      if (new URL(route.request().url()).origin === origin) return route.continue();
      external.push(route.request().url());
      if (route.request().isNavigationRequest()) {
        return route.fulfill({ status: 200, contentType: 'text/html', body: '<title>Player fixture</title><h1>Mock player</h1>' });
      }
      return route.abort();
    });

    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.goto(base + '/watch/movie/969681');
    await page.getByRole('button', { name: /^continue$/i }).click();
    const group = page.getByRole('group', { name: 'Stream providers' });
    await group.waitFor();
    const frame = page.locator('main iframe');
    assert.equal(await frame.count(), 0);

    async function checkAll(type, id, season, episode) {
      const externalAtStart = external.length;
      const buttons = group.getByRole('button');
      assert.equal(await buttons.count(), 11);
      for (let index = 0; index < STREAM_PROVIDERS.length; index++) {
        const provider = STREAM_PROVIDERS[index];
        const button = buttons.nth(index);
        await button.click();
        assert.equal(await button.getAttribute('aria-pressed'), 'true');
        if (index === 0) {
          assert.equal(await frame.count(), 0);
          assert.equal(external.length, externalAtStart);
          await page.getByRole('button', { name: 'Open ' + provider.label, exact: true }).click();
        }
        assert.equal(await frame.count(), 1);
        assert.equal(await frame.getAttribute('src'), buildProviderEmbedUrl(provider, type, id, season, episode));
        await page.frameLocator('main iframe').getByRole('heading', { name: 'Mock player' }).waitFor();
        assert.equal(await frame.getAttribute('sandbox'), 'allow-scripts allow-same-origin allow-presentation');
      }
      assert.equal(external.length - externalAtStart, 11);
    }
    await checkAll('movie', 969681, 1, 1);
    const beforeReload = external.length;
    await page.getByRole('button', { name: 'Reload player', exact: true }).click();
    await page.frameLocator('main iframe').getByRole('heading', { name: 'Mock player' }).waitFor();
    assert.equal(external.length, beforeReload + 1);
    await page.getByRole('button', { name: 'Close player', exact: true }).click();
    assert.equal(await frame.count(), 0);

    await page.goto(base + '/watch/tv/2734?season=1&episode=1');
    await page.getByRole('link', { name: /^2\./ }).click();
    await page.waitForURL('**/watch/tv/2734?season=1&episode=2');
    await checkAll('tv', 2734, 1, 2);
    await page.getByRole('link', { name: 'Season 2', exact: true }).click();
    await page.waitForURL('**/watch/tv/2734?season=2&episode=1');
    await page.getByRole('button', { name: 'Open STREAM 01', exact: true }).waitFor();
    assert.equal(await frame.count(), 0);
    assert.equal(await page.evaluate(() => Object.keys(localStorage)
      .some((key) => key.startsWith('flickadda:progress:'))), false);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);

    for (const path of ['/watch/tv/2734?season=999&episode=1', '/watch/tv/2734?season=1&episode=999', '/watch/tv/2734?season=1&season=2', '/watch/movie/99999999', '/api/player']) {
      assert.equal((await context.request.get(base + path)).status(), 404, path);
    }
    assert.deepEqual(pageErrors, []);
    await context.close();
    console.log(width + 'px: 11 movie and 11 TV embeds, reload, close, episode, season, invalid routes and no fake progress passed');
  }

  const ctx = await browser.newContext();
  await ctx.addInitScript(() => {
    sessionStorage.setItem('flickadda:profile-session:v1', '1');
    localStorage.setItem('flickadda:active-profile:v1', 'kid');
    localStorage.setItem('flickadda:profiles:v1', JSON.stringify([{
      id: 'kid', name: 'Kids test', avatarSeed: 'kid', avatarStyle: 'lorelei', isKids: true,
      preferences: { locale: 'en-US' },
    }]));
  });
  const page = await ctx.newPage();
  await page.goto(base + '/watch/movie/969681');
  await page.getByText('External players and their ads are not available in Kids profiles.').waitFor();
  assert.equal(await page.locator('main iframe').count(), 0);
  assert.equal(await page.getByRole('group', { name: 'Stream providers' }).count(), 0);
  console.log('Kids profile: external provider buttons and iframe absent');
  await ctx.close();
} finally {
  await browser.close();
}
