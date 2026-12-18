import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();

function relativeLuminance(hex) {
  const [r, g, b] = hex
    .replace('#', '')
    .match(/../g)
    .map((pair) => {
      const c = parseInt(pair, 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(fgHex, bgHex) {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test('buildRankedHomeRails deduplicates across hero, latest, and all 6 homepage rails while keeping 20 unique items per rail', async () => {
  const { HERO_SLIDES } = await import('../src/data/heroSlides.ts');
  const { loadRankedIndex } = await import('../src/lib/rankedIndexes.server.ts');
  const { buildRankedHomeRails } = await import('../src/lib/homeRankedRails.server.ts');
  const { titleKey } = await import('../src/lib/homeRails.ts');

  const reservedKeys = new Set(HERO_SLIDES.map((s) => `${s.type}:${s.id}`));
  const latestMovies = await loadRankedIndex('movie', 'latest');
  assert.ok(latestMovies && latestMovies.items.length > 6);
  let latestAdded = 0;
  for (const card of latestMovies.items) {
    if (card.type !== 'movie') continue;
    const key = `movie:${card.id}`;
    if (reservedKeys.has(key)) continue;
    reservedKeys.add(key);
    latestAdded += 1;
    if (latestAdded === 6) break;
  }
  assert.equal(latestAdded, 6);

  const { shelves } = await buildRankedHomeRails({ reservedKeys, dedupe: true });
  assert.equal(shelves.length, 6);

  const seenAcrossRails = new Set();
  for (const shelf of shelves) {
    assert.equal(shelf.items.length, 20, `${shelf.id} should backfill to 20 unique items`);
    for (const item of shelf.items) {
      const key = titleKey(item);
      assert.equal(reservedKeys.has(key), false, `${shelf.id} must not repeat reserved ${key}`);
      assert.equal(seenAcrossRails.has(key), false, `${shelf.id} repeated ${key} from earlier rail`);
      seenAcrossRails.add(key);
    }
  }

  const topMovies = shelves.find((s) => s.id === 'top-10');
  assert.ok(topMovies);
  assert.equal(topMovies.items[0].id, 278, 'Top rated movies preserves #1 Shawshank Redemption');
});

test('dedupeDisplayShelves strips cross-rail and reserved duplicates with ranked priority', async () => {
  const { dedupeDisplayShelves } = await import('../src/lib/homeRails.ts');
  const { getMediaItem } = await import('../src/data/catalog.ts');

  const m1 = getMediaItem('movie', 278);
  const m2 = getMediaItem('movie', 155);
  const m3 = getMediaItem('movie', 27205);
  assert.ok(m1 && m2 && m3);

  const shelves = [
    { id: 'trending-movies', title: 'Trending', moreLabel: 'All', moreHref: '/movies?sort=trending', items: [m1, m2] },
    { id: 'popular-movies', title: 'Popular', moreLabel: 'All', moreHref: '/movies?sort=popular', items: [m1, m2, m3] },
    { id: 'top-10', title: 'Top rated', moreLabel: 'All', moreHref: '/movies?sort=top', items: [m1, m3] },
  ];

  const deduped = dedupeDisplayShelves(shelves, new Set(['movie:27205']));
  assert.deepEqual(deduped.find((s) => s.id === 'top-10')?.items.map((i) => i.id), [278]);
  assert.deepEqual(deduped.find((s) => s.id === 'trending-movies')?.items.map((i) => i.id), [155]);
  assert.equal(deduped.find((s) => s.id === 'popular-movies'), undefined);
});

test('Homepage components maintain single H1 hierarchy, meaningful alt text, focus handling, and ambient fallbacks', async () => {
  const heroSrc = await readFile(join(ROOT, 'src/components/sites/nextmax/HeroCarousel.tsx'), 'utf8');
  const homeSrc = await readFile(join(ROOT, 'src/components/sites/nextmax/HomeCatalogue.tsx'), 'utf8');
  const posterCardSrc = await readFile(join(ROOT, 'src/components/sites/nextmax/PosterCard.tsx'), 'utf8');
  const gridCardSrc = await readFile(join(ROOT, 'src/components/sites/nextmax/PosterGridCard.tsx'), 'utf8');
  const mediaImgSrc = await readFile(join(ROOT, 'src/components/sites/nextmax/MediaImage.tsx'), 'utf8');
  const staticImgSrc = await readFile(join(ROOT, 'src/components/sites/nextmax/StaticMediaImage.tsx'), 'utf8');
  const deferredSrc = await readFile(join(ROOT, 'src/components/sites/nextmax/DeferredPicture.tsx'), 'utf8');

  assert.doesNotMatch(heroSrc, /<h1[\s>]/, 'HeroCarousel must not render <h1>');
  assert.match(heroSrc, /<p[\s\S]*className="home-hero-title"/);
  assert.match(heroSrc, /className="home-hero-title-link"/);
  assert.match(heroSrc, /--hero-ambient/);
  assert.match(heroSrc, /--slide-ambient/);
  assert.match(heroSrc, /alt=\{item\.title \? `\$\{item\.title\} poster` : 'Featured title poster'\}/);

  const h1Matches = homeSrc.match(/<h1[\s>]/g) ?? [];
  assert.equal(h1Matches.length, 1, 'HomeCatalogue must have exactly one <h1>');
  assert.match(homeSrc, /<h1 id="find-title">Explore movies and web series on MovieDekho<\/h1>/);
  const h1Idx = homeSrc.indexOf('<h1 id="find-title">');
  const firstH2Idx = homeSrc.indexOf('<h2');
  assert.ok(h1Idx > -1 && (firstH2Idx === -1 || h1Idx < firstH2Idx), '<h1> must appear before any <h2>');
  assert.match(homeSrc, /dedupeDisplayShelves/);

  assert.match(posterCardSrc, /alt=\{item\.title \? `\$\{item\.title\} poster` : 'Title poster'\}/);
  assert.match(gridCardSrc, /alt=\{item\.title \? `\$\{item\.title\} poster` : 'Title poster'\}/);
  assert.match(mediaImgSrc, /resolvedAlt/);
  assert.match(staticImgSrc, /resolvedAlt/);
  assert.match(deferredSrc, /resolvedAlt/);
});

test('globals.css enforces WCAG AA contrast, focus-visible rings, poster aspect ratios, and hero fallbacks', async () => {
  const css = await readFile(join(ROOT, 'src/app/globals.css'), 'utf8');

  const inkFaintMatch = css.match(/--ink-faint:\s*(#[0-9a-fA-F]{6})/);
  const groundMatch = css.match(/--ground:\s*(#[0-9a-fA-F]{6})/);
  const surface3Match = css.match(/--surface-3:\s*(#[0-9a-fA-F]{6})/);
  assert.ok(inkFaintMatch && groundMatch && surface3Match);

  assert.ok(contrastRatio(inkFaintMatch[1], groundMatch[1]) >= 4.5, '--ink-faint on --ground >= 4.5:1');
  assert.ok(contrastRatio(inkFaintMatch[1], surface3Match[1]) >= 4.5, '--ink-faint on --surface-3 >= 4.5:1');
  assert.ok(contrastRatio('#c4b5fd', groundMatch[1]) >= 4.5, 'eyebrow #c4b5fd on --ground >= 4.5:1');
  assert.ok(contrastRatio('#ffffff', '#7c3aed') >= 4.5, 'white on --accent >= 4.5:1');
  assert.ok(contrastRatio('#f5f3ff', '#4c1d95') >= 4.5, 'upcoming badge text >= 4.5:1');

  for (const selector of [
    ':focus-visible',
    '.hero-dot:focus-visible',
    '.hero-play:focus-visible',
    '.hero-more-info:focus-visible',
    '.home-hero-poster:focus-visible',
    '.home-hero-title-link:focus-visible',
    '.rail-arrow:focus-visible',
    '.watch-poster:focus-visible',
    '.watch-name-link:focus-visible',
    '.poster:focus-visible',
    '.poster-mylist-btn:focus-visible',
    '.home-discovery-link:focus-visible',
    '.sort-pill:focus-visible',
  ]) {
    assert.ok(css.includes(selector), `globals.css missing focus style for ${selector}`);
  }

  assert.match(css, /\.watch-poster\s*\{[^}]*aspect-ratio:\s*2\s*\/\s*3/s);
  assert.match(css, /\.poster-media\s*\{[^}]*aspect-ratio:\s*2\s*\/\s*3/s);
  assert.match(css, /\.home-hero-poster\s*\{[^}]*aspect-ratio:\s*2\s*\/\s*3/s);
  assert.match(css, /\.media-frame-poster\s*\{[^}]*aspect-ratio:\s*2\s*\/\s*3/s);
  assert.match(css, /\.media-frame\s*>\s*picture\s*\{[^}]*display:\s*block/s);
  assert.match(css, /var\(--slide-ambient/);
  assert.match(css, /\.availability-badge-card\s*\{[^}]*background:\s*rgba\(6,\s*7,\s*12,\s*0\.88\)/s);
});

test('Playwright live check verifies homepage H1, rail uniqueness, CLS, mobile layout, and slow-network hero resilience', async (t) => {
  const baseUrl = process.env.HOME_UX_BASE_URL?.trim();
  if (!baseUrl) {
    t.skip('Set HOME_UX_BASE_URL to run live browser layout/CLS/slow-network verification');
    return;
  }

  const { chromium } = await import('playwright');
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
  });
  t.after(() => browser.close());

  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();

  // Simulate slow network for backdrop/poster assets without breaking hero styling.
  await page.route('**/assets/media/**', async (route) => {
    await new Promise((r) => setTimeout(r, 300));
    await route.continue();
  });

  await page.addInitScript(() => {
    window.__cls = 0;
    window.__lcp = 0;
    try {
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (!entry.hadRecentInput) window.__cls += entry.value;
        }
      }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver((list) => {
        const entries = list.getEntries();
        const last = entries[entries.length - 1];
        if (last) window.__lcp = last.startTime;
      }).observe({ type: 'largest-contentful-paint', buffered: true });
    } catch {}
  });

  const res = await page.goto(baseUrl + '/', { waitUntil: 'load' });
  assert.equal(res?.status(), 200);
  await page.waitForTimeout(500);
  await page.locator('.hero-play').first().focus();

  const report = await page.evaluate(() => {
    const headings = [...document.querySelectorAll('h1, h2')].map((el) => ({
      tag: el.tagName,
      id: el.id || '',
      text: el.textContent?.trim() || '',
    }));
    const h1s = headings.filter((h) => h.tag === 'H1');
    const firstH2Idx = headings.findIndex((h) => h.tag === 'H2');
    const firstH1Idx = headings.findIndex((h) => h.tag === 'H1');

    const heroBox = document.querySelector('.home-hero')?.getBoundingClientRect();
    const heroBg = document.querySelector('.hero-slide') ? getComputedStyle(document.querySelector('.hero-slide')).backgroundImage : '';

    const posterRatioBad = [
      ...document.querySelectorAll('.home-hero-poster, .home-latest .poster-media, .watch-shelf .watch-poster'),
    ]
      .slice(0, 24)
      .filter((el) => {
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return false;
        return Math.abs(r.width * 1.5 - r.height) > 2;
      }).length;

    const focusedEl = document.activeElement;
    const focusOutlineStyle = focusedEl ? getComputedStyle(focusedEl).outlineStyle : 'none';

    const hrefs = [
      ...document.querySelectorAll('.home-hero .home-hero-poster, .home-latest a.poster, .watch-shelf a.watch-poster'),
    ]
      .map((el) => /^\/(movie|tv)\/(\d+)/.exec(el.getAttribute('href') || '')?.[0] || '')
      .filter(Boolean);

    const imgsMissingAlt = [...document.querySelectorAll('img')].filter(
      (img) => !img.hasAttribute('alt') || (!img.getAttribute('aria-hidden') && img.getAttribute('alt') === '')
    ).length;

    return {
      h1Count: h1s.length,
      h1Text: h1s[0]?.text || '',
      h1BeforeH2: firstH1Idx !== -1 && (firstH2Idx === -1 || firstH1Idx < firstH2Idx),
      overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
      heroHeight: heroBox?.height ?? 0,
      hasHeroAmbientBg: Boolean(heroBg && heroBg !== 'none'),
      posterRatioBad,
      focusOutlineStyle,
      totalCards: hrefs.length,
      uniqueCards: new Set(hrefs).size,
      imgsMissingAlt,
      cls: window.__cls ?? 0,
      lcpMs: Math.round(window.__lcp ?? 0),
    };
  });

  assert.equal(report.h1Count, 1, `Expected 1 H1, got ${report.h1Count}`);
  assert.match(report.h1Text, /MovieDekho/);
  assert.equal(report.h1BeforeH2, true, 'H1 must precede all H2s');
  assert.equal(report.overflow, false, 'Mobile 375px must not overflow horizontally');
  assert.ok(report.heroHeight > 250, `Hero height too small: ${report.heroHeight}`);
  assert.equal(report.hasHeroAmbientBg, true, 'Hero slide must have ambient gradient fallback');
  assert.equal(report.posterRatioBad, 0, 'All posters must reserve 2:3 aspect ratio');
  assert.notEqual(report.focusOutlineStyle, 'none', 'Focused hero CTA must show outline');
  assert.equal(report.uniqueCards, report.totalCards, 'All homepage cards must be unique across rails');
  assert.equal(report.imgsMissingAlt, 0, 'All non-decorative images must have meaningful alt text');
  assert.ok(report.cls < 0.1, `CLS should be < 0.1, got ${report.cls}`);
});
