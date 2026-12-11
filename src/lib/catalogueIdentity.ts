import { TMDB_IDENTITIES, TMDB_MISSING_IDENTITIES } from '../data/tmdbIdentities.generated';
import type { MediaType } from '../types/nextmax';
import { slugifyTitle } from './slug';

interface Identity {
  type: MediaType;
  id: number;
  title: string;
  year?: number;
  imdbId?: string;
}

export function normalizeIdentityTitle(title: string): string {
  return title.normalize('NFKD').toLowerCase()
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .replace(/['’]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, ' ')
    .trim();
}

function officialIdentity({ type, id }: Pick<Identity, 'type' | 'id'>) {
  return TMDB_IDENTITIES[`${type}:${id}`];
}

function officialName(titles: readonly string[], title: string) {
  const name = normalizeIdentityTitle(title);
  return Boolean(name) && titles.some(alias => normalizeIdentityTitle(alias) === name);
}

export function hasKnownIdentityConflict(item: Identity): boolean {
  if (TMDB_MISSING_IDENTITIES.has(`${item.type}:${item.id}`)) return true;
  const official = officialIdentity(item);
  if (!official) return false;
  if (item.imdbId && official.imdbId && item.imdbId !== official.imdbId) return true;
  if (!officialName(official.titles, item.title)) return true;
  const imdbMatches = Boolean(item.imdbId && item.imdbId === official.imdbId);
  return !imdbMatches && Boolean(item.year && official.year && item.year !== official.year &&
    !official.alternateYears?.includes(item.year));
}

export function sameCatalogueIdentity(expected: Identity, candidate: Identity): boolean {
  if (expected.type !== candidate.type || expected.id !== candidate.id) return false;
  if (expected.imdbId && candidate.imdbId && expected.imdbId !== candidate.imdbId) return false;
  const official = officialIdentity(expected);
  if (official && (hasKnownIdentityConflict(expected) || hasKnownIdentityConflict(candidate))) return false;
  const sharedImdb = Boolean(expected.imdbId && expected.imdbId === candidate.imdbId);
  if (expected.year && candidate.year && expected.year !== candidate.year && !official && !sharedImdb) return false;
  const expectedTitle = normalizeIdentityTitle(expected.title);
  return Boolean(expectedTitle) && (
    expectedTitle === normalizeIdentityTitle(candidate.title) || sharedImdb ||
    Boolean(official && officialName(official.titles, expected.title) && officialName(official.titles, candidate.title))
  );
}

export function officialDisplayTitle(item: Identity): string {
  return officialIdentity(item)?.titles[0] ?? item.title;
}

export function matchesCatalogueSlug(item: Identity, slug: string): boolean {
  if (!slug || slug === slugifyTitle(item.title)) return true;
  const official = officialIdentity(item);
  return Boolean(official && !hasKnownIdentityConflict(item) &&
    official.titles.some(title => slug && slug === slugifyTitle(title)));
}
