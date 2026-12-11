import assert from 'node:assert/strict';
import test from 'node:test';
import { ALL_MEDIA_ITEMS, getCataloguePool, getKidsCatalogue, getMediaItem, getTitleDetail } from '../src/data/catalog.ts';
import { collectFilterOptions } from '../src/lib/catalogueFilters.ts';
import { normalizeLiveMovie } from '../src/lib/liveMovies.ts';
import { cleanProviderTitle, isCleanEnglishOverview, isValidProviderPoster } from '../src/lib/metadataSanitize.ts';
import { loadFullLibrary, resolveTitleDetail } from '../src/lib/movieCatalogue.server.ts';
import { searchCatalogue } from '../src/lib/search.ts';
import { executeSearch } from '../src/lib/searchServer.ts';

test('single source of truth: card and detail match on title, year, rating, and poster', async () => {
  const checks = [
    ['tv', 1396], // Breaking Bad
    ['tv', 12225], // Peppa Pig
    ['movie', 496243], // Parasite
    ['movie', 27205], // Inception
    ['movie', 360814], // Dangal
    ['tv', 82728], // Bluey
    ['tv', 47], // El Chavo del 8
    ['tv', 79352], // Sacred Games
    ['tv', 4057], // Criminal Minds
  ];
  for (const [type, id] of checks) {
    const card = getMediaItem(type, id);
    assert.ok(card, `Missing card for ${type}:${id}`);
    const detail = await resolveTitleDetail(type, id, true);
    assert.ok(detail, `Missing detail for ${type}:${id}`);
    assert.equal(detail.title, card.title, `Title mismatch for ${type}:${id}`);
    assert.equal(detail.year, card.year, `Year mismatch for ${type}:${id}`);
    assert.equal(detail.rating, card.rating, `Rating mismatch for ${type}:${id}`);
    assert.equal(detail.posterPath, card.posterPath, `Poster mismatch for ${type}:${id}`);
    assert.ok(isValidProviderPoster(detail.posterPath), `Non-provider poster for ${type}:${id}: ${detail.posterPath}`);
  }
});

test('no non-provider posters remain in ALL_MEDIA_ITEMS', () => {
  for (const item of ALL_MEDIA_ITEMS) {
    if (item.posterPath) {
      assert.ok(
        isValidProviderPoster(item.posterPath),
        `Invalid poster host on ${item.type}:${item.id} (${item.title}): ${item.posterPath}`
      );
    }
  }
});

test('title cleaning strips provider suffixes and duplicated years', () => {
  assert.deepEqual(cleanProviderTitle('Bluey (2018)', 2018), { title: 'Bluey', extractedYear: 2018 });
  assert.deepEqual(cleanProviderTitle('Chefs Ahoy (TV Series 2026– )'), { title: 'Chefs Ahoy', extractedYear: 2026 });
  assert.deepEqual(cleanProviderTitle('Wicked City (2022)', 2022), { title: 'Wicked City', extractedYear: 2022 });
  const live = normalizeLiveMovie({ tmdb_id: 82728, title: 'Bluey (2018)', year: 2018 }, 'tv');
  assert.equal(live?.title, 'Bluey');
  assert.equal(live?.year, 2018);
});

test('overview validator rejects Hinglish and mixed-language fragments', () => {
  assert.equal(
    isCleanEnglishOverview('Tanjiro and the Hashira face terrifying Upper Rank Hindi mein demons in a desperate fight.'),
    false
  );
  assert.equal(
    isCleanEnglishOverview('No synopsis has been recorded for this title yet.'),
    false
  );
  assert.equal(
    isCleanEnglishOverview('The Demon Slayer Corps plunges into Muzan Kibutsuji’s shifting Infinity Castle.'),
    true
  );
});

test('search correctness: Bluey, Peppa Pig, El Chavo, W*A*L*T*E*R, Toy Story', async () => {
  const bluey = searchCatalogue(ALL_MEDIA_ITEMS, 'Bluey');
  assert.equal(bluey.items[0]?.title, 'Bluey');
  assert.notEqual(bluey.didYouMean, 'Perfect Blue');

  const peppa = searchCatalogue(ALL_MEDIA_ITEMS, 'Peppa Pig');
  assert.equal(peppa.items[0]?.title, 'Peppa Pig');
  assert.notEqual(peppa.didYouMean, 'The Big Lebowski');

  const chavo = searchCatalogue(ALL_MEDIA_ITEMS, 'El Chavo del Ocho');
  assert.notEqual(chavo.didYouMean, 'Facing El Chapo');

  const walter = await executeSearch('W*A*L*T*E*R');
  assert.ok(walter.items.some((i) => i.title.includes('W*A*L*T*E*R')));

  const toy1 = await executeSearch('Toy Story');
  const toy2 = await executeSearch('Toy Story');
  assert.equal(toy1.items[0]?.title, 'Toy Story');
  assert.equal(toy1.total, toy2.total);
  assert.ok(toy1.total >= 1);
});

test('anime country filter excludes US and genre accuracy holds', () => {
  const animePool = getCataloguePool({ category: 'anime' });
  const options = collectFilterOptions(animePool);
  assert.equal(options.countryOptions.some((c) => c.code === 'US'), false);

  const spirited = getMediaItem('movie', 129);
  assert.ok(spirited && spirited.genres.length > 1 && spirited.genres.includes('Animation'));

  const yourName = getMediaItem('movie', 372058);
  assert.ok(yourName && yourName.genres.length > 1 && yourName.genres.includes('Animation'));

  const aot = getMediaItem('tv', 1429);
  assert.ok(aot && !aot.genres.includes('Horror'));
});

test('60-title sample audit across Movies, Shows, Anime, Kids, and Full Library', async () => {
  const movies = getCataloguePool({ category: 'movie' }).slice(0, 15);
  const shows = getCataloguePool({ category: 'tv' }).slice(0, 15);
  const anime = getCataloguePool({ category: 'anime' }).slice(0, 10);
  const kids = [...getKidsCatalogue().movies, ...getKidsCatalogue().shows].slice(0, 10);
  const deepLibrary = (await loadFullLibrary('movie', 25))?.items.slice(0, 10) ?? [];

  const sample = [...movies, ...shows, ...anime, ...kids, ...deepLibrary];
  assert.ok(sample.length >= 55);

  let matched = 0;
  let withCast = 0;
  let withRuntime = 0;
  let withOverview = 0;

  for (const card of sample) {
    const detail = await resolveTitleDetail(card.type, card.id, true);
    assert.ok(detail, `Missing detail for ${card.type}:${card.id}`);
    if (
      detail.title === card.title &&
      detail.year === card.year &&
      detail.rating === card.rating &&
      detail.posterPath === card.posterPath
    ) {
      matched++;
    }
    if (detail.cast.length > 0) withCast++;
    if (detail.runtime && detail.runtime > 0) withRuntime++;
    if (detail.overview && detail.overview.length > 0) withOverview++;
  }

  console.log(
    `60-title audit: matched=${matched}/${sample.length}, cast=${withCast}/${sample.length}, runtime=${withRuntime}/${sample.length}, overview=${withOverview}/${sample.length}`
  );
  assert.equal(matched, sample.length, 'Every sampled card must match detail 100%');
});
