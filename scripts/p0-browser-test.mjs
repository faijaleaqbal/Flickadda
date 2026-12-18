import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:3096';
const browser = await chromium.launch({ headless: true, channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome' });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(35_000);
  let requests = 0;
  let hanging;
  let started;
  let firstRequest;
  const searchRequested = new Promise(resolve => { firstRequest = resolve; });
  await page.route('**/api/search?**', async route => {
    requests += 1;
    if (requests === 1) {
      hanging = route;
      started = Date.now();
      firstRequest();
      return;
    }
    await route.continue();
  });
  await page.goto(base + '/search?q=Inception&type=all', { waitUntil: 'domcontentloaded' });
  await page.getByText('Searching the catalogue.', { exact: true }).waitFor();
  await Promise.race([searchRequested, page.waitForTimeout(30_000).then(() => { throw new Error('Search did not start'); })]);
  await page.getByText('Search could not load', { exact: true }).waitFor({ timeout: 10_500 });
  assert.ok(Date.now() - started <= 10_500);
  assert.match(await page.title(), /Search.*MovieDekho/);
  await hanging?.abort().catch(() => {});
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await page.locator('.grid').getByText('Inception', { exact: true }).first().waitFor();
  assert.ok(requests >= 2);

  await page.unroute('**/api/search?**');
  await page.goto(base + '/search?q=zzzxqvwxz-no-title-zzzz&type=all', { waitUntil: 'domcontentloaded' });
  await page.getByText(/No titles matched/).waitFor();

  await page.route('**/api/title/**', route => {
    const id = Number(new URL(route.request().url()).pathname.split('/').pop());
    return route.fulfill({ json: { id, title: 'Partial title', status: {}, releaseDate: 42, genres: {}, cast: [null], recommendations: [null] } });
  });
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle');
  await page.locator('.hero-more-info:not(.hero-like)[tabindex="0"]').click();
  await page.getByRole('dialog', { name: 'Partial title' }).waitFor();
  assert.equal(await page.getByText('Something went wrong', { exact: true }).count(), 0);
  await page.getByRole('button', { name: 'Close modal' }).click();
  await page.unroute('**/api/title/**');
  const guestStatus = await page.evaluate(async () => (await fetch('/api/auth/guest', {
    method: 'POST', headers: { 'X-MovieDekho-Login': '1' },
  })).status);
  assert.equal(guestStatus, 200);
  const detail = await page.goto(base + '/movie/27205-inception', { waitUntil: 'domcontentloaded' });
  assert.ok(!detail.headers()['content-security-policy'].includes('nxsha.space'));
  await page.waitForLoadState('networkidle');
  const watchDocument = page.waitForResponse(response => response.request().isNavigationRequest() && new URL(response.url()).pathname.startsWith('/watch/'));
  await page.locator('a.hero-play[href^="/watch/"]').first().click();
  const watch = await watchDocument;
  assert.ok(watch.headers()['content-security-policy'].includes('nxsha.space'));
  await page.getByRole('button', { name: 'Play', exact: true }).waitFor();
  assert.equal(await page.locator('iframe').count(), 0);
  // Stub provider content, so this test verifies the CSP and click gate without streaming.
  for (const host of ['nxsha.space', 'nhdapi.com', 'vidsrc.sh']) {
    await page.route('https://' + host + '/**', route => route.fulfill({ body: '<html>Player fixture</html>', contentType: 'text/html' }));
  }
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await page.locator('iframe').waitFor();
  console.log('PASS: hung search, retry, normal and empty results, malformed featured modal, watch CSP and Play gate');
} finally {
  await browser.close();
}
