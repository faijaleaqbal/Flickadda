import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ALL_MEDIA_ITEMS,
  buildHomeShelves,
  getCataloguePage,
  getKidsCatalogue,
  getLibrarySummary,
  getMediaItem,
  getTitleDetail,
  HOME_SHELVES,
  searchCatalog,
  searchCatalogue,
} from '../src/data/catalog.ts';
import {
  isAnimeItem,
  isGeneralTv,
  isKidsEligible,
  matchesCategory,
} from '../src/lib/classification.ts';
import { getSearchSuggestionItems } from '../src/lib/search.ts';
import { getCardDateLabel } from '../src/lib/titleAvailability.ts';
import { normalizeLiveMovie } from '../src/lib/liveMovies.ts';
import {
  compareTopRated,
  rankTopRated,
  weightedRating,
} from '../src/lib/ranking.ts';
import { parseTitleSegment, slugifyTitle, titlePath } from '../src/lib/slug.ts';
import { getDisplayRating, isUpcomingItem } from '../src/lib/titleAvailability.ts';

const KIDS_BLOCKED = ['WWE Raw', 'Coronation Street', 'EastEnders', 'Jeopardy!', 'Naruto Shippūden'];

test('Kids default-denies the blocked titles even when their certification is TV-PG/TV-G', () => {
  const kids = getKidsCatalogue();
  const keys = new Set([...kids.movies, ...kids.shows].map(({ type, id }) => `${type}:${id}`));
  for (const title of KIDS_BLOCKED) {
    const item = ALL_MEDIA_ITEMS.find((entry) => entry.title === title);
    assert.ok(item, `${title} should exist in the catalogue fixture`);
    assert.equal(item.isKids, false, `${title} must not be flagged as Kids`);
    assert.equal(isKidsEligible(item), false, `${title} must fail the Kids allowlist`);
    assert.equal(keys.has(`${item.type}:${item.id}`), false, `${title} must not be listed in Kids`);
  }
});

test('Kids defaults to deny for unrated, non-allowlisted and genre-blocked titles', () => {
  const inception = getMediaItem('movie', 27205);
  assert.ok(inception);
  assert.equal(inception.certification, '');
  assert.equal(isKidsEligible(inception), false);

  const unlistedFamilyShow = ALL_MEDIA_ITEMS.find((item) => item.title === 'Pride and Prejudice');
  assert.ok(unlistedFamilyShow);
  assert.equal(isKidsEligible(unlistedFamilyShow), false);

  const soap = ALL_MEDIA_ITEMS.find((item) => item.title === 'Coronation Street');
  assert.ok(soap);
  assert.equal(isKidsEligible(soap), false);
});

test('library pagination is no longer capped at Movies 3, Shows 6 or Anime 2 pages', () => {
  const summary = getLibrarySummary();
  assert.ok(summary.movies > 60, `movies=${summary.movies}`);
  assert.ok(summary.shows > 120, `shows=${summary.shows}`);
  assert.ok(summary.anime > 40, `anime=${summary.anime}`);

  assert.ok(getCataloguePage({ category: 'movie' }).totalPages > 3);
  assert.ok(getCataloguePage({ category: 'tv' }).totalPages > 6);
  assert.ok(getCataloguePage({ category: 'anime' }).totalPages > 2);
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

test('anime never leaks into general TV rails and anime films classify into Anime', () => {
  for (const item of ALL_MEDIA_ITEMS) {
    if (matchesCategory(item, 'tv')) {
      assert.equal(isAnimeItem(item), false, `${item.title} leaked into TV`);
      assert.equal(isGeneralTv(item), true);
    }
    if (isAnimeItem(item)) {
      assert.equal(matchesCategory(item, 'anime'), true);
    }
  }

  const animeFilm = getMediaItem('movie', 1311031);
  assert.ok(animeFilm);
  assert.equal(isAnimeItem(animeFilm), true);
  assert.equal(matchesCategory(animeFilm, 'anime'), true);
  assert.equal(matchesCategory(animeFilm, 'movie'), false);

  const animePage = searchCatalogue('Demon Slayer', { type: 'anime' });
  assert.ok(animePage.items.some((item) => item.id === 1311031));

  const generalTvRail = HOME_SHELVES.filter((section) =>
    /shows|on-the-air/.test(section.id)
  ).flatMap((section) => section.items);
  assert.equal(generalTvRail.some((item) => isAnimeItem(item)), false);
});

test('Top Rated uses weighted votes, excludes upcoming titles and has stable tie-breakers', () => {
  const movies = ALL_MEDIA_ITEMS.filter((item) => matchesCategory(item, 'movie'));
  const top = rankTopRated(movies, 10);
  assert.ok(top.some((item) => item.id === 27205), 'Inception should appear in Top Rated');

  const obscure = getMediaItem('movie', 1384402);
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
  assert.equal(isUpcomingItem(upcoming), true);
  assert.equal(getDisplayRating(upcoming), null);

  const released = getMediaItem('movie', 278);
  assert.ok(released);
  assert.equal(isUpcomingItem(released), false);
  assert.equal(getDisplayRating(released), released.rating);
});

test('search supports fuzzy matches, autocomplete and did-you-mean', () => {
  const typo = searchCatalogue('Incepton');
  assert.ok(typo.items.some((item) => item.title === 'Inception'));
  assert.equal(typo.didYouMean, 'Inception');

  const suggestions = searchCatalogue('Incep');
  assert.ok(suggestions.suggestions.includes('Inception'));
  assert.equal(suggestions.didYouMean, null);
});

test('live listing rows do not invent overviews or Kids eligibility', () => {
  const item = normalizeLiveMovie({ tmdb_id: '27205', title: 'Inception 2010', imdb_rating: '8.8' });
  assert.ok(item);
  assert.equal(item.overview, '');
  assert.equal(item.certification, '');
  assert.equal(item.isKids, false);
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

test('audited upcoming titles show no score and expose a release date', () => {
  for (const id of [1378881, 923667, 279901]) {
    const item = getMediaItem(id === 279901 ? 'tv' : 'movie', id);
    assert.ok(item);
    assert.equal(isUpcomingItem(item), true);
    assert.equal(getDisplayRating(item), null);
    assert.ok(getCardDateLabel(item).length > 0);
  }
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
