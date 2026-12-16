import { BoundedTtlCache } from './serverCache';
import type { CastMember, MediaType, TitleDetail } from '@/types/nextmax';

const TMDB_API = 'https://api.themoviedb.org/3';
const TMDB_IMAGE = 'https://image.tmdb.org/t/p/w185';
const TVMAZE_API = 'https://api.tvmaze.com';
const API_TIMEOUT_MS = 3000;
const CREDITS_TTL_MS = 24 * 3600_000;
const CREDITS_NEGATIVE_TTL_MS = 60_000;
const MAX_CAST_MEMBERS = 12;

export interface CreditsPayload {
  profiles: Map<string, string>;
  cast: CastMember[];
}

const creditsCache = new BoundedTtlCache<CreditsPayload>({
  maxSize: 800,
  defaultTtlMs: CREDITS_TTL_MS,
});

function normalizePersonName(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

interface TmdbCastRow {
  id?: unknown;
  name?: unknown;
  character?: unknown;
  roles?: Array<{ character?: unknown }>;
  profile_path?: unknown;
}

interface TvMazeCastRow {
  person?: {
    id?: unknown;
    name?: unknown;
    image?: { medium?: unknown; original?: unknown } | null;
  };
  character?: {
    name?: unknown;
  };
}

async function fetchTmdbCredits(type: MediaType, id: number): Promise<CreditsPayload | null> {
  const key = process.env.TMDB_API_KEY?.trim();
  if (!key) return null;
  const path = type === 'movie' ? `movie/${id}/credits` : `tv/${id}/aggregate_credits`;
  try {
    const response = await fetch(
      `${TMDB_API}/${path}?api_key=${encodeURIComponent(key)}&language=en-US`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(API_TIMEOUT_MS),
        cache: 'no-store',
      }
    );
    if (!response.ok) return null;
    const payload = (await response.json()) as { cast?: TmdbCastRow[] };
    if (!Array.isArray(payload.cast)) return null;

    const profiles = new Map<string, string>();
    const cast: CastMember[] = [];
    const seen = new Set<string>();

    for (const row of payload.cast) {
      if (typeof row.name !== 'string') continue;
      const cleanName = row.name.trim();
      const norm = normalizePersonName(cleanName);
      if (!cleanName || !norm) continue;

      const profilePath =
        typeof row.profile_path === 'string' && row.profile_path
          ? `${TMDB_IMAGE}${row.profile_path}`
          : null;
      if (profilePath && !profiles.has(norm)) {
        profiles.set(norm, profilePath);
      }

      if (cast.length < MAX_CAST_MEMBERS && !seen.has(norm)) {
        seen.add(norm);
        const roleChar = Array.isArray(row.roles) && typeof row.roles[0]?.character === 'string'
          ? row.roles[0].character.trim()
          : '';
        const character = typeof row.character === 'string' ? row.character.trim() : roleChar;
        const memberId = typeof row.id === 'number' && Number.isSafeInteger(row.id) ? row.id : cast.length + 1;
        cast.push({
          id: memberId,
          name: cleanName,
          character,
          profilePath,
        });
      }
    }

    return profiles.size > 0 || cast.length > 0 ? { profiles, cast } : null;
  } catch {
    return null;
  }
}

async function fetchTvMazeCredits(imdbId: string): Promise<CreditsPayload | null> {
  if (!/^tt\d{5,12}$/.test(imdbId)) return null;
  try {
    const lookupRes = await fetch(
      `${TVMAZE_API}/lookup/shows?imdb=${encodeURIComponent(imdbId)}`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(API_TIMEOUT_MS),
        cache: 'no-store',
      }
    );
    if (!lookupRes.ok) return null;
    const show = (await lookupRes.json()) as { id?: unknown };
    if (typeof show?.id !== 'number' || !Number.isSafeInteger(show.id)) return null;

    const castRes = await fetch(
      `${TVMAZE_API}/shows/${show.id}/cast`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(API_TIMEOUT_MS),
        cache: 'no-store',
      }
    );
    if (!castRes.ok) return null;
    const rows = (await castRes.json()) as TvMazeCastRow[];
    if (!Array.isArray(rows)) return null;

    const profiles = new Map<string, string>();
    const cast: CastMember[] = [];
    const seen = new Set<string>();

    for (const row of rows) {
      const name = typeof row.person?.name === 'string' ? row.person.name.trim() : '';
      const norm = normalizePersonName(name);
      if (!name || !norm || seen.has(norm)) continue;
      seen.add(norm);

      const rawImg = row.person?.image?.medium ?? row.person?.image?.original;
      const profilePath =
        typeof rawImg === 'string' && rawImg.startsWith('https://static.tvmaze.com/')
          ? rawImg
          : null;
      if (profilePath && !profiles.has(norm)) {
        profiles.set(norm, profilePath);
      }

      if (cast.length < MAX_CAST_MEMBERS) {
        const memberId = typeof row.person?.id === 'number' && Number.isSafeInteger(row.person.id)
          ? row.person.id
          : cast.length + 1;
        cast.push({
          id: memberId,
          name,
          character: typeof row.character?.name === 'string' ? row.character.name.trim() : '',
          profilePath,
        });
      }
    }

    return profiles.size > 0 || cast.length > 0 ? { profiles, cast } : null;
  } catch {
    return null;
  }
}

async function profilesFor(
  type: MediaType,
  id: number,
  imdbId?: string | null
): Promise<CreditsPayload | null> {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const cacheKey = `${type}:${id}`;
  const tmdb = await creditsCache.getOrLoad(
    cacheKey,
    () => fetchTmdbCredits(type, id),
    CREDITS_TTL_MS,
    CREDITS_NEGATIVE_TTL_MS
  );
  if (tmdb && tmdb.cast.length > 0) return tmdb;

  if (type === 'tv' && imdbId) {
    return creditsCache.getOrLoad(
      `tvmaze:${imdbId}`,
      () => fetchTvMazeCredits(imdbId),
      CREDITS_TTL_MS,
      CREDITS_NEGATIVE_TTL_MS
    );
  }
  return null;
}

/** Starts the TMDB credits request while the provider/Cinemeta calls are in flight. */
export function prefetchTmdbCastProfiles(
  type: MediaType,
  id: number
): Promise<CreditsPayload | null> {
  return profilesFor(type, id);
}

/**
 * Fills missing cast headshots and expands short cast lists (e.g. Cinemeta's
 * 3-name cap) from TMDB credits or TVMaze. Local artwork always wins, and any
 * network failure leaves the existing cast list untouched.
 */
export async function withTmdbCastProfiles(
  detail: TitleDetail,
  prefetched?: Promise<CreditsPayload | null>
): Promise<TitleDetail> {
  const needsMoreCast = detail.cast.length < MAX_CAST_MEMBERS;
  const needsPhotos = detail.cast.some((member) => !member.profilePath);
  if (!needsMoreCast && !needsPhotos) return detail;

  let credits = await (prefetched ?? profilesFor(detail.type, detail.id, detail.imdbId));
  if (!credits && detail.type === 'tv' && detail.imdbId) {
    credits = await profilesFor(detail.type, detail.id, detail.imdbId);
  }
  if (!credits) return detail;

  const extraByNorm = new Map<string, CastMember>();
  for (const row of credits.cast) {
    const norm = normalizePersonName(row.name);
    if (norm && !extraByNorm.has(norm)) extraByNorm.set(norm, row);
  }

  let changed = false;
  const existingNorms = new Set<string>();
  const cast: CastMember[] = detail.cast.map((member) => {
    const norm = normalizePersonName(member.name);
    if (norm) existingNorms.add(norm);
    const matched = norm ? extraByNorm.get(norm) : undefined;
    const nextProfile = member.profilePath || (norm ? credits.profiles.get(norm) ?? null : null);
    const nextCharacter = member.character || matched?.character || '';
    if (nextProfile !== member.profilePath || nextCharacter !== member.character) {
      changed = true;
      return { ...member, profilePath: nextProfile, character: nextCharacter };
    }
    return member;
  });

  if (cast.length < MAX_CAST_MEMBERS) {
    for (const extra of credits.cast) {
      if (cast.length >= MAX_CAST_MEMBERS) break;
      const norm = normalizePersonName(extra.name);
      if (!norm || existingNorms.has(norm)) continue;
      existingNorms.add(norm);
      cast.push(extra);
      changed = true;
    }
  }

  return changed ? { ...detail, cast } : detail;
}
