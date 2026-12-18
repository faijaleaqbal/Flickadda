import type { MediaType } from '../types/nextmax';

const TRAILING_SERIES_SUFFIX_RE =
  /\s*\((?:TV\s+(?:Mini\s+)?(?:Series|Movie|Special)|Mini\s+Series|Podcast\s+Series|Film|Movie|Video|Short)(?:\s+\d{4}(?:\s*[–-]\s*(?:\d{4})?)?)?\s*\)\s*$/i;
const TRAILING_YEAR_PAREN_RE = /\s*\(((?:18|19|20|21)\d{2})(?:\s*[–-]\s*(?:(?:18|19|20|21)\d{2})?)?\)\s*$/;
const TRAILING_BARE_YEAR_RE = /\s+((?:18|19|20|21)\d{2})$/;

/**
 * Strips provider year/series suffixes such as "(2018)", "(TV Series 2026– )",
 * or trailing bare years when they duplicate the release year.
 */
const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: '&',
  apos: "'",
  quot: '"',
  lt: '<',
  gt: '>',
  nbsp: ' ',
  rsquo: '\u2019',
  lsquo: '\u2018',
  rdquo: '\u201d',
  ldquo: '\u201c',
  hellip: '\u2026',
  ndash: '\u2013',
  mdash: '\u2014',
};

/**
 * Decodes HTML entities in upstream text. Feeds such as Cinemeta sometimes
 * double-encode names ("Jack O&amp;apos;Connell"), which used to surface as a
 * second, photo-less cast member next to the real TMDB row.
 */
export function decodeHtmlEntities(input: string): string {
  let out = input;
  for (let pass = 0; pass < 3; pass += 1) {
    const next = out.replace(/&(#[xX][0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (match, body: string) => {
      if (body[0] === '#') {
        const hex = body[1] === 'x' || body[1] === 'X';
        const code = Number.parseInt(hex ? body.slice(2) : body.slice(1), hex ? 16 : 10);
        if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
          try {
            return String.fromCodePoint(code);
          } catch {
            return match;
          }
        }
        return match;
      }
      return NAMED_HTML_ENTITIES[body.toLowerCase()] ?? match;
    });
    if (next === out) break;
    out = next;
  }
  return out;
}

export function cleanProviderTitle(
  rawTitle: string,
  knownYear?: number
): { title: string; extractedYear: number } {
  let title = rawTitle.replace(/\s+/g, ' ').trim();
  let extractedYear = knownYear && knownYear > 0 ? knownYear : 0;

  // Provider feeds append the release year after the type suffix
  // ("Chefs Ahoy (TV Series 2026– ) 2026"), so remove that bare year first and
  // then the now-trailing parenthetical.
  const bareMatch = title.match(TRAILING_BARE_YEAR_RE);
  if (bareMatch) {
    const yr = Number(bareMatch[1]);
    if (!knownYear || knownYear === yr) {
      if (!extractedYear) extractedYear = yr;
      const stripped = title.slice(0, bareMatch.index).trim();
      if (stripped) title = stripped;
    }
  }

  for (let i = 0; i < 3; i += 1) {
    const seriesMatch = title.match(TRAILING_SERIES_SUFFIX_RE);
    if (seriesMatch) {
      const yearInSuffix = seriesMatch[0].match(/(18|19|20|21)\d{2}/);
      if (!extractedYear && yearInSuffix) {
        extractedYear = Number(yearInSuffix[0]);
      }
      const stripped = title.slice(0, seriesMatch.index).trim();
      if (stripped) title = stripped;
      continue;
    }

    const parenMatch = title.match(TRAILING_YEAR_PAREN_RE);
    if (parenMatch) {
      const yr = Number(parenMatch[1]);
      if (!extractedYear) extractedYear = yr;
      const stripped = title.slice(0, parenMatch.index).trim();
      if (stripped) title = stripped;
      continue;
    }

    break;
  }

  return { title: title.slice(0, 200), extractedYear };
}

/**
 * Only allow TMDB provider poster URLs or local downloaded TMDB assets.
 * Rejects Wikipedia, Metahub, TVMaze, and arbitrary external hosts.
 */
export function isValidProviderPoster(url: string | null | undefined): boolean {
  if (!url || typeof url !== 'string') return false;
  if (url.startsWith('/assets/media/')) return true;
  return /^https:\/\/image\.tmdb\.org\/t\/p\/(?:w\d{2,4}|original)\/[A-Za-z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i.test(
    url
  );
}

const HINGLISH_OR_CORRUPT_RE =
  /\b(?:hindi\s+mein|ki\s+kahani|kya\s+hai|mein\s+demons?|aur\s+uske|nahi\s+hai|bhi\s+hai|se\s+milte)\b/i;
const NON_LATIN_IN_ENGLISH_RE = /[\u0900-\u097F\u0600-\u06FF\u4E00-\u9FFF\u3040-\u30FF\uAC00-\uD7AF\u0400-\u04FF]/;
const INTERNAL_PLACEHOLDER_RE =
  /catalogue\s+listing|no\s+synopsis\s+(?:is|has\s+been)\s+recorded|ranked\s+deterministically|curated\s+allowlist/i;

/**
 * Validates that an overview is clean English prose without Hinglish/mixed-language
 * fragments, non-Latin script corruption, or internal placeholder copy.
 */
export function isCleanEnglishOverview(text: string | null | undefined): boolean {
  if (!text || typeof text !== 'string') return false;
  const trimmed = text.trim();
  if (trimmed.length < 15) return false;
  if (HINGLISH_OR_CORRUPT_RE.test(trimmed)) return false;
  if (NON_LATIN_IN_ENGLISH_RE.test(trimmed)) return false;
  if (INTERNAL_PLACEHOLDER_RE.test(trimmed)) return false;
  return true;
}

/**
 * Normalizes TV / Movie status values so TV shows never display
 * "Catalogue listing" or "Released", and validates against release dates when provided.
 */
export function normalizeMediaStatus(
  rawStatus: string | undefined,
  type: MediaType,
  isUpcoming: boolean,
  releaseDate?: string,
  today?: string
): string {
  const s = (rawStatus ?? '').trim();
  const date = (releaseDate ?? '').slice(0, 10);
  const hasIsoDate = /^\d{4}-\d{2}-\d{2}$/.test(date);
  const resolvedToday = today ?? new Date().toISOString().slice(0, 10);
  const effectiveUpcoming = hasIsoDate ? date > resolvedToday : isUpcoming;

  if (effectiveUpcoming) {
    if (/^(canceled|cancelled)$/i.test(s)) return 'Canceled';
    if (/^(in production|post production|planned|rumored|upcoming|tba|announced)$/i.test(s)) {
      return type === 'tv' ? 'In Production' : 'Upcoming';
    }
    return type === 'tv' ? 'In Production' : 'Upcoming';
  }
  if (!s || /^catalogue listing$/i.test(s)) return '';
  if (type === 'tv') {
    if (/^(returning series|returning|continuing|running)$/i.test(s)) return 'Returning';
    if (/^ended$/i.test(s)) return 'Ended';
    if (/^(in production|post production|planned|rumored|upcoming|tba|announced)$/i.test(s)) {
      return hasIsoDate ? '' : 'In Production';
    }
    if (/^canceled|cancelled$/i.test(s)) return 'Canceled';
    if (/^released$/i.test(s)) return '';
  } else {
    if (/^(returning series|returning|continuing|running|ended|released)$/i.test(s)) {
      return 'Released';
    }
    if (/^(in production|post production|planned|rumored|upcoming|tba|announced)$/i.test(s)) {
      return hasIsoDate ? 'Released' : s;
    }
    if (/^canceled|cancelled$/i.test(s)) return 'Canceled';
  }
  return s;
}

/**
 * Parses Cinemeta-style runtime strings like "49 min", "148 min", "2h 28m" into minutes.
 */
export function parseRuntimeMinutes(input: unknown): number | null {
  if (typeof input === 'number') {
    return Number.isFinite(input) && input > 0 && input <= 1000 ? Math.round(input) : null;
  }
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;
  const hm = trimmed.match(/^(\d+)\s*h(?:\s*(\d+)\s*m(?:in)?)?$/i);
  if (hm) {
    const mins = Number(hm[1]) * 60 + (hm[2] ? Number(hm[2]) : 0);
    return mins > 0 && mins <= 1000 ? mins : null;
  }
  const m = trimmed.match(/^(\d+)\s*(?:m|min|mins|minutes)?$/i);
  if (m) {
    const mins = Number(m[1]);
    return mins > 0 && mins <= 1000 ? mins : null;
  }
  return null;
}

/**
 * Detects whether an episode list contains only generic "Episode N" placeholders
 * with no real episode names, air dates, or overviews.
 */
export function hasRealEpisodeMetadata(
  episodes: ReadonlyArray<{ name: string; airDate?: string; overview?: string }>
): boolean {
  if (episodes.length === 0) return false;
  return episodes.some(
    (ep) =>
      (Boolean(ep.name) && !/^Episode\s+\d+$/i.test(ep.name.trim())) ||
      Boolean(ep.airDate?.trim()) ||
      Boolean(ep.overview?.trim())
  );
}
