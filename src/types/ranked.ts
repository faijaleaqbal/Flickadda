import type { MediaType } from './nextmax';

/** Sorts backed by precomputed full-library indexes. */
export type RankedSort = 'popular' | 'top-rated' | 'trending' | 'latest';

export const RANKED_SORTS: RankedSort[] = ['popular', 'top-rated', 'trending', 'latest'];

export interface RankedCard {
  id: number;
  type: MediaType;
  title: string;
  year: number;
  releaseDate: string;
  status?: string;
  rating: number;
  voteCount: number;
  popularity: number;
  posterPath: string | null;
  genres: string[];
  language: string;
  country: string;
  runtime: number | null;
  seasons: number;
  rankScore: number;
}

export interface RankedFacet {
  value: string;
  count: number;
}

export interface RankedFacets {
  genres: RankedFacet[];
  languages: RankedFacet[];
  countries: RankedFacet[];
  decades: RankedFacet[];
}

export interface RankedIndex {
  version: number;
  sort: RankedSort;
  type: MediaType;
  generatedAt: string;
  snapshotDate: string;
  previousSnapshotDate: string | null;
  /** Trending only: real deltas once two snapshots exist, TMDB signal until then. */
  basis: 'delta' | 'trending-signal' | 'popularity' | null;
  total: number;
  facets: RankedFacets;
  items: RankedCard[];
}

export interface RankedListQuery {
  type: MediaType;
  sort: RankedSort;
  page: number;
  genre?: string;
  language?: string;
  country?: string;
  decade?: string;
  rating?: string;
}
