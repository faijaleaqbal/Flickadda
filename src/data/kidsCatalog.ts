import type { MediaType } from '../types/nextmax';

export interface KidsAllowlistEntry {
  type: MediaType;
  id: number;
  title: string;
}

/**
 * Curated Kids allowlist. Adding a title here is an editorial decision:
 * certification and genre checks still apply on top of membership.
 */
export const KIDS_ALLOWLIST: KidsAllowlistEntry[] = [
  { type: 'movie', id: 862, title: 'Toy Story' },
  { type: 'movie', id: 354912, title: 'Coco' },
  { type: 'movie', id: 12, title: 'Finding Nemo' },
  { type: 'movie', id: 8587, title: 'The Lion King' },
  { type: 'movie', id: 10681, title: 'WALL·E' },
  { type: 'movie', id: 14160, title: 'Up' },
  { type: 'movie', id: 150540, title: 'Inside Out' },
  { type: 'movie', id: 1137888, title: 'The Man with the Bag' },
  { type: 'movie', id: 1538497, title: 'Hexed' },
  { type: 'movie', id: 1595124, title: 'Steps' },
  { type: 'movie', id: 771, title: 'Home Alone' },
  { type: 'movie', id: 980431, title: 'Avatar Aang: The Last Airbender' },
  { type: 'movie', id: 1007757, title: 'Swapped' },
  { type: 'tv', id: 82728, title: 'Bluey' },
  { type: 'tv', id: 12225, title: 'Peppa Pig' },
  { type: 'tv', id: 246, title: 'Avatar: The Last Airbender' },
  { type: 'tv', id: 284833, title: 'Avatar: Seven Havens' },
  { type: 'tv', id: 245026, title: 'Wizards Beyond Waverly Place' },
  { type: 'tv', id: 60572, title: 'Pokémon' },
  { type: 'tv', id: 220150, title: 'Pokémon Horizons: The Series' },
  { type: 'tv', id: 65733, title: 'Doraemon' },
  { type: 'tv', id: 57775, title: 'Chibi Maruko-chan' },
  { type: 'tv', id: 34860, title: 'Nintama Rantarō' },
  { type: 'tv', id: 46392, title: 'Duel Masters' },
];

export const KIDS_ALLOWED_KEYS: ReadonlySet<string> = new Set(
  KIDS_ALLOWLIST.map(({ type, id }) => `${type}:${id}`)
);

/** Titles that must never enter Kids, regardless of certification. */
export const KIDS_BLOCKED_TITLES: readonly string[] = [
  'wwe raw',
  'coronation street',
  'eastenders',
  'jeopardy',
  'naruto shippuden',
];

export const KIDS_BLOCKED_KEYS: ReadonlySet<string> = new Set([
  'tv:4656',
  'tv:291',
  'tv:1871',
  'tv:2912',
  'tv:31910',
  'tv:57911',
]);

export const KIDS_MOVIE_CERTIFICATIONS: ReadonlySet<string> = new Set(['G', 'PG']);
export const KIDS_TV_CERTIFICATIONS: ReadonlySet<string> = new Set([
  'TV-Y',
  'TV-Y7',
  'TV-G',
  'TV-PG',
]);

export const KIDS_INELIGIBLE_CERTIFICATIONS: ReadonlySet<string> = new Set([
  '',
  'NR',
  'UR',
  'UNRATED',
  'NOT RATED',
  'TV-MA',
  'R',
  'NC-17',
  'PG-13',
]);

/** Genres that make a title unsuitable for the Kids catalogue. */
export const KIDS_BLOCKED_GENRES: ReadonlySet<string> = new Set([
  'soap',
  'reality',
  'talk',
  'news',
  'crime',
  'horror',
  'war',
  'thriller',
  'mystery',
  'adult',
  'erotic',
]);

/** At least one explicitly child-appropriate genre is required. */
export const KIDS_ALLOWED_GENRES: ReadonlySet<string> = new Set([
  'animation',
  'family',
  'kids',
  'comedy',
  'adventure',
  'fantasy',
  'musical',
  'science fiction',
  'sci fi fantasy',
  'action adventure',
]);
