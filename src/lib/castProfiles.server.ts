import { BoundedTtlCache } from './serverCache';
import type { CastMember, MediaType, TitleDetail } from '@/types/nextmax';

const TMDB_API = 'https://api.themoviedb.org/3';
const TMDB_IMAGE = 'https://image.tmdb.org/t/p/w185';
const TMDB_TIMEOUT_MS = 3000;
const CREDITS_TTL_MS = 24 * 3600_000;
const CREDITS_NEGATIVE_TTL_MS = 60_000;

const creditsCache = new BoundedTtlCache<Map<string, string>>({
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
  name?: unknown;
  profile_path?: unknown;
}

async function fetchCredits(type: MediaType, id: number): Promise<Map<string, string> | null> {
  const key = process.env.TMDB_API_KEY?.trim();
  if (!key) return null;
  const path = type === 'movie' ? `movie/${id}/credits` : `tv/${id}/aggregate_credits`;
  try {
    const response = await fetch(
      `${TMDB_API}/${path}?api_key=${encodeURIComponent(key)}&language=en-US`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(TMDB_TIMEOUT_MS),
        cache: 'no-store',
      }
    );
    if (!response.ok) return null;
    const payload = (await response.json()) as { cast?: TmdbCastRow[] };
    if (!Array.isArray(payload.cast)) return null;
    const profiles = new Map<string, string>();
    for (const row of payload.cast) {
      if (typeof row.name !== 'string' || typeof row.profile_path !== 'string' || !row.profile_path) {
        continue;
      }
      const name = normalizePersonName(row.name);
      if (!name || profiles.has(name)) continue;
      profiles.set(name, `${TMDB_IMAGE}${row.profile_path}`);
    }
    return profiles;
  } catch {
    return null;
  }
}

async function profilesFor(type: MediaType, id: number): Promise<Map<string, string> | null> {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  return creditsCache.getOrLoad(
    `${type}:${id}`,
    () => fetchCredits(type, id),
    CREDITS_TTL_MS,
    CREDITS_NEGATIVE_TTL_MS
  );
}

/** Starts the TMDB credits request while the provider/Cinemeta calls are in flight. */
export function prefetchTmdbCastProfiles(
  type: MediaType,
  id: number
): Promise<Map<string, string> | null> {
  return profilesFor(type, id);
}

/**
 * Fills missing cast headshots from TMDB credits. Local artwork always wins, and
 * any TMDB/network failure leaves the existing cast list untouched.
 */
export async function withTmdbCastProfiles(
  detail: TitleDetail,
  prefetched?: Promise<Map<string, string> | null>
): Promise<TitleDetail> {
  if (!detail.cast.some((member) => !member.profilePath)) return detail;
  const profiles = await (prefetched ?? profilesFor(detail.type, detail.id));
  if (!profiles) return detail;

  let changed = false;
  const cast: CastMember[] = detail.cast.map((member) => {
    if (member.profilePath) return member;
    const profile = profiles.get(normalizePersonName(member.name));
    if (!profile) return member;
    changed = true;
    return { ...member, profilePath: profile };
  });
  return changed ? { ...detail, cast } : detail;
}
