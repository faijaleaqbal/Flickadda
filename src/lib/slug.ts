import type { MediaType } from '../types/nextmax';

export function slugifyTitle(title: string): string {
  return title
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[’']/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
    .replace(/-+$/g, '');
}

export function titlePath(type: MediaType, id: number, title: string): string {
  const slug = slugifyTitle(title);
  return `/${type}/${id}${slug ? `-${slug}` : ''}`;
}

export function slugForTitle(type: MediaType, id: number, title: string): string {
  const slug = slugifyTitle(title);
  return `${id}${slug ? `-${slug}` : ''}`;
}

// Evolution has its own catalogue entry. The provider carries it as Criminal Minds seasons 16+.
export const EVOLUTION_ID = 90004057;

export function watchPath(
  item: { type: MediaType; id: number; title?: string; year?: number },
  episode?: { season: number | string; episode: number | string },
): string {
  if (item.type === 'tv' && item.id === EVOLUTION_ID) {
    return watchPath({ type: 'tv', id: 4057 }, {
      season: Math.max(16, Number(episode?.season ?? 16)), episode: episode?.episode ?? 1,
    });
  }
  const params = new URLSearchParams();
  if (episode) {
    params.set('season', String(episode.season));
    params.set('episode', String(episode.episode));
  }
  if (item.title) params.set('title', item.title);
  if (item.year) params.set('year', String(item.year));
  const query = params.toString();
  return `/watch/${item.type}/${item.id}${query ? `?${query}` : ''}`;
}

export interface ParsedTitleSegment {
  id: number;
  slug: string;
  isCanonical: boolean;
}

export function parseTitleSegment(segment: string): ParsedTitleSegment | null {
  const dash = segment.indexOf('-');
  const rawId = dash === -1 ? segment : segment.slice(0, dash);
  const slug = dash === -1 ? '' : segment.slice(dash + 1);
  if (dash !== -1 && slug.length === 0) return null;
  if (!/^[1-9]\d*$/.test(rawId)) return null;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id)) return null;
  return { id, slug, isCanonical: slug.length > 0 };
}
