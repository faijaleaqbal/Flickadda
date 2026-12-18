import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { getMediaItem, getTitleDetail } from '../src/data/catalog.ts';
import { normalizeMediaStatus } from '../src/lib/metadataSanitize.ts';
import {
  formatRuntimeLabel,
  getDisplayCertification,
  getDisplayRating,
  getDisplayRuntime,
  getReleaseLabel,
  isUpcomingItem,
  resolveTitleStatus,
  RUNTIME_TBA_LABEL,
  withCanonicalCardMetadata,
  withCanonicalDisplayMetadata,
} from '../src/lib/titleAvailability.ts';
import {
  cardRatingLabel,
  formatRatingLabel,
  NOT_YET_RATED_LABEL,
} from '../src/components/sites/nextmax/ratingLabel.ts';

function makeItem(overrides = {}) {
  return {
    id: 999001,
    type: 'movie',
    title: 'Fixture Title',
    overview: 'A clean English synopsis describing a fixture film for unit tests.',
    tagline: '',
    year: 2026,
    releaseDate: '2026-05-01',
    rating: 7.4,
    voteCount: 540,
    certification: 'PG-13',
    runtime: 118,
    genres: ['Drama'],
    status: 'Released',
    originalLanguage: 'en',
    posterPath: '/assets/media/posters/sample.jpg',
    backdropPath: null,
    logoPath: null,
    ambientColor: '#7c3aed',
    trailerKey: null,
    shelves: [],
    ...overrides,
  };
}

test('single source of truth resolves contradictory releaseDate vs status', () => {
  // Future release date cannot be "Released"
  const futureReleased = makeItem({
    releaseDate: '2027-07-15',
    status: 'Released',
    rating: 8.2,
    voteCount: 120,
    runtime: 135,
    certification: 'PG-13',
  });
  const futureState = resolveTitleStatus(futureReleased, '2026-12-18');
  assert.equal(futureState.isUpcoming, true);
  assert.equal(futureState.status, 'Upcoming');
  assert.equal(futureState.badgeLabel, 'Upcoming');
  assert.equal(getReleaseLabel(futureReleased, '2026-12-18'), 'Upcoming');

  const normalizedFuture = withCanonicalDisplayMetadata(futureReleased, '2026-12-18');
  assert.equal(normalizedFuture.status, 'Upcoming');
  assert.equal(normalizedFuture.rating, null);
  assert.equal(normalizedFuture.voteCount, 0);
  assert.equal(normalizedFuture.runtime, null);
  assert.equal(normalizedFuture.certification, '');

  // Past/today release date cannot remain "Post Production" or "Upcoming"
  for (const staleStatus of ['Post Production', 'In Production', 'Planned', 'Rumored', 'Upcoming', 'TBA']) {
    const pastMovie = makeItem({
      type: 'movie',
      releaseDate: '2026-12-18',
      status: staleStatus,
    });
    const resolvedMovie = resolveTitleStatus(pastMovie, '2026-12-18');
    assert.equal(resolvedMovie.isUpcoming, false);
    assert.equal(resolvedMovie.status, 'Released');
    assert.equal(resolvedMovie.badgeLabel, '');
    assert.equal(getReleaseLabel(pastMovie, '2026-12-18'), 'Released');
    assert.equal(withCanonicalDisplayMetadata(pastMovie, '2026-12-18').status, 'Released');

    const pastShow = makeItem({
      type: 'tv',
      releaseDate: '2025-04-01',
      status: staleStatus,
    });
    const resolvedShow = resolveTitleStatus(pastShow, '2026-12-18');
    assert.equal(resolvedShow.isUpcoming, false);
    assert.equal(resolvedShow.status, '');
    assert.equal(resolvedShow.badgeLabel, '');
  }

  // Future release date with specific production stage keeps one consistent status across badge + status
  const futurePostProd = makeItem({
    releaseDate: '2027-05-01',
    status: 'Post Production',
  });
  const futurePostProdState = resolveTitleStatus(futurePostProd, '2026-12-18');
  assert.equal(futurePostProdState.isUpcoming, true);
  assert.equal(futurePostProdState.status, 'Post Production');
  assert.equal(futurePostProdState.badgeLabel, 'Post Production');

  // Invalid ISO dates fall back safely to status rather than string-comparing bad dates
  assert.equal(
    isUpcomingItem({ releaseDate: '2026-99-99', status: 'Released' }, '2026-12-18'),
    false
  );
  assert.equal(
    isUpcomingItem({ releaseDate: '2026-02-30', status: 'Post Production' }, '2026-12-18'),
    true
  );
});

test('normalizeMediaStatus reconciles status against releaseDate when provided', () => {
  assert.equal(normalizeMediaStatus('Released', 'movie', false, '2027-06-01', '2026-12-18'), 'Upcoming');
  assert.equal(normalizeMediaStatus('Post Production', 'movie', true, '2026-12-18', '2026-12-18'), 'Released');
  assert.equal(normalizeMediaStatus('In Production', 'tv', true, '2025-01-01', '2026-12-18'), '');
  assert.equal(normalizeMediaStatus('Returning Series', 'tv', false, '2025-01-01', '2026-12-18'), 'Returning');
  assert.equal(normalizeMediaStatus('Released', 'tv', false, '2025-01-01', '2026-12-18'), '');
});

test('0.0, unrated, and 0-vote ratings are hidden as "Not yet rated"', () => {
  const cases = [
    makeItem({ rating: 0, voteCount: 100 }),
    makeItem({ rating: 0.0, voteCount: 0 }),
    makeItem({ rating: 0.04, voteCount: 12 }),
    makeItem({ rating: null, voteCount: 0 }),
    makeItem({ rating: -2, voteCount: 5 }),
    makeItem({ rating: Number.NaN, voteCount: 5 }),
    makeItem({ rating: 7.8, voteCount: 0 }),
  ];

  for (const fixture of cases) {
    assert.equal(formatRatingLabel(fixture, '2026-12-18'), null);
    assert.equal(cardRatingLabel(fixture, '2026-12-18'), NOT_YET_RATED_LABEL);
    assert.doesNotMatch(cardRatingLabel(fixture, '2026-12-18') ?? '', /0\.0|★/);
  }

  assert.equal(getDisplayRating(makeItem({ rating: 0, voteCount: 50 }), '2026-12-18'), null);
  assert.equal(getDisplayRating(makeItem({ rating: 0.04, voteCount: 50 }), '2026-12-18'), null);

  const rated = makeItem({ rating: 8.4, voteCount: 1250 });
  assert.equal(formatRatingLabel(rated, '2026-12-18'), '8.4/10 (1,250 votes)');
  assert.equal(cardRatingLabel(rated, '2026-12-18'), '8.4/10 (1,250 votes)');

  const upcoming = makeItem({ releaseDate: '2027-01-01', status: 'Upcoming', rating: 0, voteCount: 0 });
  assert.equal(formatRatingLabel(upcoming, '2026-12-18'), null);
  assert.equal(cardRatingLabel(upcoming, '2026-12-18'), null);
});

test('missing, invalid, or unreleased runtimes format as "Runtime TBA"', () => {
  assert.equal(formatRuntimeLabel(makeItem({ runtime: null }), '2026-12-18'), RUNTIME_TBA_LABEL);
  assert.equal(formatRuntimeLabel(makeItem({ runtime: 0 }), '2026-12-18'), RUNTIME_TBA_LABEL);
  assert.equal(formatRuntimeLabel(makeItem({ runtime: -15 }), '2026-12-18'), RUNTIME_TBA_LABEL);
  assert.equal(
    formatRuntimeLabel(
      makeItem({ releaseDate: '2027-06-01', status: 'Post Production', runtime: 145 }),
      '2026-12-18'
    ),
    RUNTIME_TBA_LABEL
  );
  assert.equal(formatRuntimeLabel(makeItem({ runtime: 148 }), '2026-12-18'), '2h 28m');
  assert.equal(formatRuntimeLabel(makeItem({ runtime: 47 }), '2026-12-18'), '47m');
  assert.equal(formatRuntimeLabel(makeItem({ runtime: 120 }), '2026-12-18'), '2h');
});

test('withCanonicalCardMetadata normalizes contradictory recommendation cards', () => {
  const rec = withCanonicalCardMetadata(
    {
      id: 1,
      type: 'movie',
      title: 'Contradictory Rec',
      overview: '',
      posterPath: null,
      backdropPath: null,
      year: 2027,
      originalLanguage: 'en',
      releaseDate: '2027-02-01',
      status: 'Released',
      rating: 6.5,
      voteCount: 20,
    },
    '2026-12-18'
  );
  assert.equal(rec.status, 'Upcoming');
  assert.equal(rec.rating, null);
  assert.equal(rec.voteCount, 0);
});

test('Avengers: Doomsday (movie:1003596) resolves one consistent status, Runtime TBA, and no 0.0 rating', () => {
  const item = getMediaItem('movie', 1003596);
  const detail = getTitleDetail('movie', 1003596);
  assert.ok(item);
  assert.ok(detail);

  // On release day (2026-12-18) / after release: single consistent status "Released", never "Post Production" + "Released"
  for (const date of ['2026-12-18', '2026-12-20']) {
    const resolved = resolveTitleStatus(detail, date);
    assert.equal(resolved.isUpcoming, false);
    assert.equal(resolved.status, 'Released');
    assert.equal(resolved.badgeLabel, '');
    assert.equal(getReleaseLabel(detail, date), 'Released');

    const canonical = withCanonicalDisplayMetadata(detail, date);
    assert.equal(canonical.status, 'Released');
    assert.equal(canonical.rating, null);
    assert.equal(canonical.voteCount, 0);
    assert.equal(canonical.runtime, null);
    assert.equal(getDisplayRuntime(canonical, date), null);
    assert.equal(formatRuntimeLabel(canonical, date), RUNTIME_TBA_LABEL);
    assert.equal(formatRatingLabel(canonical, date), null);
    assert.equal(cardRatingLabel(canonical, date), NOT_YET_RATED_LABEL);
  }

  // Before release date (2026-12-10): badge and status both report "Post Production" (never contradicting "Released")
  const preRelease = resolveTitleStatus(detail, '2026-12-10');
  assert.equal(preRelease.isUpcoming, true);
  assert.equal(preRelease.status, 'Post Production');
  assert.equal(preRelease.badgeLabel, 'Post Production');
  assert.equal(getDisplayCertification(detail, '2026-12-10'), '');
  assert.equal(formatRuntimeLabel(detail, '2026-12-10'), RUNTIME_TBA_LABEL);

  // Normalized Doomsday on 2026-12-18 has empty badgeLabel so AvailabilityBadge renders no chip alongside Released
  const canonicalToday = withCanonicalDisplayMetadata(detail, '2026-12-18');
  assert.equal(resolveTitleStatus(canonicalToday, '2026-12-18').badgeLabel, '');
  assert.equal(resolveTitleStatus(canonicalToday, '2026-12-18').status, 'Released');

  // Verify UI components use the canonical helpers and have no contradictory status/rating patterns
  const badgeSrc = readFileSync(new URL('../src/components/sites/nextmax/AvailabilityBadge.tsx', import.meta.url), 'utf8');
  const detailSrc = readFileSync(new URL('../src/components/sites/nextmax/TitleDetailClient.tsx', import.meta.url), 'utf8');
  const modalSrc = readFileSync(new URL('../src/components/sites/nextmax/TitleModal.tsx', import.meta.url), 'utf8');

  assert.match(badgeSrc, /resolveTitleStatus/);
  assert.doesNotMatch(badgeSrc, /STATUS_ONLY/);
  assert.match(detailSrc, /resolveTitleStatus/);
  assert.match(detailSrc, /formatRuntimeLabel/);
  assert.match(detailSrc, /NOT_YET_RATED_LABEL/);
  assert.match(modalSrc, /resolveTitleStatus/);
  assert.match(modalSrc, /formatRuntimeLabel/);
  assert.match(modalSrc, /NOT_YET_RATED_LABEL/);
});
