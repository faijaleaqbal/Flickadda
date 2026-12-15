export type MediaType = 'movie' | 'tv';

export type ShelfId =
  | 'trending-movies'
  | 'in-cinemas-now'
  | 'popular-movies'
  | 'top-10'
  | 'trending-shows'
  | 'popular-shows'
  | 'top-rated-shows'
  | 'on-the-air';

export type CatalogueSort = 'latest' | 'popular' | 'trending' | 'top';

export interface MediaItem {
  id: number;
  type: MediaType;
  title: string;
  imdbId?: string;
  overview: string;
  tagline: string;
  year: number;
  releaseDate: string;
  rating: number | null;
  voteCount: number;
  certification: string;
  runtime: number | null;
  genres: string[];
  status: string;
  originalLanguage: string;
  country?: string;
  posterPath: string | null;
  backdropPath: string | null;
  logoPath: string | null;
  ambientColor: string;
  trailerKey: string | null;
  shelves: ShelfId[];
  popularity?: number;
  numberOfSeasons?: number;
  numberOfEpisodes?: number;
}

export interface CastMember {
  id: number;
  name: string;
  character: string;
  profilePath: string | null;
}

export type CardRating = Pick<MediaItem, 'rating' | 'voteCount' | 'releaseDate' | 'status'>;

export interface RecommendationItem extends CardRating {
  id: number;
  type: MediaType;
  title: string;
  overview: string;
  posterPath: string | null;
  backdropPath: string | null;
  year: number;
  originalLanguage: string;
}

export interface EpisodeItem {
  id: number;
  episodeNumber: number;
  seasonNumber: number;
  name: string;
  overview: string;
  airDate: string;
  runtime: number | null;
  stillPath: string | null;
}

export interface SeasonData {
  seasonNumber: number;
  name: string;
  episodeCount: number;
  airDate: string;
  episodes: EpisodeItem[];
}

export interface TitleDetail extends MediaItem {
  sourceUnavailable?: boolean;
  /** Highest stream quality the provider reports for this title, e.g. "1080p". */
  streamQuality?: string;
  cast: CastMember[];
  directors: string[];
  creators: string[];
  recommendations: RecommendationItem[];
  seasons: SeasonData[];
  /** Only rendered when the catalogue already groups this title in a franchise. */
  collection?: CollectionGroup | null;
}

export interface CollectionGroup {
  id: number;
  name: string;
  overview: string;
  items: RecommendationItem[];
}

export interface HeroSlide {
  id: number;
  type: MediaType;
  eyebrow: string;
  title: string;
  overview: string;
  year: number;
  certification: string;
  runtime: number | null;
  rating: number | null;
  mediaLabel: string;
  posterPath: string;
  backdropPath: string;
  logoPath: string | null;
  ambientColor: string;
  watchHref: string;
  detailHref: string;
}

export interface ShelfSection {
  id: ShelfId;
  title: string;
  moreLabel: string;
  moreHref: string;
  ranked?: boolean;
  items: MediaItem[];
}

export interface UserProfilePreferences {
  locale: string;
}

export interface UserProfile {
  id: string;
  name: string;
  avatarSeed: string;
  avatarStyle: string;
  preferences: UserProfilePreferences;
}

export interface WatchlistItem {
  id: number;
  type: MediaType;
  title: string;
  posterPath: string | null;
  backdropPath: string | null;
  year: number;
  rating: number | null;
  addedAt: number;
}

export interface Watchlist {
  id: string;
  name: string;
  items: WatchlistItem[];
  createdAt: number;
  updatedAt: number;
}

export interface WatchProgress {
  key: string;
  id: number;
  type: MediaType;
  season?: number;
  episode?: number;
  positionSeconds: number;
  durationSeconds: number;
  progressRatio: number;
  updatedAt: number;
}

export interface LocaleOption {
  code: string;
  label: string;
  nativeLabel?: string;
}

export type AvatarStyleCategory = 'Minimalist' | 'Characters' | 'Scenes';

export interface AvatarStyleOption {
  id: string;
  name: string;
  category: AvatarStyleCategory;
  license: string;
}

export interface StreamProvider {
  id: string;
  label: string;
  host: string;
  movieUrlTemplate: string;
  tvUrlTemplate: string;
}

export interface IntroMarker {
  type: 'intro' | 'recap' | 'outro';
  label: string;
  startMs: number;
  endMs: number;
}

export interface LegalSection {
  heading: string;
  paragraphs: string[];
}

export interface LegalPageContent {
  slug: 'credits' | 'privacy' | 'terms' | 'dmca';
  eyebrow: string;
  title: string;
  lead: string;
  updatedAt: string;
  sections: LegalSection[];
}
