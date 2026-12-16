import { libraryIndex } from './rankedIndexes.server';
import { isUpcomingItem } from './titleAvailability';
import type { RankedCard } from '@/types/ranked';
import type { RecommendationItem, TitleDetail } from '@/types/nextmax';

const MIN_VOTES: Record<TitleDetail['type'], number> = { movie: 150, tv: 80 };
const MIN_RATING = 5.5;
const GENRE_WEIGHT = 10;
const LANGUAGE_BONUS = 5;
const CROSS_LANGUAGE_MIN_SHARED = 2;

/**
 * Fills "More like this" from the full library snapshot rather than the small
 * curated list. `buildRecommendations` only knows 381 curated records, so a
 * title whose curated record had no explicit list (DDLJ, for example) showed a
 * single suggestion. Candidates need a poster, real votes, a released date and
 * at least one shared genre; a cross-language pick needs two shared genres.
 * The curated suggestions always come first and are never repeated.
 */
export function libraryRecommendations(
  detail: Pick<TitleDetail, 'id' | 'type' | 'genres' | 'originalLanguage'>,
  exclude: ReadonlySet<string> = new Set(),
  limit = 12
): RecommendationItem[] {
  if (limit <= 0) return [];
  const sourceGenres = new Set(
    detail.genres.map((genre) => genre.trim().toLowerCase()).filter(Boolean)
  );
  if (sourceGenres.size === 0) return [];

  const today = new Date().toISOString().slice(0, 10);
  const requiredShared = Math.min(2, sourceGenres.size);
  const minVotes = MIN_VOTES[detail.type];
  const rows: Array<{ card: RankedCard; score: number }> = [];

  for (const card of libraryIndex(detail.type).items) {
    if (card.type !== detail.type || card.id === detail.id) continue;
    if (exclude.has(`${card.type}:${card.id}`)) continue;
    if (!card.title.trim() || !card.posterPath) continue;
    if (!Number.isFinite(card.year) || card.year < 1870) continue;
    if (card.rating < MIN_RATING || card.voteCount < minVotes) continue;
    if (isUpcomingItem({ releaseDate: card.releaseDate, status: card.status ?? '' }, today)) continue;
    // Same exclusion the Top Rated index uses: anime films rank separately.
    if (card.type === 'movie' && card.language === 'ja' && card.genres.includes('Animation')) continue;

    let shared = 0;
    for (const genre of card.genres) {
      if (sourceGenres.has(genre.trim().toLowerCase())) shared += 1;
    }
    if (shared === 0) continue;
    const sameLanguage =
      Boolean(detail.originalLanguage) && card.language === detail.originalLanguage;
    if (shared < requiredShared && !sameLanguage) continue;
    if (!sameLanguage && shared < CROSS_LANGUAGE_MIN_SHARED) continue;

    const score =
      shared * GENRE_WEIGHT +
      (sameLanguage ? LANGUAGE_BONUS : 0) +
      Math.log10(card.voteCount + 1) * 2 +
      Math.min(card.rating, 10) * 0.5;
    rows.push({ card, score });
  }

  rows.sort(
    (a, b) =>
      b.score - a.score ||
      b.card.voteCount - a.card.voteCount ||
      a.card.id - b.card.id
  );

  return rows.slice(0, limit).map(({ card }) => ({
    id: card.id,
    type: card.type,
    title: card.title,
    overview: '',
    posterPath: card.posterPath ?? null,
    backdropPath: null,
    year: card.year,
    rating: card.rating > 0 ? card.rating : null,
    voteCount: card.voteCount,
    releaseDate: card.releaseDate,
    status: card.status ?? '',
    originalLanguage: card.language,
  }));
}
