/** Public catalogue genres. Micro-subgenres are folded away or dropped. */
export const PUBLIC_GENRES = [
  'Action',
  'Adventure',
  'Animation',
  'Biography',
  'Comedy',
  'Crime',
  'Documentary',
  'Drama',
  'Family',
  'Fantasy',
  'History',
  'Horror',
  'Music',
  'Musical',
  'Mystery',
  'Reality',
  'Romance',
  'Science Fiction',
  'Sport',
  'Talk',
  'Thriller',
  'War',
  'Western',
] as const;

const PUBLIC_GENRE_SET = new Set<string>(PUBLIC_GENRES);
const PUBLIC_BY_LOWER = new Map(PUBLIC_GENRES.map((genre) => [genre.toLowerCase(), genre]));

const ALIASES: Record<string, string[]> = {
  'action adventure': ['Action', 'Adventure'],
  'action and adventure': ['Action', 'Adventure'],
  'sci fi fantasy': ['Science Fiction', 'Fantasy'],
  'sci fi and fantasy': ['Science Fiction', 'Fantasy'],
  'science fiction': ['Science Fiction'],
  'science fiction film': ['Science Fiction'],
  'science-fiction': ['Science Fiction'],
  'comedy drama': ['Comedy', 'Drama'],
  'romantic comedy': ['Romance', 'Comedy'],
  'action comedy': ['Action', 'Comedy'],
  'black comedy': ['Comedy'],
  'coming of age': ['Drama'],
  'historical fiction': ['History', 'Drama'],
  'history': ['History'],
  'supernatural': ['Fantasy'],
  'neo noir': ['Crime', 'Thriller'],
  'neo-noir': ['Crime', 'Thriller'],
  'political thriller': ['Thriller'],
  'psychological thriller': ['Thriller'],
  'legal': ['Drama'],
  'medical': ['Drama'],
  'espionage': ['Thriller'],
  'dystopian': ['Science Fiction', 'Thriller'],
  'buddy': ['Comedy'],
  'epic': ['Adventure', 'Drama'],
  'game show': ['Reality'],
  'talk show': ['Talk'],
  'tv movie': ['Drama'],
  'anime': ['Animation'],
  'adult': [],
  'erotic': [],
  'rape and revenge': [],
};

function normalize(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function canonicalGenreList(genres: readonly string[]): string[] {
  const output = new Set<string>();
  for (const raw of genres) {
    const value = String(raw).trim();
    if (!value) continue;
    const key = normalize(value);
    const aliased = ALIASES[key];
    if (aliased) {
      aliased.forEach((genre) => output.add(genre));
      continue;
    }
    const canonical = PUBLIC_BY_LOWER.get(key);
    if (canonical) output.add(canonical);
  }
  return [...output];
}

export function isPublicGenre(genre: string): boolean {
  return PUBLIC_GENRE_SET.has(genre);
}
