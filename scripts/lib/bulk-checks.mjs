// Provider-scope metadata checks for the bulk catalogue validator.
//
// Import-safe: importing this module never starts a run. The runner lives in
// scripts/validate-bulk-catalogue.mjs.

const BANNED_STATUS_WORDS =
  /^(?:TV\s+(?:Mini\s+)?Series|Mini\s+Series|Film|Movie|Video|Short)(?:\s+\d{4}(?:\s*[\u2013-]\s*(?:\d{4})?)?)?$/i;
const DUPLICATED_YEAR_RE = /\(\s*(?:18|19|20|21)\d{2}\s*\)\s*\(\s*(?:18|19|20|21)\d{2}\s*\)/;
const PROVIDER_POSTER_RE =
  /^https:\/\/image\.tmdb\.org\/t\/p\/(?:w\d{2,4}|original)\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i;
const PLACEHOLDER_RE = /placeholder|no[-_ ]?poster|default|unknown|missing|blank/i;

export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * Strips the provider's parenthesised suffixes, for example
 * "Chefs Ahoy (TV Series 2026- )" or "Bluey (2018) (2018)".
 *
 * A bare trailing year is deliberately left alone: "Dracula 2000" and
 * "Heavy Metal 2000" are real titles, not provider artefacts.
 */
export function cleanProviderTitle(raw) {
  let out = String(raw ?? '').trim();
  for (let i = 0; i < 3; i += 1) {
    const next = out
      .replace(/\s*\((?:TV\s+(?:Mini\s+)?Series|Mini\s+Series|Film|Movie|Video|Short)(?:\s+\d{4}(?:\s*[\u2013-]\s*(?:\d{4})?)?)?\s*\)\s*$/i, '')
      .replace(/\s*\(((?:18|19|20|21)\d{2})(?:\s*[\u2013-]\s*(?:(?:18|19|20|21)\d{2})?)?\)\s*$/, '')
      .trim();
    if (next === out) break;
    out = next;
  }
  return out;
}

/**
 * Applies the provider-scope checks to one resolved record.
 * Returns a list of { check, detail } failures; an empty list means it passes.
 */
export function checkBulkRecord(record, currentYear = new Date().getUTCFullYear()) {
  const failures = [];
  const fail = (check, detail) => failures.push({ check, detail });

  if (record.unavailable) {
    fail('provider_unavailable', `provider lookup failed: ${record.reason ?? 'unknown'}`);
    return failures;
  }

  const rawTitle = record.title ?? '';
  if (!rawTitle.trim()) {
    fail('title_missing', 'title is empty');
  } else {
    if (DUPLICATED_YEAR_RE.test(rawTitle)) {
      fail('title_not_clean', `duplicated year in title "${rawTitle}"`);
    }
    // Compare with whitespace normalised so a doubled space in the provider
    // title is not mistaken for a suffix.
    const cleaned = cleanProviderTitle(rawTitle);
    if (normalizeText(cleaned) !== normalizeText(rawTitle)) {
      fail('title_not_clean', `provider suffix in title "${rawTitle}" (clean: "${cleaned}")`);
    }
    const banned = rawTitle.match(/\(([^)]*)\)\s*$/);
    if (banned && BANNED_STATUS_WORDS.test(banned[1])) {
      fail('title_not_clean', `title carries a provider type suffix: "${rawTitle}"`);
    }
  }

  if (!record.year || record.year <= 0) {
    fail('year_missing', 'year is missing');
  } else if (record.year < 1880 || record.year > currentYear + 2) {
    fail('year_not_sane', `year ${record.year} outside 1880-${currentYear + 2}`);
  }

  if (!record.poster) {
    fail('poster_missing', 'provider record has no poster');
  } else {
    if (!PROVIDER_POSTER_RE.test(record.poster)) {
      fail('poster_not_provider', `poster is not provider-hosted: ${record.poster}`);
    }
    const asset = record.poster.split('/').pop() ?? '';
    if (PLACEHOLDER_RE.test(asset)) {
      fail('poster_placeholder', `poster looks like a placeholder: ${asset}`);
    }
  }

  if (record.rating === null || record.rating === undefined) {
    fail('rating_missing', 'provider record has no rating');
  } else if (record.rating <= 0) {
    fail('rating_missing', `provider record has no usable rating (${record.rating})`);
  } else if (record.rating > 10) {
    fail('rating_not_sane', `rating ${record.rating} outside 0-10`);
  }

  if (record.type === 'tv' && record.seasonCount > 0) {
    const numbers = [...record.seasonNumbers].sort((a, b) => a - b);
    const contiguous = numbers.every((value, index) => value === index + 1);
    if (!contiguous) {
      // A hole inside the range (1, 2, 3, 5) and a range that starts late
      // (26, 27, 28) are different defects and need different fixes.
      if (numbers[0] > 1) {
        fail(
          'tv_season_coverage_incomplete',
          `season numbers start at ${numbers[0]}, so seasons 1-${numbers[0] - 1} are missing`
        );
      } else {
        fail('tv_season_numbers_gap', `season numbers are not contiguous: ${numbers.join(', ')}`);
      }
    }
    if (record.totalEpisodes > 0 && record.episodeSum > 0 && record.episodeSum !== record.totalEpisodes) {
      fail(
        'tv_episode_total_mismatch',
        `season episode counts sum to ${record.episodeSum} but total_episodes is ${record.totalEpisodes}`
      );
    }
  }

  return failures;
}
