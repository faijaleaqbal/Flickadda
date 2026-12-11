import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ALLOWED_SHOW_STATUSES,
  CHECK_LABELS,
  CHECK_SEVERITY,
  checkTitle,
  classifySeedPoster,
  detectScripts,
  isProviderPoster,
  ratingsDisagree,
} from './lib/metadata-checks.mjs';
import {
  fillMissingMetadata,
  getIngestionGateFailures,
  isEncyclopedicOverview,
  passesIngestionGate,
} from './enrich-catalog.mjs';
import { resolveProviderEpisodeRuntimes } from './ingest-catalog.mjs';

const BASE_RECORD = {
  key: 'movie:1',
  type: 'movie',
  id: 1,
  title: 'Sample Film',
  year: 2020,
  releaseDate: '2020-05-01',
  tier: 'curated',
  status: 'Released',
  isUpcoming: false,
  rating: 7.5,
  voteCount: 1200,
  runtime: 120,
  genres: ['Drama'],
  language: 'en',
  country: 'US',
  overview: 'A tense thriller follows two investigators as they unravel a conspiracy across a quiet coastal town.',
  posterPath: 'https://image.tmdb.org/t/p/w500/abc123.jpg',
  seedPoster: 'https://image.tmdb.org/t/p/w500/abc123.jpg',
  seedPosterKind: 'provider',
  posterSharedWith: 1,
  castCount: 3,
  directorCount: 1,
  creatorCount: 0,
  seedRating: 7.5,
  cardRating: 7.5,
  detailRating: 7.5,
  providerRating: 7.5,
  seedStatus: 'Released',
  declaredSeasons: 0,
  declaredEpisodes: 0,
  seasons: [],
  runtimeVerified: false,
  duplicateProviderIds: 1,
  duplicateTitleYears: [],
  sequelMisfiledAs: null,
  sequelBaseTitle: null,
  maxYear: 2028,
};

function record(overrides = {}) {
  return { ...BASE_RECORD, ...overrides };
}

function codes(rec) {
  return checkTitle(rec).map((failure) => failure.check);
}

test('a complete, consistent record passes every check', () => {
  assert.deepEqual(codes(record()), []);
});

test('every check id has a label and a severity', () => {
  for (const [check, label] of Object.entries(CHECK_LABELS)) {
    assert.equal(typeof label, 'string');
    assert.ok(label.length > 0, `${check} needs a label`);
    assert.ok(
      CHECK_SEVERITY[check] === 'error' || CHECK_SEVERITY[check] === 'coverage',
      `${check} needs a severity`
    );
  }
});

test('title hygiene: missing, provider suffixes and duplicated years are flagged', () => {
  assert.ok(codes(record({ title: '' })).includes('title_missing'));
  assert.ok(
    codes(record({ title: 'Chefs Ahoy (TV Series 2026– )' })).includes('title_not_clean')
  );
  assert.ok(codes(record({ title: 'Bluey (2018) (2018)' })).includes('title_not_clean'));
  assert.ok(!codes(record({ title: 'Bluey' })).includes('title_not_clean'));
});

test('year hygiene: missing, out of range and release-date mismatch are flagged', () => {
  assert.ok(codes(record({ year: 0 })).includes('year_missing'));
  assert.ok(codes(record({ year: 1700 })).includes('year_not_sane'));
  assert.ok(
    codes(record({ releaseDate: '2019-05-01' })).includes('year_release_mismatch')
  );
});

test('poster rules: missing, non-provider and placeholder artwork are flagged', () => {
  assert.ok(codes(record({ posterPath: null })).includes('poster_missing'));
  assert.ok(
    codes(record({ posterPath: 'https://example.com/poster.jpg' })).includes('poster_not_provider')
  );
  assert.ok(
    codes(record({ posterPath: '/assets/media/posters/placeholder.jpg' })).includes('poster_placeholder')
  );
  assert.ok(
    codes(record({ posterSharedWith: 6 })).includes('poster_placeholder')
  );
  assert.ok(
    codes(record({ seedPosterKind: 'foreign' })).includes('poster_seed_foreign_artwork')
  );
});

test('the Parasite card poster is caught as non-provider seed artwork', () => {
  const parasite = record({
    key: 'movie:496243',
    id: 496243,
    title: 'Parasite',
    year: 2019,
    seedPoster:
      'https://upload.wikimedia.org/wikipedia/commons/0/0a/Cymothoa_exigua_parassita_Lithognathus_mormyrus.JPG',
    seedPosterKind: classifySeedPoster(
      'https://upload.wikimedia.org/wikipedia/commons/0/0a/Cymothoa_exigua_parassita_Lithognathus_mormyrus.JPG'
    ),
  });
  assert.equal(classifySeedPoster(parasite.seedPoster), 'foreign');
  assert.ok(codes(parasite).includes('poster_seed_foreign_artwork'));
});

test('rating rules: released titles need a rating and votes, upcoming titles need neither', () => {
  assert.ok(codes(record({ rating: null })).includes('rating_missing'));
  assert.ok(codes(record({ voteCount: 0 })).includes('vote_count_missing'));
  assert.ok(
    codes(record({ isUpcoming: true, rating: 8.1, status: 'Upcoming' })).includes(
      'rating_present_for_upcoming'
    )
  );
});

test('card and detail rating values must agree (Breaking Bad 9.0 vs 9.5 is caught)', () => {
  const breakingBad = record({
    key: 'tv:1396',
    type: 'tv',
    id: 1396,
    title: 'Breaking Bad',
    year: 2008,
    status: 'Ended',
    seedRating: 9,
    cardRating: 9.5,
    detailRating: 9.5,
    providerRating: 9.5,
  });
  const found = checkTitle(breakingBad).find((f) => f.check === 'rating_card_detail_mismatch');
  assert.ok(found, 'Breaking Bad rating divergence must be reported');
  assert.match(found.detail, /9/);
});

test('card and detail rating values must agree (Peppa Pig 7.3 vs 6.2 is caught)', () => {
  const peppa = record({
    key: 'tv:12225',
    type: 'tv',
    id: 12225,
    title: 'Peppa Pig',
    year: 2004,
    status: 'Returning',
    seedRating: 7.3,
    cardRating: 6.2,
    detailRating: 6.2,
    providerRating: 6.2,
  });
  const found = checkTitle(peppa).find((f) => f.check === 'rating_card_detail_mismatch');
  assert.ok(found, 'Peppa Pig rating divergence must be reported');
});

test('rating noise below the tolerance is not reported', () => {
  assert.equal(ratingsDisagree(7.5, 7.5), false);
  assert.equal(ratingsDisagree(7.5, 7.6), false);
  assert.equal(ratingsDisagree(9.0, 9.5), true);
  assert.equal(ratingsDisagree(7.3, 6.2), true);
});

test('a released title must not be marked Upcoming', () => {
  assert.ok(
    codes(record({ status: 'Upcoming', releaseDate: '2020-05-01' })).includes(
      'status_past_but_upcoming'
    )
  );
  assert.ok(!codes(record({ status: 'Released' })).includes('status_past_but_upcoming'));
});

test('overview rules: missing, mixed-script and wrong-entity overviews are flagged', () => {
  assert.ok(codes(record({ overview: '' })).includes('overview_missing'));
  assert.ok(
    codes(record({ overview: 'Walter and his family face trouble in Hindi mein demons at the house.' })).includes(
      'overview_not_single_language'
    )
  );
  assert.ok(
    codes(record({ overview: 'No synopsis has been recorded for this title yet.' })).includes(
      'overview_not_single_language'
    )
  );
  assert.ok(
    codes(record({
      overview:
        'Parasitism is a close relationship between species, where one organism, the parasite, lives on or inside another organism.',
    })).includes('overview_corrupt_entity')
  );
});

test('single-language detection reports the scripts it found', () => {
  assert.deepEqual(detectScripts('plain english text'), ['latin']);
  assert.ok(detectScripts('hello नमस्ते world').length > 1);
});

test('coverage gaps are reported as coverage severity, not errors', () => {
  const found = checkTitle(record({ runtime: null, genres: [], castCount: 0, directorCount: 0 }));
  const coverage = found.filter((f) => f.severity === 'coverage').map((f) => f.check);
  assert.ok(coverage.includes('runtime_missing'));
  assert.ok(coverage.includes('genres_missing'));
  assert.ok(coverage.includes('cast_missing'));
  assert.ok(coverage.includes('director_missing'));
});

test('show status must be Ended, Returning or In Production', () => {
  for (const status of ALLOWED_SHOW_STATUSES) {
    const rec = record({ type: 'tv', status, seedStatus: status, castCount: 1, creatorCount: 1 });
    assert.ok(!codes(rec).includes('show_status_invalid'), `${status} must be allowed`);
  }
  for (const status of ['Catalogue listing', 'Released']) {
    const rec = record({ type: 'tv', status, seedStatus: status });
    assert.ok(codes(rec).includes('show_status_forbidden'), `${status} must be forbidden`);
  }
  assert.ok(
    codes(record({ type: 'tv', status: 'To Be Determined', seedStatus: 'To Be Determined' })).includes(
      'show_status_invalid'
    )
  );
});

test('season and episode counts must match the shipped episode rows', () => {
  const seasons = [
    {
      seasonNumber: 1,
      name: 'Season 1',
      episodeCount: 2,
      airDate: '2020-01-01',
      episodes: [
        { id: 1, seasonNumber: 1, episodeNumber: 1, name: 'Pilot', overview: '', airDate: '2020-01-01', runtime: 45, stillPath: null },
        { id: 2, seasonNumber: 1, episodeNumber: 2, name: 'Second', overview: '', airDate: '2020-01-08', runtime: 47, stillPath: null },
      ],
    },
  ];
  const base = {
    type: 'tv',
    status: 'Ended',
    seedStatus: 'Ended',
    seasons,
    castCount: 1,
    creatorCount: 1,
    declaredSeasons: 1,
    declaredEpisodes: 2,
  };
  assert.deepEqual(codes(record(base)), []);

  assert.ok(
    codes(record({ ...base, declaredSeasons: 5 })).includes('show_seasons_count_mismatch')
  );
  assert.ok(
    codes(record({ ...base, declaredEpisodes: 9 })).includes('show_episodes_count_mismatch')
  );
  assert.ok(
    codes(record({ ...base, seasons: [] })).includes('show_seasons_missing_rows')
  );
});

test('generic episode names and uniform episode runtimes are flagged', () => {
  const generic = [
    {
      seasonNumber: 1,
      name: 'Season 1',
      episodeCount: 2,
      airDate: '',
      episodes: [
        { id: 1, seasonNumber: 1, episodeNumber: 1, name: 'Episode 1', overview: '', airDate: '', runtime: 45, stillPath: null },
        { id: 2, seasonNumber: 1, episodeNumber: 2, name: 'Episode 2', overview: '', airDate: '', runtime: 45, stillPath: null },
        { id: 3, seasonNumber: 1, episodeNumber: 3, name: 'Episode 3', overview: '', airDate: '', runtime: 45, stillPath: null },
      ],
    },
  ];
  const found = codes(record({ type: 'tv', status: 'Ended', seasons: generic, declaredSeasons: 1, declaredEpisodes: 2 }));
  assert.ok(found.includes('show_episode_names_generic'));
  assert.ok(found.includes('show_episode_runtime_uniform'));
});

test('season tabs must cover every declared season', () => {
  const seasons = [
    {
      seasonNumber: 1,
      name: 'Season 1',
      episodeCount: 1,
      airDate: '',
      episodes: [
        { id: 1, seasonNumber: 1, episodeNumber: 1, name: 'Pilot', overview: '', airDate: '', runtime: 45, stillPath: null },
      ],
    },
  ];
  const found = codes(record({ type: 'tv', status: 'Ended', seasons, declaredSeasons: 3, declaredEpisodes: 1 }));
  assert.ok(found.includes('show_season_tab_gap'));
});

test('duplicate provider ids and merged title records are flagged', () => {
  assert.ok(
    codes(record({ duplicateProviderIds: 2 })).includes('duplicate_provider_id')
  );
  assert.ok(
    codes(record({ duplicateTitleYears: ['tv:456'] })).includes('duplicate_title_year')
  );
});

test('a sequel filed under the original year is flagged', () => {
  const found = codes(
    record({
      title: 'Criminal Minds: Evolution',
      year: 2005,
      sequelMisfiledAs: 2005,
      sequelBaseTitle: 'Criminal Minds',
    })
  );
  assert.ok(found.includes('sequel_misfiled_year'));
});

test('provider poster classification covers local, url, fallback and foreign artwork', () => {
  assert.equal(classifySeedPoster('/assets/media/posters/a.jpg'), 'provider');
  assert.equal(classifySeedPoster('aFx9aTOOYqgS3v7x3R84Kz67ly.jpg'), 'provider');
  assert.equal(
    classifySeedPoster('https://image.tmdb.org/t/p/w500/aFx9aTOOYqgS3v7x3R84Kz67ly.jpg'),
    'provider'
  );
  assert.equal(
    classifySeedPoster('https://static.tvmaze.com/uploads/images/original_untouched/501/1253515.jpg'),
    'fallback'
  );
  assert.equal(
    classifySeedPoster('https://upload.wikimedia.org/wikipedia/commons/0/0a/poster.JPG'),
    'foreign'
  );
  assert.equal(isProviderPoster('https://image.tmdb.org/t/p/w500/a.jpg'), true);
  assert.equal(isProviderPoster('https://example.com/a.jpg'), false);
});

test('round placeholder vote counts, upcoming runtime/cert, and encyclopedic overviews are caught', () => {
  assert.ok(codes(record({ voteCount: 800_000 })).includes('vote_count_placeholder'));
  assert.ok(codes(record({ voteCount: 1_000_000 })).includes('vote_count_placeholder'));
  assert.ok(!codes(record({ voteCount: 1_213_429 })).includes('vote_count_placeholder'));

  assert.ok(
    codes(record({ isUpcoming: true, rating: null, voteCount: 0, runtime: 152, certification: 'PG-13' })).includes(
      'upcoming_metadata_present'
    )
  );
  assert.deepEqual(
    codes(record({ isUpcoming: true, rating: null, voteCount: 0, runtime: null, certification: '' })),
    []
  );

  assert.ok(
    codes(
      record({
        overview: 'Nagamandala is a 1997 Indian Kannada-language film directed by T. S. Nagabharana.',
      })
    ).includes('overview_corrupt_entity')
  );
  assert.equal(
    isEncyclopedicOverview('Parasite is a 2019 South Korean black comedy thriller film directed by Bong Joon-ho.'),
    true
  );
});

test('re-ingestion merge preserves non-empty fields, ingestion gate blocks incomplete titles, and uniform episode slots are omitted', () => {
  const merged = fillMissingMetadata(
    { rating: 6.1, poster: 'https://image.tmdb.org/t/p/w500/abc.jpg', overview: 'Real synopsis here.', genres: ['Crime'] },
    { rating: null, poster: null, overview: '', genres: [] }
  );
  assert.equal(merged.rating, 6.1);
  assert.equal(merged.poster, 'https://image.tmdb.org/t/p/w500/abc.jpg');
  assert.equal(merged.overview, 'Real synopsis here.');
  assert.deepEqual(merged.genres, ['Crime']);

  assert.equal(
    passesIngestionGate({ title: 'Incomplete', year: 2026, poster: null, rating: null, status: 'Released' }),
    false
  );
  assert.deepEqual(
    getIngestionGateFailures({ title: 'Incomplete', year: 0, poster: null, rating: null, status: 'Released' }),
    ['year_missing', 'poster_missing', 'rating_missing']
  );
  assert.equal(
    passesIngestionGate({
      title: 'Complete',
      year: 2024,
      poster: 'https://image.tmdb.org/t/p/w500/abc.jpg',
      rating: 8.1,
      status: 'Released',
    }),
    true
  );

  // Uniform 60m broadcast timeslot across >=3 episodes must be omitted as null
  assert.deepEqual(
    resolveProviderEpisodeRuntimes([{ runtime: 60 }, { runtime: 60 }, { runtime: 60 }]),
    [null, null, null]
  );
  // Genuine per-episode runtimes are preserved
  assert.deepEqual(
    resolveProviderEpisodeRuntimes([{ runtime: 42 }, { runtime: 33 }, { runtime: 44 }]),
    [42, 33, 44]
  );
});
