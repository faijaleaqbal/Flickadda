// Pure, side-effect-free metadata checks for the MovieDekho catalogue.
//
// This module never touches the filesystem, so it can be unit tested in
// isolation. scripts/validate-metadata.mjs builds the dataset from the
// catalogue data layer and calls checkTitle().
//
// Title cleaning reuses the app's own sanitizer, so the validator reports
// exactly what the catalogue would rewrite at render time.
//
// Severity classes:
//   'error'   - the record is wrong or contradicts another source. Must fix.
//   'coverage'- the record is simply missing metadata. Quantified per tier.

import { cleanProviderTitle } from '../../src/lib/metadataSanitize.ts';

export const CURATED_TIER = 'curated';
export const CATALOGUE_TIER = 'catalogue';

export const CHECK_LABELS = {
  title_missing: 'Title present',
  title_not_clean: 'Title free of provider suffixes / duplicated years',
  year_missing: 'Year present',
  year_not_sane: 'Year within a sane range',
  year_release_mismatch: 'Year matches release date',
  poster_missing: 'Poster present',
  poster_not_provider: 'Poster hosted by the metadata provider',
  poster_seed_foreign_artwork: 'Seed artwork hosted by the metadata provider',
  poster_placeholder: 'Poster is not placeholder artwork',
  rating_missing: 'Rating present where expected (not for upcoming)',
  rating_present_for_upcoming: 'Upcoming title carries no rating',
  upcoming_metadata_present: 'Upcoming title carries no runtime or certification',
  vote_count_missing: 'Vote count present',
  vote_count_placeholder: 'Vote count is not a round placeholder',
  rating_card_detail_mismatch: 'Card value matches detail value for the same title',
  rating_render_invariant: 'Rendered card and detail ratings agree',
  status_past_but_upcoming: 'Released title is not marked Upcoming',
  overview_missing: 'Overview present',
  overview_not_single_language: 'Overview is single-language and uncorrupted',
  overview_corrupt_entity: 'Overview describes this title',
  runtime_missing: 'Runtime present',
  genres_missing: 'Genres present',
  language_missing: 'Language present',
  country_missing: 'Country present',
  cast_missing: 'Cast present',
  director_missing: 'Director / creator present',
  show_status_missing: 'Show status present',
  show_status_invalid: 'Show status is Ended / Returning / In Production',
  show_status_forbidden: 'Show status is not Catalogue listing / Released',
  show_seasons_missing_rows: 'Show ships episode rows',
  show_seasons_count_mismatch: 'Declared seasons match season rows',
  show_episodes_count_mismatch: 'Declared episodes match episode rows',
  show_episode_names_generic: 'Episode names are real',
  show_episode_runtime_uniform: 'Episode runtimes are not uniform',
  show_season_tab_gap: 'Season tabs cover all seasons',
  show_season_episode_count_mismatch: 'Season episode count matches its rows',
  duplicate_provider_id: 'Provider id used once',
  duplicate_title_year: 'Title and year not stored twice',
  sequel_misfiled_year: 'Sequel not filed under the original year',
};

export const CHECK_SEVERITY = {
  title_missing: 'error',
  title_not_clean: 'error',
  year_missing: 'error',
  year_not_sane: 'error',
  year_release_mismatch: 'error',
  poster_missing: 'error',
  poster_not_provider: 'error',
  poster_seed_foreign_artwork: 'error',
  poster_placeholder: 'error',
  rating_missing: 'coverage',
  rating_present_for_upcoming: 'error',
  upcoming_metadata_present: 'error',
  vote_count_missing: 'coverage',
  vote_count_placeholder: 'error',
  rating_card_detail_mismatch: 'error',
  rating_render_invariant: 'error',
  status_past_but_upcoming: 'error',
  overview_missing: 'coverage',
  overview_not_single_language: 'error',
  overview_corrupt_entity: 'error',
  runtime_missing: 'coverage',
  genres_missing: 'coverage',
  language_missing: 'coverage',
  country_missing: 'coverage',
  cast_missing: 'coverage',
  director_missing: 'coverage',
  show_status_missing: 'coverage',
  show_status_invalid: 'error',
  show_status_forbidden: 'error',
  show_seasons_missing_rows: 'coverage',
  show_seasons_count_mismatch: 'error',
  show_episodes_count_mismatch: 'error',
  show_episode_names_generic: 'error',
  show_episode_runtime_uniform: 'error',
  show_season_tab_gap: 'error',
  show_season_episode_count_mismatch: 'error',
  duplicate_provider_id: 'error',
  duplicate_title_year: 'error',
  sequel_misfiled_year: 'error',
};

export const ALLOWED_SHOW_STATUSES = ['Ended', 'Returning', 'In Production'];

// Rating differences at or below this are treated as rounding noise between
// providers. Anything larger is a real disagreement worth fixing.
export const RATING_TOLERANCE = 0.1;

/** True when two ratings differ by more than the tolerance. */
export function ratingsDisagree(a, b, tolerance = RATING_TOLERANCE) {
  if (typeof a !== 'number' || typeof b !== 'number') return false;
  if (a <= 0 || b <= 0) return false;
  const delta = Math.round(Math.abs(a - b) * 100) / 100;
  return delta > tolerance;
}
export const FORBIDDEN_SHOW_STATUSES = ['Catalogue listing', 'Released'];
export const UPCOMING_STATUS_WORDS = /^(upcoming|planned|in production|post production|rumored|tba|announced)$/i;

// An overview that opens by defining a general concept ("Parasitism is a close
// relationship between species...") was scraped from the wrong encyclopedia
// article. Matches the genuinely wrong rows in the catalogue and nothing else.
const DEFINITION_RE =
  /^([^,.]{2,60}?)\s+(?:is|was|are|were)\s+(?:a|an|the)\s+([a-z0-9-]+\s+){0,3}?(common year|species|genus|family|relationship|word|term|concept|offspring|author|poet|playwright|unit|element|organism|branch|process|state|form|type|kind|structure|part)\b/i;

// A work of one medium described as another ("Shutter Island is a novel...").
const WRONG_MEDIUM_RE =
  /^([^,.]{2,60}?)\s+(?:is|was)\s+(?:a|an|the)\s+([a-z0-9-]+\s+){0,2}?(novel|book|poem|painting|song|album|play|magazine|newspaper article|video game)\b/i;

// Encyclopedic Wikipedia-style openings ("X is a 1997 Indian film directed by...")
const ENCYCLOPEDIC_RE =
  /^[^,.]{2,60}\s+(?:is|was)\s+(?:a|an|the)\s+\d{4}\b|\badapted from a play of the same name\b|\bdirected by\b/i;

const HINGLISH_RE =
  /\b(?:hindi\s+mein|ki\s+kahani|kya\s+hai|mein\s+demons?|aur\s+uske|nahi\s+hai|bhi\s+hai|se\s+milte)\b/i;

const NON_LATIN_RE =
  /[\u0900-\u097F\u0600-\u06FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0400-\u04FF]/;

const INTERNAL_PLACEHOLDER_RE =
  /catalogue\s+listing|no\s+synopsis\s+(?:is|has\s+been)\s+recorded|ranked\s+deterministically|curated\s+allowlist/i;

const SCRIPT_RANGES = [
  ['latin', /[A-Za-z]/],
  ['devanagari', /[\u0900-\u097F]/],
  ['tamil', /[\u0B80-\u0BFF]/],
  ['telugu', /[\u0C00-\u0C7F]/],
  ['malayalam', /[\u0D00-\u0D7F]/],
  ['kannada', /[\u0C80-\u0CFF]/],
  ['bengali', /[\u0980-\u09FF]/],
  ['gujarati', /[\u0A80-\u0AFF]/],
  ['punjabi', /[\u0A00-\u0A7F]/],
  ['oriya', /[\u0B00-\u0B7F]/],
  ['thai', /[\u0E00-\u0E7F]/],
  ['cyrillic', /[\u0400-\u04FF]/],
  ['cjk', /[\u4E00-\u9FFF]/],
  ['kana', /[\u3040-\u30FF]/],
  ['hangul', /[\uAC00-\uD7AF]/],
  ['arabic', /[\u0600-\u06FF]/],
  ['hebrew', /[\u0590-\u05FF]/],
  ['greek', /[\u0370-\u03FF]/],
];

const PROVIDER_POSTER_RE =
  /^https:\/\/image\.tmdb\.org\/t\/p\/(?:w\d{2,4}|original)\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i;

// A bare TMDB asset filename, e.g. "anFx9aTOOYqgS3v7x3R84Kz67ly.jpg", is a
// provider asset that the app serves from /assets/media/posters/.
const BARE_PROVIDER_ASSET_RE = /^[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i;

const PLACEHOLDER_ASSET_RE = /placeholder|no[-_ ]?poster|default|unknown|missing|blank/i;

export function normalizeText(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function detectScripts(text) {
  const found = [];
  for (const [name, re] of SCRIPT_RANGES) {
    if (re.test(text)) found.push(name);
  }
  return found;
}

/** True when the poster is provider-hosted artwork (TMDB URL or local TMDB asset). */
export function isProviderPoster(path) {
  if (!path) return false;
  if (path.startsWith('/assets/media/')) return true;
  if (PROVIDER_POSTER_RE.test(path)) return true;
  return BARE_PROVIDER_ASSET_RE.test(path);
}

/**
 * Classifies a raw seed artwork value.
 *   'provider'      - TMDB URL, local TMDB asset or bare TMDB asset filename.
 *   'fallback'      - TVmaze series artwork, an accepted fallback for series.
 *   'foreign'       - Wikipedia / metahub / any other non-provider host.
 */
export function classifySeedPoster(path) {
  if (!path) return 'none';
  if (path.startsWith('/assets/media/')) return 'provider';
  if (BARE_PROVIDER_ASSET_RE.test(path)) return 'provider';
  if (/^https?:\/\//i.test(path)) {
    try {
      const host = new URL(path).host.toLowerCase();
      if (host.includes('tmdb')) return 'provider';
      if (host.includes('tvmaze')) return 'fallback';
      return 'foreign';
    } catch {
      return 'foreign';
    }
  }
  return 'foreign';
}

/**
 * The title the catalogue would render for this record, using the same
 * sanitizer the app applies at render time.
 */
function stripProviderSuffixes(title, year) {
  return cleanProviderTitle(title, year).title;
}

function hasDuplicatedYear(title) {
  return /\(\s*(?:18|19|20|21)\d{2}\s*\)\s*\(\s*(?:18|19|20|21)\d{2}\s*\)/.test(title ?? '');
}

/**
 * Runs every check against one prepared title record.
 * Returns a list of { check, severity, detail } failures.
 */
export function checkTitle(record) {
  const failures = [];
  const fail = (check, detail) =>
    failures.push({ check, severity: CHECK_SEVERITY[check] ?? 'error', detail });
  const isShow = record.type === 'tv';

  // --- identity -------------------------------------------------------
  if (!record.title || !record.title.trim()) {
    fail('title_missing', 'title is empty');
  } else {
    if (hasDuplicatedYear(record.title)) {
      fail('title_not_clean', `duplicated year in title "${record.title}"`);
    }
    const cleaned = stripProviderSuffixes(record.title, record.year);
    if (cleaned && cleaned !== record.title.trim()) {
      fail('title_not_clean', `provider suffix in title "${record.title}" (clean: "${cleaned}")`);
    }
  }

  if (!record.year || record.year <= 0) {
    fail('year_missing', 'year is missing');
  } else if (record.year < 1880 || record.year > record.maxYear) {
    fail('year_not_sane', `year ${record.year} outside 1880-${record.maxYear}`);
  }

  if (record.releaseDate && /^\d{4}-\d{2}-\d{2}$/.test(record.releaseDate) && record.year > 0) {
    const releaseYear = Number(record.releaseDate.slice(0, 4));
    if (releaseYear !== record.year) {
      fail('year_release_mismatch', `year ${record.year} != release date ${record.releaseDate}`);
    }
  }

  // --- artwork --------------------------------------------------------
  if (!record.posterPath) {
    fail('poster_missing', 'posterPath is empty');
  } else {
    if (!isProviderPoster(record.posterPath)) {
      fail('poster_not_provider', `poster is not provider-hosted: ${record.posterPath}`);
    }
    const asset = record.posterPath.split('/').pop() ?? '';
    if (PLACEHOLDER_ASSET_RE.test(asset)) {
      fail('poster_placeholder', `poster looks like a placeholder: ${asset}`);
    }
  }
  if (record.seedPosterKind === 'foreign') {
    fail(
      'poster_seed_foreign_artwork',
      `seed artwork is not provider-hosted: ${record.seedPoster}`
    );
  }
  if (record.posterSharedWith >= 3) {
    fail('poster_placeholder', `poster asset reused by ${record.posterSharedWith} titles`);
  }

  // --- rating / votes -------------------------------------------------
  if (record.isUpcoming) {
    if (record.rating !== null && record.rating !== undefined) {
      fail('rating_present_for_upcoming', `upcoming title carries rating ${record.rating}`);
    }
    if ((record.runtime !== null && record.runtime !== undefined && record.runtime > 0) ||
        (typeof record.certification === 'string' && record.certification.trim().length > 0)) {
      fail(
        'upcoming_metadata_present',
        `upcoming title carries runtime=${record.runtime ?? 'null'} certification="${record.certification ?? ''}"`
      );
    }
  } else if (!record.rating || record.rating <= 0 || record.rating > 10) {
    fail('rating_missing', `rating is ${record.rating ?? 'missing'} for a released title`);
  }
  if (!record.isUpcoming && (!record.voteCount || record.voteCount <= 0)) {
    fail('vote_count_missing', 'voteCount is missing for a rated title');
  } else if (
    !record.isUpcoming &&
    typeof record.voteCount === 'number' &&
    record.voteCount >= 100_000 &&
    record.voteCount % 100_000 === 0
  ) {
    fail('vote_count_placeholder', `voteCount ${record.voteCount} looks like a round placeholder`);
  }

  // The catalogue card value versus the provider detail value for the same
  // title. A curated seed that disagrees with the provider is the defect this
  // catches (for example Breaking Bad 9.0 vs 9.5).
  const cardValue = record.seedRating;
  const detailValue = record.providerRating;
  if (ratingsDisagree(cardValue, detailValue)) {
    fail(
      'rating_card_detail_mismatch',
      `card value ${cardValue} != detail value ${detailValue}`
    );
  }
  if (
    typeof record.cardRating === 'number' &&
    typeof record.detailRating === 'number' &&
    Math.abs(record.cardRating - record.detailRating) > 0.001
  ) {
    fail(
      'rating_render_invariant',
      `card renders ${record.cardRating} but detail renders ${record.detailRating}`
    );
  }
  if (!record.isUpcoming && UPCOMING_STATUS_WORDS.test(record.status ?? '')) {
    fail('status_past_but_upcoming', `released title is marked "${record.status}"`);
  }

  // --- overview -------------------------------------------------------
  if (!record.overview || !record.overview.trim()) {
    fail('overview_missing', 'overview is empty');
  } else {
    const overview = record.overview.trim();
    const scripts = detectScripts(overview);
    if (scripts.length > 1) {
      fail('overview_not_single_language', `overview mixes scripts: ${scripts.join(', ')}`);
    } else if (NON_LATIN_RE.test(overview)) {
      fail('overview_not_single_language', `overview uses a non-Latin script (${scripts.join(', ')})`);
    }
    if (HINGLISH_RE.test(overview)) {
      fail('overview_not_single_language', 'overview contains mixed-language (Hinglish) fragments');
    }
    if (INTERNAL_PLACEHOLDER_RE.test(overview)) {
      fail('overview_not_single_language', 'overview contains internal placeholder copy');
    }
    if (DEFINITION_RE.test(overview) || WRONG_MEDIUM_RE.test(overview) || ENCYCLOPEDIC_RE.test(overview)) {
      fail(
        'overview_corrupt_entity',
        `overview describes a different subject: "${overview.slice(0, 90)}"`
      );
    }
  }

  // --- descriptive coverage -------------------------------------------
  if (!record.isUpcoming && (!record.runtime || record.runtime <= 0)) {
    fail('runtime_missing', 'runtime is missing');
  }
  if (!record.genres || record.genres.length === 0) {
    fail('genres_missing', 'no genres');
  }
  if (!record.language) {
    fail('language_missing', 'originalLanguage is empty');
  }
  if (!record.country) {
    fail('country_missing', 'country is empty');
  }
  if (!record.castCount) {
    fail('cast_missing', 'no cast credits');
  }
  if (!record.directorCount && !record.creatorCount) {
    fail('director_missing', isShow ? 'no creator or director credits' : 'no director credits');
  }

  // --- show-specific --------------------------------------------------
  if (isShow) {
    const status = (record.status ?? '').trim();
    const seedStatus = (record.seedStatus ?? '').trim();
    if (FORBIDDEN_SHOW_STATUSES.includes(status) || FORBIDDEN_SHOW_STATUSES.includes(seedStatus)) {
      fail(
        'show_status_forbidden',
        `show status "${status || seedStatus}" must not be used for a series`
      );
    }
    if (!status) {
      fail('show_status_missing', 'show has no status');
    } else if (!ALLOWED_SHOW_STATUSES.includes(status)) {
      fail('show_status_invalid', `show status "${status}" is not one of ${ALLOWED_SHOW_STATUSES.join(', ')}`);
    }

    const seasons = record.seasons ?? [];
    const episodes = seasons.flatMap((season) => season.episodes ?? []);
    if (record.declaredEpisodes > 0 && seasons.length === 0) {
      fail(
        'show_seasons_missing_rows',
        `declares ${record.declaredEpisodes} episodes but ships no episode rows`
      );
    }
    if (seasons.length > 0 && record.declaredSeasons > 0 && seasons.length !== record.declaredSeasons) {
      fail(
        'show_seasons_count_mismatch',
        `declares ${record.declaredSeasons} seasons but ships ${seasons.length} season rows`
      );
    }
    if (episodes.length > 0 && record.declaredEpisodes > 0 && episodes.length !== record.declaredEpisodes) {
      fail(
        'show_episodes_count_mismatch',
        `declares ${record.declaredEpisodes} episodes but ships ${episodes.length} episode rows`
      );
    }
    if (episodes.length > 0) {
      const generic = episodes.filter((episode) => /^episode\s+\d+$/i.test((episode.name ?? '').trim()));
      if (generic.length === episodes.length) {
        fail('show_episode_names_generic', `all ${episodes.length} episodes use generic names`);
      } else if (generic.length > 0) {
        fail(
          'show_episode_names_generic',
          `${generic.length}/${episodes.length} episodes use generic "Episode N" names`
        );
      }
      const runtimes = new Set(
        episodes.map((episode) => episode.runtime).filter((value) => typeof value === 'number' && value > 0)
      );
      if (runtimes.size === 1 && episodes.length >= 3 && !record.runtimeVerified) {
        fail(
          'show_episode_runtime_uniform',
          `all ${episodes.length} episodes share runtime ${[...runtimes][0]}m`
        );
      }
    }
    if (seasons.length > 0) {
      const numbers = seasons.map((season) => season.seasonNumber).sort((a, b) => a - b);
      const contiguous = numbers.every((value, index) => value === index + 1);
      if (!contiguous) {
        fail('show_season_tab_gap', `season tabs do not cover every season: ${numbers.join(', ')}`);
      }
      if (record.declaredSeasons > 0 && seasons.length < record.declaredSeasons) {
        fail(
          'show_season_tab_gap',
          `season tabs cover ${seasons.length} of ${record.declaredSeasons} seasons`
        );
      }
      for (const season of seasons) {
        const rows = season.episodes ?? [];
        if (rows.length > 0 && season.episodeCount > 0 && rows.length !== season.episodeCount) {
          fail(
            'show_season_episode_count_mismatch',
            `season ${season.seasonNumber} declares ${season.episodeCount} episodes but has ${rows.length} rows`
          );
        }
      }
    }
  }

  // --- duplicates -----------------------------------------------------
  if (record.duplicateProviderIds > 1) {
    fail(
      'duplicate_provider_id',
      `provider id appears ${record.duplicateProviderIds} times across the seed files`
    );
  }
  const duplicateYears = Array.isArray(record.duplicateTitleYears)
    ? record.duplicateTitleYears.length
    : (record.duplicateTitleYears ?? 0);
  if (duplicateYears > 0) {
    const label = Array.isArray(record.duplicateTitleYears)
      ? record.duplicateTitleYears.join(', ')
      : String(record.duplicateTitleYears);
    fail('duplicate_title_year', `title/year is also stored as ${label}`);
  }
  if (record.sequelMisfiledAs) {
    fail(
      'sequel_misfiled_year',
      `"${record.title}" is filed under the ${record.sequelMisfiledAs} year of "${record.sequelBaseTitle}"`
    );
  }

  return failures;
}
