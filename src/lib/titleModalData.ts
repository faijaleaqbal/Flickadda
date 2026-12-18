import type { CastMember, MediaItem, MediaType, RecommendationItem, TitleDetail } from '@/types/nextmax';

type ModalTarget = { id: number; type: MediaType; initial?: Partial<MediaItem> };

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' ? value as Record<string, unknown> : {};
}

const text = (value: unknown) => typeof value === 'string' ? value : undefined;
const number = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : undefined;
const strings = (value: unknown) => Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : undefined;

export function modalData(target: ModalTarget, response: unknown, fetchDone: boolean) {
  const initial = record(target.initial);
  const candidate = record(response);
  const valid = candidate.id === target.id && (candidate.type === undefined || candidate.type === target.type)
    && typeof candidate.title === 'string';
  const detail = valid ? candidate : {};
  const getText = (key: string) => text(detail[key]) ?? text(initial[key]) ?? '';
  const getNumber = (key: string) => number(detail[key]) ?? number(initial[key]);
  const nullable = (key: string) => detail[key] === null ? null : getNumber(key) ?? null;
  const path = (key: string) => detail[key] === null ? null : getText(key) || null;
  const cast: CastMember[] = [];
  for (const raw of Array.isArray(detail.cast) ? detail.cast : []) {
    const member = record(raw);
    if (typeof member.name !== 'string' || !Number.isSafeInteger(member.id)) continue;
    cast.push({ id: member.id as number, name: member.name, character: text(member.character) ?? '',
      profilePath: text(member.profilePath) ?? text(member.profileUrl) ?? text(member.image) ?? null });
  }
  const recommendations: RecommendationItem[] = [];
  for (const raw of Array.isArray(detail.recommendations) ? detail.recommendations : []) {
    const item = record(raw);
    if (!Number.isSafeInteger(item.id) || (item.type !== 'movie' && item.type !== 'tv') || typeof item.title !== 'string') continue;
    recommendations.push({ id: item.id as number, type: item.type, title: item.title,
      overview: text(item.overview) ?? '', posterPath: text(item.posterPath) ?? null,
      backdropPath: text(item.backdropPath) ?? null, year: number(item.year) ?? 0,
      originalLanguage: text(item.originalLanguage) ?? '', rating: number(item.rating) ?? null,
      voteCount: number(item.voteCount) ?? 0, releaseDate: text(item.releaseDate) ?? '', status: text(item.status) ?? '' });
  }
  return {
    id: target.id, type: target.type, title: getText('title') || 'Title information',
    overview: getText('overview'), tagline: getText('tagline'), year: getNumber('year') ?? 0,
    releaseDate: getText('releaseDate'), sourceUnavailable: detail.sourceUnavailable === true || (fetchDone && !valid),
    rating: nullable('rating'), voteCount: getNumber('voteCount') ?? 0, certification: getText('certification'),
    runtime: nullable('runtime'), genres: strings(detail.genres) ?? strings(initial.genres) ?? [],
    status: getText('status'), logoPath: path('logoPath'), backdropPath: path('backdropPath'),
    posterPath: path('posterPath'), trailerKey: path('trailerKey'), cast, recommendations,
  } satisfies Partial<TitleDetail>;
}
