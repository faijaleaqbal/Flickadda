import assert from 'node:assert/strict';
import test from 'node:test';

import { checkBulkRecord, cleanProviderTitle, normalizeText } from './lib/bulk-checks.mjs';

const GOOD = {
  type: 'movie',
  id: 27205,
  title: 'Inception',
  year: 2010,
  rating: 8.8,
  poster: 'https://image.tmdb.org/t/p/w500/xlaY2zyzMfkhk0HSC5VUwzoZPU1.jpg',
  unavailable: false,
  seasonCount: 0,
  seasonNumbers: [],
  episodeSum: 0,
  totalEpisodes: 0,
};

const codes = (record) => checkBulkRecord(record).map((issue) => issue.check);

test('a clean provider record passes every bulk check', () => {
  assert.deepEqual(codes(GOOD), []);
});

test('provider suffixes are flagged but real titles ending in a year are not', () => {
  assert.ok(codes({ ...GOOD, title: 'Chefs Ahoy (TV Series 2026- )' }).includes('title_not_clean'));
  assert.ok(codes({ ...GOOD, title: 'Bluey (2018) (2018)' }).includes('title_not_clean'));
  assert.ok(codes({ ...GOOD, title: 'Coffer (Short 2014)' }).includes('title_not_clean'));
  // A trailing year that is part of the title is not a provider artefact.
  assert.ok(!codes({ ...GOOD, title: 'Dracula 2000' }).includes('title_not_clean'));
  assert.ok(!codes({ ...GOOD, title: 'Heavy Metal 2000' }).includes('title_not_clean'));
});

test('doubled spaces in a provider title are not treated as a suffix', () => {
  assert.ok(
    !codes({ ...GOOD, title: 'Michigan vs. Ohio State:  The Rivalry' }).includes('title_not_clean')
  );
});

test('year rules: missing and out-of-range years are flagged', () => {
  assert.ok(codes({ ...GOOD, year: 0 }).includes('year_missing'));
  assert.ok(codes({ ...GOOD, year: 1700 }).includes('year_not_sane'));
  assert.ok(codes({ ...GOOD, year: 3000 }).includes('year_not_sane'));
});

test('poster rules: missing, foreign-host and placeholder artwork are flagged', () => {
  assert.ok(codes({ ...GOOD, poster: null }).includes('poster_missing'));
  assert.ok(
    codes({ ...GOOD, poster: 'https://m.media-amazon.com/images/M/MV5B.jpg' }).includes(
      'poster_not_provider'
    )
  );
  assert.ok(
    codes({ ...GOOD, poster: 'https://image.tmdb.org/t/p/w500/placeholder.jpg' }).includes(
      'poster_placeholder'
    )
  );
});

test('rating rules: missing and out-of-range ratings are flagged', () => {
  assert.ok(codes({ ...GOOD, rating: null }).includes('rating_missing'));
  assert.ok(codes({ ...GOOD, rating: 0 }).includes('rating_missing'));
  assert.ok(codes({ ...GOOD, rating: 12 }).includes('rating_not_sane'));
});

test('tv season and episode totals must be internally consistent', () => {
  const show = {
    ...GOOD,
    type: 'tv',
    seasonCount: 2,
    seasonNumbers: [1, 2],
    episodeSum: 20,
    totalEpisodes: 20,
  };
  assert.deepEqual(codes(show), []);
  assert.ok(codes({ ...show, seasonNumbers: [1, 3] }).includes('tv_season_numbers_gap'));
  assert.ok(codes({ ...show, totalEpisodes: 25 }).includes('tv_episode_total_mismatch'));
  // A range that starts late is a different defect from an interior hole.
  assert.ok(
    codes({ ...show, seasonNumbers: [26, 27, 28] }).includes('tv_season_coverage_incomplete')
  );
});

test('an unavailable provider record is reported as unavailable', () => {
  const found = checkBulkRecord({ type: 'movie', id: 1, unavailable: true, reason: 'not found' });
  assert.equal(found.length, 1);
  assert.equal(found[0].check, 'provider_unavailable');
});

test('title cleaning keeps the whitespace of the original title', () => {
  assert.equal(cleanProviderTitle('Michigan vs. Ohio State:  The Rivalry'), 'Michigan vs. Ohio State:  The Rivalry');
  assert.equal(cleanProviderTitle('Chefs Ahoy (TV Series 2026- )'), 'Chefs Ahoy');
});

test('normalizeText folds punctuation and accents for comparison', () => {
  assert.equal(normalizeText('Grey’s Anatomy'), 'grey s anatomy');
});
