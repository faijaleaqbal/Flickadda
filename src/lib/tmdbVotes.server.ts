import { isUpcomingItem } from './titleAvailability';
import { TMDB_METRICS } from '@/data/tmdbMetrics.generated';
import { RANKED_SORTS, type RankedSort } from '@/types/ranked';
import type { MediaItem, MediaType } from '@/types/nextmax';
import { libraryCard, loadRankedIndex } from './rankedIndexes.server';

/**
 * One vote source: TMDB's vote_average / vote_count.
 *
 * The ranked indexes are built from TMDB detail responses, and the generated
 * metrics map holds TMDB values for curated records (including ones the index
 * gate rejected). Everything that shows a score or a vote count resolves here
 * first, so a card, its detail page and search cannot disagree.
 *
 * The library snapshot covers provider titles outside the ranked indexes.
 */

export interface TmdbVotes {
  rating: number;
  voteCount: number;
}

const TTL_MS = 5 * 60_000;

let cache: { at: number; map: Map<string, TmdbVotes> } | null = null;
let inFlight: Promise<Map<string, TmdbVotes>> | null = null;

function keyOf(type: MediaType, id: number): string {
  return `${type}:${id}`;
}

async function buildMap(): Promise<Map<string, TmdbVotes>> {
  const types: MediaType[] = ['movie', 'tv'];
  const indexes = await Promise.all(
    types.flatMap((type) => RANKED_SORTS.map((sort: RankedSort) => loadRankedIndex(type, sort)))
  );
  const map = new Map<string, TmdbVotes>();
  for (const index of indexes) {
    if (!index) continue;
    for (const card of index.items) {
      const key = keyOf(card.type, card.id);
      if (map.has(key) || card.voteCount <= 0) continue;
      map.set(key, { rating: card.rating, voteCount: card.voteCount });
    }
  }
  for (const [key, value] of Object.entries(TMDB_METRICS)) {
    if (map.has(key) || !value || !Number.isFinite(value.voteCount) || value.voteCount <= 0) continue;
    map.set(key, { rating: value.rating, voteCount: value.voteCount });
  }
  return map;
}

async function getMap(): Promise<Map<string, TmdbVotes>> {
  const now = Date.now();
  if (cache && now - cache.at < TTL_MS) return cache.map;
  if (!inFlight) {
    inFlight = buildMap()
      .then((map) => {
        cache = { at: Date.now(), map };
        return map;
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}

export async function tmdbVotesFor(type: MediaType, id: number): Promise<TmdbVotes | null> {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  return (await getMap()).get(keyOf(type, id)) ?? null;
}

/** Replaces a card's score/vote count with TMDB values when they are known. */
export async function withTmdbVotes<T extends Pick<MediaItem, 'type' | 'id' | 'rating' | 'voteCount' | 'releaseDate' | 'status'>>(
  item: T
): Promise<T> {
  if (isUpcomingItem(item)) return { ...item, rating: null, voteCount: 0 };
  const votes = await tmdbVotesFor(item.type, item.id);
  const card = libraryCard(item.type, item.id);
  const releaseDate = card?.releaseDate || item.releaseDate;
  if (isUpcomingItem({ ...item, releaseDate })) return { ...item, releaseDate, rating: null, voteCount: 0 };
  const source = votes ?? card;
  const artwork = card?.posterPath ? { posterPath: card.posterPath } : {};
  return { ...item, ...artwork, releaseDate, rating: source?.rating || null, voteCount: source?.voteCount ?? 0 };
}

export async function withTmdbVotesAll<T extends Pick<MediaItem, 'type' | 'id' | 'rating' | 'voteCount' | 'releaseDate' | 'status'>>(
  items: T[]
): Promise<T[]> {
  return Promise.all(items.map(withTmdbVotes));
}
