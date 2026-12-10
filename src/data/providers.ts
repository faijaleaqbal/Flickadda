import type { MediaType, StreamProvider } from '@/types/nextmax';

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
  {
    id: 'videasy',
    label: 'Videasy',
    host: 'videasy.xyz',
    movieUrlTemplate: 'https://videasy.xyz/embed/movie/{id}',
    tvUrlTemplate: 'https://videasy.xyz/embed/tv/{id}/{season}/{episode}',
  },
] as const satisfies readonly StreamProvider[];

export const DEFAULT_STREAM_PROVIDER = STREAM_PROVIDERS[1];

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
