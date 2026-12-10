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

export interface ParsedTitleSegment {
  id: number;
  slug: string;
  isCanonical: boolean;
}

export function parseTitleSegment(segment: string): ParsedTitleSegment | null {
  const match = /^([1-9]\d*)(?:-(.+))?$/.exec(segment);
  if (!match) return null;
  const id = Number(match[1]);
  if (!Number.isSafeInteger(id)) return null;
  return { id, slug: match[2] ?? '', isCanonical: Boolean(match[2]) };
}
