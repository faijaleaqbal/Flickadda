import type { MediaType, StreamProvider } from '@/types/nextmax';

/** Kept in sync with `src/lib/nexusBridge.ts`; scripts import this module without the TS loader. */
const NEXUS_EMBED_ORIGIN = 'https://nxsha.space';
const NEXUS_HISTORY_ID_PATTERN = /^[\w:.-]{1,128}$/;

/** Selectable stream providers in default-preference order. */
export const STREAM_PROVIDERS = [
  {
    id: 'filix',
    label: 'Filix',
    host: 'nhdapi.com',
    movieUrlTemplate: 'https://nhdapi.com/movie/{id}?autoplay=0',
    tvUrlTemplate: 'https://nhdapi.com/tv/{id}/{season}/{episode}?autoplay=0',
  },
  {
    id: 'nexus',
    label: 'Nexus',
    host: 'nxsha.space',
    movieUrlTemplate: 'https://nxsha.space/embed/movie/{id}?autoplay=false',
    tvUrlTemplate: 'https://nxsha.space/embed/tv/{id}/{season}/{episode}?autoplay=false',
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
 * MovieDekho's catalogue TMDB ID is already correct. Match strictly by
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

export interface ProviderEmbedOptions {
  /** Preferred language code. Filix accepts language names in its embed URL. */
  audioLanguage?: string | null;
  /** Nexus/Filix: let the embed start playing without a second click (used to resume after audio switches/reloads/fallbacks). */
  autoplay?: boolean;
  startAt?: number;
  /** Nexus only: enables the embed's parent history/seek bridge for this iframe. */
  history?: { parentOrigin: string; historyId: string } | null;
}

const AUDIO_LANGUAGE_PATTERN = /^[a-z]{2,3}(?:-[a-z0-9]{2,8})?$/i;

function safeParentOrigin(value: string): string | null {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.origin === value ? parsed.origin : null;
  } catch {
    return null;
  }
}

function applyNexusEmbedOptions(url: URL, options: ProviderEmbedOptions): void {
  // Keep Nexus' own Download button and app-install prompts out of the embed.
  url.searchParams.set('disable_dl_button', 'true');
  url.searchParams.set('disable_app_ad', 'true');

  if (options.autoplay === true) url.searchParams.set('autoplay', 'true');

  const audioLanguage = typeof options.audioLanguage === 'string' ? options.audioLanguage.trim().toLowerCase() : '';
  // 'auto' means "let the provider pick", so Nexus must not receive lang=auto.
  // Nothing is appended in that case and the embed falls back to the title's own audio.
  if (audioLanguage && audioLanguage !== 'auto' && AUDIO_LANGUAGE_PATTERN.test(audioLanguage)) {
    url.searchParams.set('lang', audioLanguage);
  }

  const history = options.history;
  if (history && NEXUS_HISTORY_ID_PATTERN.test(history.historyId)) {
    const parentOrigin = safeParentOrigin(history.parentOrigin);
    if (parentOrigin) {
      url.searchParams.set('history', '1');
      url.searchParams.set('parent_origin', parentOrigin);
      url.searchParams.set('history_id', history.historyId);
    }
  }
}

export function buildAllowedProviderEmbedUrl(
  provider: (typeof STREAM_PROVIDERS)[number],
  target: StreamTarget,
  rules: readonly BlockedStreamRule[] = BLOCKED_PROVIDER_STREAMS,
  options: ProviderEmbedOptions = {}
): string | null {
  if (isProviderStreamBlocked({ ...target, provider: provider.id }, rules)) {
    return null;
  }
  const raw = buildProviderEmbedUrl(
    provider,
    target.type,
    target.id,
    target.season ?? 1,
    target.episode ?? 1
  );
  if (provider.id === 'filix') {
    const url = new URL(raw);
    if (url.origin !== 'https://nhdapi.com') return raw;
    if (options.autoplay) url.searchParams.set('autoplay', '1');
    if (options.audioLanguage === 'hi') url.searchParams.set('lang', 'hindi');
    if (options.audioLanguage === 'en') url.searchParams.set('lang', 'english');
    if (typeof options.startAt === 'number' && Number.isFinite(options.startAt) && options.startAt >= 0) {
      // Filix uses its own saved position when start is zero. One second is its earliest explicit seek.
      url.searchParams.set('start', String(Math.max(1, Math.floor(options.startAt))));
    }
    return url.toString();
  }
  if (provider.id !== 'nexus') return raw;

  const url = new URL(raw);
  if (url.origin !== NEXUS_EMBED_ORIGIN) return raw;
  applyNexusEmbedOptions(url, options);
  return url.toString();
}
