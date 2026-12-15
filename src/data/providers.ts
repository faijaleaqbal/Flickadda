import type { MediaType, StreamProvider } from '@/types/nextmax';

/** Selectable stream providers in default-preference order. */
export const STREAM_PROVIDERS = [
  {
    id: 'nexus',
    label: 'Nexus',
    host: 'nxsha.space',
    movieUrlTemplate: 'https://nxsha.space/embed/movie/{id}?autoplay=false',
    tvUrlTemplate: 'https://nxsha.space/embed/tv/{id}/{season}/{episode}?autoplay=false',
  },
  {
    id: 'filix',
    label: 'Filix',
    host: 'nhdapi.com',
    movieUrlTemplate: 'https://nhdapi.com/movie/{id}?autoPlay=false',
    tvUrlTemplate: 'https://nhdapi.com/tv/{id}/{season}/{episode}?autoPlay=false',
  },
  {
    id: 'vidsrc',
    label: 'VidSrc',
    host: 'vidsrc.sh',
    movieUrlTemplate: 'https://vidsrc.sh/embed/movie/{id}?autoplay=0',
    tvUrlTemplate: 'https://vidsrc.sh/embed/tv/{id}/{season}/{episode}?autoplay=0',
  },
] as const satisfies readonly StreamProvider[];

export const DEFAULT_STREAM_PROVIDER = STREAM_PROVIDERS[0];

export type StreamProviderId = (typeof STREAM_PROVIDERS)[number]['id'];

export interface StreamTarget {
  type: MediaType;
  id: number;
  season?: number;
  episode?: number;
}

/** Audio language a viewer asked the player for. Persisted across titles. */
export type AudioLanguageId = 'en' | 'hi';

export const AUDIO_LANGUAGES: ReadonlyArray<{ id: AudioLanguageId; label: string }> = [
  { id: 'en', label: 'English' },
  { id: 'hi', label: 'Hindi' },
];

/**
 * Forward the preference with the embed URL. Available tracks and support for
 * the parameter are controlled by the provider.
 */
export function appendAudioLanguage(url: string, audioLang: AudioLanguageId): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}lang=${audioLang}`;
}

export interface BlockedStreamRule {
  type: MediaType;
  id: number;
  provider: StreamProviderId;
  /** Optional TV season restriction; omit to match every season of `id`. */
  season?: number;
  /** Optional TV episode restriction; omit to match every episode in the season/show. */
  episode?: number;
  /** Evidence note explaining why this provider mapping is blocked. */
  reason: string;
}

/**
 * Central, typed blocklist for confirmed wrong-video external streams where
 * FlickAdda's catalogue TMDB ID is already correct. Match strictly by
 * media type + numeric TMDB ID (+ optional TV season/episode), never by title string.
 */
export const BLOCKED_PROVIDER_STREAMS: readonly BlockedStreamRule[] = [
  {
    type: 'movie',
    id: 438631,
    provider: 'filix',
    reason:
      'Confirmed live mismatch: Filix streams Dune (1984, "A David Lynch Film") instead of Dune (2021) for TMDB movie 438631.',
  },
] as const;

export function isProviderStreamBlocked(
  target: StreamTarget & { provider: StreamProviderId },
  rules: readonly BlockedStreamRule[] = BLOCKED_PROVIDER_STREAMS
): boolean {
  return rules.some((rule) => {
    if (rule.type !== target.type || rule.id !== target.id || rule.provider !== target.provider) {
      return false;
    }
    if (rule.season !== undefined && rule.season !== target.season) {
      return false;
    }
    if (rule.episode !== undefined && rule.episode !== target.episode) {
      return false;
    }
    return true;
  });
}

export function getAllowedProvidersForTitle(
  target: StreamTarget,
  rules: readonly BlockedStreamRule[] = BLOCKED_PROVIDER_STREAMS
): readonly (typeof STREAM_PROVIDERS)[number][] {
  return STREAM_PROVIDERS.filter(
    (provider) => !isProviderStreamBlocked({ ...target, provider: provider.id }, rules)
  );
}

export function resolveAllowedProvider(
  preferredId: string | null | undefined,
  target: StreamTarget,
  rules: readonly BlockedStreamRule[] = BLOCKED_PROVIDER_STREAMS
): (typeof STREAM_PROVIDERS)[number] | null {
  const allowed = getAllowedProvidersForTitle(target, rules);
  if (allowed.length === 0) return null;

  if (preferredId) {
    const preferred = allowed.find((provider) => provider.id === preferredId);
    if (preferred) return preferred;
  }

  const defaultAllowed = allowed.find((provider) => provider.id === DEFAULT_STREAM_PROVIDER.id);
  if (defaultAllowed) return defaultAllowed;

  return allowed.find((provider) => provider.id !== 'vidsrc') ?? allowed[0];
}

export function getNextAllowedProvider(
  currentId: StreamProviderId,
  target: StreamTarget,
  rules: readonly BlockedStreamRule[] = BLOCKED_PROVIDER_STREAMS
): (typeof STREAM_PROVIDERS)[number] | null {
  const startIndex = STREAM_PROVIDERS.findIndex((provider) => provider.id === currentId);
  const offsetBase = startIndex >= 0 ? startIndex : 0;
  for (let step = 1; step <= STREAM_PROVIDERS.length; step += 1) {
    const candidate = STREAM_PROVIDERS[(offsetBase + step) % STREAM_PROVIDERS.length];
    if (!isProviderStreamBlocked({ ...target, provider: candidate.id }, rules)) {
      return candidate;
    }
  }
  return null;
}

export function buildProviderEmbedUrl(
  provider: StreamProvider,
  type: MediaType,
  id: number,
  season = 1,
  episode = 1
): string {
  const template = type === 'movie' ? provider.movieUrlTemplate : provider.tvUrlTemplate;
  return template
    .replace('{id}', String(id))
    .replace('{season}', String(season))
    .replace('{episode}', String(episode));
}

export function buildAllowedProviderEmbedUrl(
  provider: (typeof STREAM_PROVIDERS)[number],
  target: StreamTarget,
  rules: readonly BlockedStreamRule[] = BLOCKED_PROVIDER_STREAMS,
  audioLang?: AudioLanguageId
): string | null {
  if (isProviderStreamBlocked({ ...target, provider: provider.id }, rules)) {
    return null;
  }
  const url = buildProviderEmbedUrl(
    provider,
    target.type,
    target.id,
    target.season ?? 1,
    target.episode ?? 1
  );
  return audioLang ? appendAudioLanguage(url, audioLang) : url;
}
