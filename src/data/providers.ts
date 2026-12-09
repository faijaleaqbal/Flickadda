import type { MediaType, StreamProvider } from '@/types/nextmax';

export const STREAM_PROVIDERS: StreamProvider[] = [
  {
    id: 'stream-01',
    label: 'STREAM 01',
    host: 'vidy.st',
    movieUrlTemplate: 'https://vidy.st/movie/{id}?color=7C3AED',
    tvUrlTemplate:
      'https://vidy.st/tv/{id}/{season}/{episode}?color=7C3AED&nextEpisode=true&episodeSelector=true&autoplayNextEpisode=false',
  },
  {
    id: 'stream-02',
    label: 'STREAM 02',
    host: 'bingeapi.st',
    movieUrlTemplate: 'https://bingeapi.st/embed/movie/{id}?autoplay=0&autonext=0',
    tvUrlTemplate: 'https://bingeapi.st/embed/tv/{id}/{season}/{episode}?autoplay=0&autonext=0',
  },
  {
    id: 'stream-03',
    label: 'STREAM 03',
    host: 'cinesrc.st',
    movieUrlTemplate: 'https://cinesrc.st/embed/movie/{id}?autoplay=false&autonext=false',
    tvUrlTemplate: 'https://cinesrc.st/embed/tv/{id}?s={season}&e={episode}&autoplay=false&autonext=false',
  },
  {
    id: 'stream-04',
    label: 'STREAM 04',
    host: 'vidlink.pro',
    movieUrlTemplate: 'https://vidlink.pro/movie/{id}?primaryColor=7c3aed&autoplay=false',
    tvUrlTemplate: 'https://vidlink.pro/tv/{id}/{season}/{episode}?primaryColor=7c3aed&autoplay=false',
  },
  {
    id: 'stream-05',
    label: 'STREAM 05',
    host: 'vidsrc.sh',
    movieUrlTemplate: 'https://vidsrc.sh/embed/movie/{id}',
    tvUrlTemplate: 'https://vidsrc.sh/embed/tv/{id}/{season}/{episode}',
  },
  {
    id: 'stream-06',
    label: 'STREAM 06',
    host: '2embed.cc',
    movieUrlTemplate: 'https://2embed.cc/embed/movie/{id}',
    tvUrlTemplate: 'https://2embed.cc/embed/tv/{id}/{season}/{episode}',
  },
  {
    id: 'stream-07',
    label: 'STREAM 07',
    host: 'videasy.xyz',
    movieUrlTemplate: 'https://videasy.xyz/embed/movie/{id}',
    tvUrlTemplate: 'https://videasy.xyz/embed/tv/{id}/{season}/{episode}',
  },
  {
    id: 'stream-08',
    label: 'STREAM 08',
    host: 'multiembed.mov',
    movieUrlTemplate: 'https://multiembed.mov/?video_id={id}&tmdb=1',
    tvUrlTemplate: 'https://multiembed.mov/?video_id={id}&tmdb=1&s={season}&e={episode}',
  },
  {
    id: 'stream-09',
    label: 'STREAM 09',
    host: 'rivestream.app',
    movieUrlTemplate: 'https://www.rivestream.app/embed?type=movie&id={id}',
    tvUrlTemplate: 'https://www.rivestream.app/embed?type=tv&id={id}&season={season}&episode={episode}',
  },
  {
    id: 'stream-10',
    label: 'STREAM 10',
    host: 'vaplayer.ru',
    movieUrlTemplate: 'https://vaplayer.ru/embed/movie/{id}?autoplay=0&primaryColor=%237c3aed',
    tvUrlTemplate: 'https://vaplayer.ru/embed/tv/{id}/{season}/{episode}?autoplay=0&primaryColor=%237c3aed',
  },
  {
    id: 'stream-11',
    label: 'STREAM 11',
    host: 'videm.cc',
    movieUrlTemplate: 'https://videm.cc/embed/movie/{id}',
    tvUrlTemplate: 'https://videm.cc/embed/tv/{id}/{season}/{episode}',
  },
];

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
