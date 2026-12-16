import { TMDB_METRICS } from '../src/data/tmdbMetrics.generated.ts';
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_MEDIA_ITEMS,
  buildHomeShelves,
  getCataloguePage,
  getCataloguePool,
  getLibrarySummary,
  getMediaItem,
  getTitleDetail,
  HOME_SHELVES,
  searchCatalog,
  searchCatalogue,
} from '../src/data/catalog.ts';
import {
  isGeneralTv,
  matchesCategory,
} from '../src/lib/classification.ts';
import {
  getSearchSuggestionItems,
  searchCatalogue as searchCatalogueItems,
} from '../src/lib/search.ts';
import {
  formatReleaseDate,
  formatVoteCount,
  getCardDateLabel,
  getDisplayCertification,
  getDisplayRating,
  getDisplayRuntime,
  getLatestMediaLastModified,
  getReleaseLabel,
  getTitleLastModified,
  isUpcomingItem,
  parseLegalUpdatedAt,
  withCanonicalDisplayMetadata,
} from '../src/lib/titleAvailability.ts';
import { countryForItem, countryLabel } from '../src/lib/countries.ts';
import {
  collectFilterOptions,
  EMPTY_FILTERS,
  filterItems,
  isCataloguePublished,
  parseFilters,
} from '../src/lib/catalogueFilters.ts';
import { getUnifiedSeasons, resolveEpisodeRuntime } from '../src/data/catalogDetails.ts';
import { LEGAL_PAGES } from '../src/data/legal.ts';
import { normalizeLiveMovie } from '../src/lib/liveMovies.ts';
import {
  compareTopRated,
  rankTopRated,
  weightedRating,
} from '../src/lib/ranking.ts';
import { parseTitleSegment, slugifyTitle, titlePath } from '../src/lib/slug.ts';

test('every catalogue title is exactly one Movie or Show — no anime or kids category', () => {
  const summary = getLibrarySummary();
  assert.equal(summary.movies + summary.shows, summary.total);
  for (const item of ALL_MEDIA_ITEMS) {
    const matches = ['movie', 'tv'].filter((category) => matchesCategory(item, category));
    assert.equal(matches.length, 1, `${item.title} matched ${matches.join(', ') || 'no primary category'}`);
    assert.equal(matches[0], item.type, `${item.title} must match its media type`);
    // The retired sections must never match anything again.
    assert.equal(matchesCategory(item, 'anime'), false, `${item.title} must not match anime`);
    assert.equal(matchesCategory(item, 'kids'), false, `${item.title} must not match kids`);
  }
});

test('animated Japanese titles are ordinary Movies and Shows, not a separate category', () => {
  const demonSlayer = getMediaItem('movie', 635302);
  assert.ok(demonSlayer);
  assert.equal(matchesCategory(demonSlayer, 'movie'), true);
  assert.ok(getCataloguePool({ category: 'movie' }).some((item) => item.id === 635302));
  assert.equal(matchesCategory(demonSlayer, 'anime'), false);

  const frieren = getMediaItem('tv', 209867);
  assert.ok(frieren);
  assert.equal(matchesCategory(frieren, 'tv'), true);
  assert.ok(getCataloguePool({ category: 'tv' }).some((item) => item.id === 209867));
  assert.equal(matchesCategory(frieren, 'anime'), false);

  const toyStory = getMediaItem('movie', 862);
  assert.ok(toyStory);
  assert.equal(matchesCategory(toyStory, 'movie'), true);

  const bluey = getMediaItem('tv', 82728);
  assert.ok(bluey);
  assert.equal(matchesCategory(bluey, 'tv'), true);
});

test('library pagination reflects the full Movies and Shows counts', () => {
  const summary = getLibrarySummary();
  assert.ok(summary.movies > 60, `movies=${summary.movies}`);
  assert.ok(summary.shows > 120, `shows=${summary.shows}`);

  assert.ok(getCataloguePage({ category: 'movie' }).totalPages > 3);
  assert.ok(getCataloguePage({ category: 'tv' }).totalPages > 6);
});

test('search finds Inception and Dangal and reports totals', () => {
  assert.ok(searchCatalog('Inception').some((item) => item.title === 'Inception'));
  assert.ok(searchCatalog('Dangal').some((item) => item.title === 'Dangal'));

  const result = searchCatalogue('Inception');
  assert.ok(result.total >= 1);
  assert.equal(result.items[0].title, 'Inception');
});

test('Indian cinema languages have catalogue coverage', () => {
  const languages = new Set(
    ALL_MEDIA_ITEMS.filter((item) => item.type === 'movie').map((item) => item.originalLanguage)
  );
  for (const code of ['hi', 'ta', 'te', 'ml', 'kn', 'bn', 'mr', 'pa']) {
    assert.ok(languages.has(code), `missing Indian language coverage: ${code}`);
  }
});

test('Breaking Bad is Ended and carries verified episode metadata', () => {
  const show = getMediaItem('tv', 1396);
  assert.equal(show.status, 'Ended');

  const detail = getTitleDetail('tv', 1396);
  assert.ok(detail);
  assert.ok(detail.seasons.length >= 5);
  const episodes = detail.seasons.flatMap((season) => season.episodes);
  assert.equal(episodes[0].name, 'Pilot');
  assert.equal(episodes[0].airDate, '2008-01-20');
  assert.equal(episodes.length, 62);
  for (const episode of episodes) {
    assert.doesNotMatch(episode.name, /^(Episode|Chapter|Premiere)\s*\d*$/i);
    assert.doesNotMatch(episode.overview, /Episode \d+ of Season \d+/i);
  }
});

test('generated episode placeholders are gone from every title', () => {
  const suspicious = [];
  for (const item of ALL_MEDIA_ITEMS) {
    if (item.type !== 'tv') continue;
    const detail = getTitleDetail('tv', item.id);
    for (const season of detail?.seasons ?? []) {
      for (const episode of season.episodes) {
        if (/^(Episode|Chapter|Premiere)\s*\d*$/i.test(episode.name)) {
          suspicious.push(`${item.title}: ${episode.name}`);
        }
      }
    }
  }
  assert.deepEqual(suspicious, []);
});

test('home rails dedupe by media type and ID and reserve hero titles', () => {
  const heroKeys = new Set([
    'movie:1003596',
    'movie:1400940',
    'movie:1170608',
    'movie:1137888',
    'movie:1368337',
    'movie:791523',
  ]);
  const shelves = buildHomeShelves({ reservedKeys: heroKeys });
  const seen = new Map();
  for (const section of shelves) {
    for (const item of section.items) {
      const key = `${item.type}:${item.id}`;
      assert.equal(seen.has(key), false, `${key} repeated in ${section.id} and ${seen.get(key)}`);
      assert.equal(heroKeys.has(key), false, `${key} must stay in the hero only`);
      seen.set(key, section.id);
    }
  }

  const avengers = ALL_MEDIA_ITEMS.find((item) => item.title === 'Avengers: Doomsday');
  const odyssey = ALL_MEDIA_ITEMS.find((item) => item.title === 'The Odyssey');
  for (const title of [avengers, odyssey]) {
    assert.ok(title);
    const occurrences =
      (heroKeys.has(`${title.type}:${title.id}`) ? 1 : 0) +
      shelves.flatMap((section) => section.items).filter((item) => item.type === title.type && item.id === title.id).length;
    assert.ok(occurrences <= 1, `${title.title} appears ${occurrences} times on Home`);
  }
});

test('home rails carry only Movies and Shows, with no anime rail', () => {
  assert.equal(
    HOME_SHELVES.some((section) => section.id === 'anime'),
    false,
    'Home must not include an Anime rail'
  );

  for (const section of HOME_SHELVES) {
    if (/shows|on-the-air/.test(section.id)) {
      assert.ok(section.items.every(isGeneralTv), `${section.id} must contain only TV records`);
    } else {
      assert.ok(
        section.items.every((item) => item.type === 'movie'),
        `${section.id} must contain only movie records`
      );
    }
  }

  const demonSlayer = searchCatalogue('Demon Slayer', { type: 'movie' });
  assert.ok(demonSlayer.items.some((item) => item.id === 635302 && item.type === 'movie'));
});

test('Top Rated uses weighted votes, excludes upcoming titles and has stable tie-breakers', () => {
  const movies = ALL_MEDIA_ITEMS.filter((item) => matchesCategory(item, 'movie'));
  const top = rankTopRated(movies, 10);
  assert.ok(rankTopRated(movies, movies.length).some((item) => item.id === 27205), 'Inception should appear in Top Rated');
  assert.ok(top.every((item) => item.voteCount >= 3000 && item.rating >= 7));

  const obscure = { ...getMediaItem('movie', 278), rating: 9.9, voteCount: 5 };
  assert.ok(obscure);
  const shawshank = getMediaItem('movie', 278);
  assert.ok(shawshank);
  assert.ok(weightedRating(shawshank) > weightedRating(obscure));

  assert.ok(top.every((item) => !isUpcomingItem(item)));
  assert.deepEqual([...top].sort(compareTopRated), top);

  const shelf = HOME_SHELVES.find((section) => section.id === 'top-10');
  assert.ok(shelf);
  assert.equal(shelf.items.length, 10);
  assert.equal(shelf.items[0].title, top[0].title);
});

test('upcoming titles show no score while released titles keep real scores', () => {
  const upcoming = getMediaItem('movie', 1003596);
  assert.ok(upcoming);
  // Pin "today" before the release date so the assertion also holds on release day itself.
  const beforeRelease = new Date(Date.parse(`${upcoming.releaseDate}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
  assert.equal(isUpcomingItem(upcoming, beforeRelease), true);
  assert.equal(getDisplayRating(upcoming, beforeRelease), null);

  const released = getMediaItem('movie', 278);
  assert.ok(released);
  assert.equal(isUpcomingItem(released, '2026-12-16'), false);
  assert.equal(getDisplayRating(released, '2026-12-16'), released.rating);
});

test('a trailing year in the search box is a year filter, not part of the title', () => {
  const exact = searchCatalogue('Inception 2010');
  assert.ok(exact.items.some((item) => item.title === 'Inception' && item.year === 2010));
  assert.equal(exact.didYouMean, null);

  // A year with no matching release must not turn a real title into "No matches".
  const wrongYear = searchCatalogue('Inception 1999');
  assert.ok(wrongYear.items.some((item) => item.title === 'Inception'));

  const elChavo = searchCatalogue('El Chavo del 8 1973');
  assert.ok(elChavo.items.some((item) => item.id === 47));

  // A year-only query stays a normal text query.
  assert.doesNotThrow(() => searchCatalogue('2010'));
});

test('search supports fuzzy matches, autocomplete and did-you-mean', () => {
  const typo = searchCatalogue('Incepton');
  assert.ok(typo.items.some((item) => item.title === 'Inception'));
  assert.equal(typo.didYouMean, 'Inception');

  const suggestions = searchCatalogue('Incep');
  assert.ok(suggestions.suggestions.includes('Inception'));
  assert.equal(suggestions.didYouMean, null);
});

test('live listing rows do not invent overviews or eligibility flags', () => {
  const item = normalizeLiveMovie({ tmdb_id: '27205', title: 'Inception 2010', imdb_rating: '8.8' });
  assert.ok(item);
  assert.equal(item.overview, '');
  assert.equal(item.certification, '');
  assert.equal(item.voteCount, 0);
  assert.equal(getDisplayRating(item), 8.8);
});

test('Action is a subset of Movies and Portuguese is exposed by real data', () => {
  const movies = ALL_MEDIA_ITEMS.filter((item) => matchesCategory(item, 'movie'));
  const action = movies.filter((item) => item.genres.includes('Action'));
  assert.ok(action.length <= movies.length);
  assert.ok(movies.some((item) => item.originalLanguage === 'pt'));
  assert.equal(searchCatalogue('City of God').items[0]?.title, 'City of God');
});

test('autocomplete keeps exact multi-token matches focused', () => {
  const suggestions = getSearchSuggestionItems(ALL_MEDIA_ITEMS, 'Breaking Bad');
  assert.equal(suggestions[0]?.title, 'Breaking Bad');
  assert.equal(suggestions.some((item) => item.title.includes('Hunger Games')), false);
});

test('past-dated titles ignore stale UPCOMING status and follow dynamic release dates', () => {
  for (const id of [1560520, 980431, 312359]) {
    const item = getMediaItem(id === 312359 ? 'tv' : 'movie', id);
    assert.ok(item);

    // Before their release dates, they were upcoming with hidden scores.
    assert.equal(isUpcomingItem(item, '2026-03-01'), true);
    assert.equal(getDisplayRating(item, '2026-03-01'), null);
    assert.equal(getReleaseLabel(item, '2026-03-01'), 'Upcoming');
    assert.ok(getCardDateLabel(item, '2026-03-01').length > 0);

    // Once their release dates have passed (Dec 10, 2026), they are released.
    assert.equal(isUpcomingItem(item, '2026-12-10'), false);
    assert.equal(getReleaseLabel(item, '2026-12-10'), id === 312359 ? 'Returning' : 'Released');
    assert.equal(getDisplayRating(item, '2026-12-10'), item.rating);
  }

  const doomsday = getMediaItem('movie', 1003596);
  assert.ok(doomsday);
  assert.equal(isUpcomingItem(doomsday, '2026-12-10'), true);
  assert.equal(isUpcomingItem(doomsday, '2026-12-20'), false);
  assert.equal(formatReleaseDate('2026-08-25'), 'Aug 25, 2026');
});

test('country filters include US, UK, and all catalogue countries with accurate counts for Movies and Shows', () => {
  for (const category of ['movie', 'tv']) {
    const pool = ALL_MEDIA_ITEMS.filter((item) => matchesCategory(item, category));
    const options = collectFilterOptions(pool);
    assert.equal(options.hasCountryData, true);
    assert.ok(options.countries.includes('US'), `${category} must include US`);
    assert.ok(options.countries.includes('GB'), `${category} must include GB (UK)`);
    assert.equal(countryLabel('US'), 'United States');
    assert.equal(countryLabel('GB'), 'United Kingdom');

    // Sorted by count descending, then label ascending
    for (let i = 1; i < options.countryOptions.length; i++) {
      const prev = options.countryOptions[i - 1];
      const curr = options.countryOptions[i];
      assert.ok(
        prev.count > curr.count ||
          (prev.count === curr.count && prev.label.localeCompare(curr.label) <= 0),
        `country options out of order: ${prev.code} (${prev.count}) before ${curr.code} (${curr.count})`
      );
    }

    for (const { code, count } of options.countryOptions) {
      const filtered = filterItems(pool, { ...EMPTY_FILTERS, country: code });
      assert.equal(filtered.length, count, `${category} country=${code} count mismatch`);
      assert.ok(filtered.every((item) => countryForItem(item) === code));
    }
  }
});

test('Top Rated TV rail follows deterministic weighted ranking and preserves library counts', () => {
  const summary = getLibrarySummary();
  assert.ok(summary.movies >= 180, `movies=${summary.movies}`);
  const movies = ALL_MEDIA_ITEMS.filter((item) => matchesCategory(item, 'movie'));
  assert.ok(movies.filter((item) => item.genres.includes('Action')).length >= 50);

  const shows = ALL_MEDIA_ITEMS.filter((item) => matchesCategory(item, 'tv'));
  const expectedTopTv = rankTopRated(shows, 20);
  const tvShelf = HOME_SHELVES.find((section) => section.id === 'top-rated-shows');
  assert.ok(tvShelf);
  assert.equal(tvShelf.items.length, 20);
  assert.deepEqual(
    tvShelf.items.map((item) => item.id),
    expectedTopTv.map((item) => item.id)
  );
  assert.deepEqual([...tvShelf.items].sort(compareTopRated), tvShelf.items);
});

test('Breaking Bad episode runtime, Inception vote formatting, and sitemap lastModified dates are polished', () => {
  const breakingBad = getTitleDetail('tv', 1396);
  assert.ok(breakingBad);
  assert.equal(breakingBad.runtime, 47);
  const unifiedSeasons = getUnifiedSeasons(breakingBad);
  assert.equal(unifiedSeasons[0].episodes[0].runtime, 58);
  for (const season of unifiedSeasons) {
    for (const episode of season.episodes) {
      assert.equal(resolveEpisodeRuntime(breakingBad, episode), episode.runtime);
      assert.equal(resolveEpisodeRuntime(breakingBad, { ...episode, runtime: null }), null);
    }
  }

  const inception = getMediaItem('movie', 27205);
  assert.ok(inception);
  assert.equal(inception.voteCount, TMDB_METRICS['movie:27205'].voteCount);
  assert.equal(formatVoteCount(2900000), '2.9M votes');
  assert.equal(formatVoteCount(15800), '15,800 votes');
  assert.equal(formatVoteCount(1), '1 vote');
  assert.equal(formatVoteCount(0), '');

  const todayIso = '2026-12-10';
  const todayDate = new Date(`${todayIso}T00:00:00.000Z`);
  const distinctTimestamps = new Set(
    ALL_MEDIA_ITEMS.map((item) => getTitleLastModified(item, todayIso, todayDate).toISOString())
  );
  assert.ok(distinctTimestamps.size > 20, `expected varied lastModified dates, got ${distinctTimestamps.size}`);
  assert.equal(getTitleLastModified(inception, todayIso, todayDate).toISOString().slice(0, 10), '2010-07-16');

  const doomsday = getMediaItem('movie', 1003596);
  assert.ok(doomsday);
  assert.equal(getTitleLastModified(doomsday, todayIso, todayDate).toISOString().slice(0, 10), todayIso);
  assert.equal(
    parseLegalUpdatedAt(LEGAL_PAGES.privacy.updatedAt, todayDate).toISOString().slice(0, 10),
    '2026-12-01'
  );
  assert.ok(
    getLatestMediaLastModified(ALL_MEDIA_ITEMS, todayIso, todayDate, todayDate) <= todayDate
  );
});

test('readable slugs build canonical detail paths and parse back', () => {
  assert.equal(slugifyTitle('Naruto Shippūden'), 'naruto-shippuden');
  assert.equal(slugifyTitle('Hansel & Gretel\u2019s Halloween'), 'hansel-and-gretels-halloween');
  assert.equal(titlePath('movie', 27205, 'Inception'), '/movie/27205-inception');
  assert.equal(titlePath('tv', 1396, 'Breaking Bad'), '/tv/1396-breaking-bad');

  const parsed = parseTitleSegment('27205-inception');
  assert.deepEqual(parsed, { id: 27205, slug: 'inception', isCanonical: true });
  assert.equal(parseTitleSegment('27205').isCanonical, false);
  assert.equal(parseTitleSegment('not-a-title'), null);
});

test('exact title and exact alias matches always rank above fuzzy and popularity matches', () => {
  const chavoResult = searchCatalogue('El Chavo del Ocho');
  assert.ok(chavoResult.items.length >= 1);
  assert.equal(chavoResult.items[0].id, 47);
  assert.equal(chavoResult.items[0].title, 'El Chavo del 8');
  const chapoIndex = chavoResult.items.findIndex((item) => item.title === 'Facing El Chapo');
  assert.ok(chapoIndex === -1 || chapoIndex > 0, 'Facing El Chapo must not outrank El Chavo del 8');

  const exactNumeral = searchCatalogue('El Chavo del 8');
  assert.equal(exactNumeral.items[0]?.id, 47);

  // Even when a substring/fuzzy item has higher popularity, exact title wins.
  const synthetic = [
    { ...getMediaItem('movie', 27205), id: 9001, title: 'Facing El Chapo', popularity: 999999 },
    { ...getMediaItem('tv', 47), id: 47, title: 'El Chavo del 8', popularity: 1 },
    { ...getMediaItem('movie', 27205), id: 9002, title: 'Inception Revisited', popularity: 999999 },
    { ...getMediaItem('movie', 27205), id: 27205, title: 'Inception', popularity: 1 },
  ];
  const syntheticAlias = searchCatalogueItems(synthetic, 'El Chavo del Ocho');
  assert.equal(syntheticAlias.items[0]?.id, 47);
  const syntheticExact = searchCatalogueItems(synthetic, 'Inception');
  assert.equal(syntheticExact.items[0]?.id, 27205);
});

test('upcoming titles strip runtime, certification, and rating consistently', () => {
  const doomsday = getMediaItem('movie', 1003596);
  assert.ok(doomsday);
  const today = '2026-12-10';
  assert.equal(isUpcomingItem(doomsday, today), true);
  assert.equal(getDisplayCertification(doomsday, today), '');
  assert.equal(getDisplayRuntime(doomsday, today), null);
  const canonical = withCanonicalDisplayMetadata(doomsday, today);
  assert.equal(canonical.certification, '');
  assert.equal(canonical.runtime, null);
  assert.equal(canonical.rating, null);
  assert.equal(canonical.voteCount, 0);
});

test('unenriched shells are rejected from publication and 1920s/1940s decades filter cleanly', () => {
  const releasedShell = {
    ...getMediaItem('movie', 27205),
    id: 999001,
    title: 'Shell Film',
    posterPath: null,
    rating: null,
    year: 2024,
  };
  assert.equal(isCataloguePublished(releasedShell), false);

  const sparseReviewed = {
    ...getMediaItem('movie', 27205),
    id: 1874449,
    imdbId: 'tt45579087',
    title: 'Sketch',
    overview: '',
    runtime: null,
    genres: [],
  };
  assert.equal(isCataloguePublished(sparseReviewed), false);

  const fortiesFilm = {
    ...getMediaItem('movie', 27205),
    id: 999002,
    title: '1940s Classic Fixture',
    year: 1942,
    releaseDate: '1942-11-26',
  };
  const baseMovies = ALL_MEDIA_ITEMS.filter((item) => matchesCategory(item, 'movie'));
  const hasMetropolis = baseMovies.some((item) => item.year >= 1920 && item.year <= 1929 && isCataloguePublished(item));
  const metropolisFixture = {
    ...getMediaItem('movie', 27205),
    id: 999003,
    title: 'Metropolis',
    year: 1927,
    releaseDate: '1927-01-10',
  };
  const pool = [...baseMovies, ...(hasMetropolis ? [] : [metropolisFixture]), fortiesFilm];
  const options = collectFilterOptions(pool);
  assert.ok(options.decades.includes('1920'));
  assert.ok(options.decades.includes('1940'));

  const filtered1920s = filterItems(pool, parseFilters({ decade: '1920s' }));
  assert.ok(filtered1920s.some((item) => item.title === 'Metropolis'));
  const filtered1940s = filterItems(pool, parseFilters({ decade: '1940s' }));
  assert.ok(filtered1940s.some((item) => item.title === '1940s Classic Fixture'));
});

test('family and Japanese titles stay in Movies and Shows after the Kids/Anime removal', () => {
  for (const title of ['Bluey', 'Toy Story', 'Coco', 'Doraemon']) {
    const item = ALL_MEDIA_ITEMS.find((entry) => entry.title === title);
    assert.ok(item, `${title} must stay in the catalogue`);
    assert.equal(matchesCategory(item, item.type), true, `${title} must stay in ${item.type}`);
    assert.equal(matchesCategory(item, 'kids'), false, `${title} must not match a Kids category`);
  }
  const bluey = ALL_MEDIA_ITEMS.find((item) => item.title === 'Bluey');
  assert.equal(matchesCategory(bluey, 'tv'), true);
  const toyStory = ALL_MEDIA_ITEMS.find((item) => item.title === 'Toy Story');
  assert.equal(matchesCategory(toyStory, 'movie'), true);

  const doraemon = ALL_MEDIA_ITEMS.find((item) => item.id === 65733);
  assert.ok(doraemon);
  assert.equal(matchesCategory(doraemon, 'tv'), true);
  assert.equal(matchesCategory(doraemon, 'anime'), false);
});

test('retired anime and kids search filters fall back to all titles', async () => {
  // parseSearchType is what turns a stale ?type=anime link into a usable filter.
  const { parseSearchType } = await import('../src/lib/searchQuery.ts');
  assert.equal(parseSearchType('anime'), 'all');
  assert.equal(parseSearchType('kids'), 'all');
  assert.equal(parseSearchType('movie'), 'movie');
  assert.equal(parseSearchType('tv'), 'tv');

  // A stale Kids search must not silently return the whole catalogue.
  assert.equal(searchCatalogue('WWE Raw', { type: 'kids' }).total, 0);
  assert.equal(searchCatalogue('WWE Raw', { type: 'anime' }).total, 0);
});
