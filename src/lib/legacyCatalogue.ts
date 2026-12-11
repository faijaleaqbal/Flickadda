import { TMDB_CORRECTIONS } from '../data/tmdbCorrections';
import type { MediaType } from '../types/nextmax';
import { slugifyTitle } from './slug';

export function legacyCatalogueId(
  type: MediaType,
  id: number,
  value: string,
  context: { slug?: boolean; year?: number } = {},
): number {
  if (!value) return id;
  const match = TMDB_CORRECTIONS.find(correction => correction.type === type && correction.oldId === id &&
    (!correction.oldYear || correction.oldYear === context.year) &&
    correction.titles.some(title => context.slug ? value === slugifyTitle(title) : value === title));
  return match?.newId ?? id;
}

export function hasLegacyCatalogueId(type: MediaType, id: number): boolean {
  return TMDB_CORRECTIONS.some(correction => correction.type === type && correction.oldId === id);
}
