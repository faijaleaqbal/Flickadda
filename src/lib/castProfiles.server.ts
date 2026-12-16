import https from 'node:https';
import { BoundedTtlCache } from './serverCache';
import { decodeHtmlEntities } from './metadataSanitize';
import type { CastMember, MediaType, TitleDetail } from '@/types/nextmax';

const TMDB_API = 'https://api.themoviedb.org/3';
const TMDB_IMAGE = 'https://image.tmdb.org/t/p/w185';
const TVMAZE_API = 'https://api.tvmaze.com';
const API_TIMEOUT_MS = 3000;
const CREDITS_TTL_MS = 24 * 3600_000;
const CREDITS_NEGATIVE_TTL_MS = 60_000;
const MAX_CAST_MEMBERS = 12;

/** Trims and decodes names coming from feeds (e.g. "Jack O&amp;apos;Connell"). */
export function cleanCastName(name: string): string {
  return decodeHtmlEntities(name).replace(/\s+/g, ' ').trim();
}

/**
 * Collapses duplicate people. Curated cast lists and upstream feeds
 * occasionally carry the same actor twice (a legal rename, an HTML-encoded
 * spelling, or a provider list followed by TMDB's), and TMDB's person id or
 * the normalised name is how we see that it is one person. The surviving row
 * keeps whichever copy actually has a headshot or a character name.
 */
export function dedupeCastMembers(cast: CastMember[]): CastMember[] {
  const out: CastMember[] = [];
  const indexByName = new Map<string, number>();
  const indexById = new Map<number, number>();
  for (const raw of cast) {
    const name = cleanCastName(raw.name);
    if (!name) continue;
    const member: CastMember = name === raw.name ? raw : { ...raw, name };
    const norm = normalizePersonName(name);
    const hasRealId = Number.isSafeInteger(member.id) && member.id >= 1000;
    const existingIndex =
      (norm ? indexByName.get(norm) : undefined) ??
      (hasRealId ? indexById.get(member.id) : undefined);
    if (existingIndex !== undefined) {
      const existing = out[existingIndex];
      const keepExistingId = existing.id >= 1000 || member.id < 1000;
      const merged: CastMember = {
        ...existing,
        id: keepExistingId ? existing.id : member.id,
        character: existing.character || member.character,
        profilePath: existing.profilePath || member.profilePath,
      };
      out[existingIndex] = merged;
      if (merged.id >= 1000) indexById.set(merged.id, existingIndex);
      if (norm) indexByName.set(norm, existingIndex);
      continue;
    }
    const at = out.length;
    out.push(member);
    if (norm) indexByName.set(norm, at);
    if (hasRealId) indexById.set(member.id, at);
  }
  return out;
}

export interface CreditsPayload {
  profiles: Map<string, string>;
  cast: CastMember[];
}

const creditsCache = new BoundedTtlCache<CreditsPayload>({
  maxSize: 800,
  defaultTtlMs: CREDITS_TTL_MS,
});

function normalizePersonName(value: string): string {
  return cleanCastName(value)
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

function fetchJsonIpv4<T>(url: string): Promise<T | null> {
  return new Promise((resolve) => {
    const req = https.get(
      url,
      {
        family: 4,
        timeout: API_TIMEOUT_MS,
        headers: { Accept: 'application/json' },
      },
      (res) => {
        if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          resolve(null);
          return;
        }
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => {
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as T);
          } catch {
            resolve(null);
          }
        });
        res.on('error', () => resolve(null));
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
    req.on('error', () => resolve(null));
  });
}

async function fetchTvMazeCastByShowId(showId: number): Promise<CreditsPayload | null> {
  const rows = await fetchJsonIpv4<TvMazeCastRow[]>(`${TVMAZE_API}/shows/${showId}/cast`);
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
}

async function fetchTvMazeCredits(
  imdbId?: string | null,
  title?: string,
  year?: number
): Promise<CreditsPayload | null> {
  try {
    if (imdbId && /^tt\d{5,12}$/.test(imdbId)) {
      const show = await fetchJsonIpv4<{ id?: unknown }>(
        `${TVMAZE_API}/lookup/shows?imdb=${encodeURIComponent(imdbId)}`
      );
      if (typeof show?.id === 'number' && Number.isSafeInteger(show.id)) {
        const result = await fetchTvMazeCastByShowId(show.id);
        if (result) return result;
      }
    }

    const cleanTitle = title?.trim();
    const normTitle = cleanTitle ? normalizePersonName(cleanTitle) : '';
    if (!cleanTitle || !normTitle) return null;

    const results = await fetchJsonIpv4<Array<{
      show?: { id?: unknown; name?: unknown; premiered?: unknown };
    }>>(`${TVMAZE_API}/search/shows?q=${encodeURIComponent(cleanTitle)}`);
    if (!Array.isArray(results)) return null;

    const match = results.find((entry) => {
      const s = entry?.show;
      if (typeof s?.id !== 'number' || !Number.isSafeInteger(s.id) || typeof s.name !== 'string') {
        return false;
      }
      if (normalizePersonName(s.name) !== normTitle) return false;
      if (year && year > 1900 && typeof s.premiered === 'string' && /^\d{4}/.test(s.premiered)) {
        const premieredYear = Number(s.premiered.slice(0, 4));
        return Math.abs(premieredYear - year) <= 1;
      }
      return true;
    });

    if (!match?.show || typeof match.show.id !== 'number') return null;
    return await fetchTvMazeCastByShowId(match.show.id);
  } catch {
    return null;
  }
}

async function profilesFor(
  type: MediaType,
  id: number,
  imdbId?: string | null,
  title?: string,
  year?: number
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

  if (type === 'tv' && (imdbId || title)) {
    const tvMazeKey = imdbId ? `tvmaze:${imdbId}` : `tvmaze:title:${normalizePersonName(title ?? '')}:${year ?? 0}`;
    return creditsCache.getOrLoad(
      tvMazeKey,
      () => fetchTvMazeCredits(imdbId, title, year),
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

  let credits = await (prefetched ?? profilesFor(detail.type, detail.id, detail.imdbId, detail.title, detail.year));
  if (!credits && detail.type === 'tv') {
    credits = await profilesFor(detail.type, detail.id, detail.imdbId, detail.title, detail.year);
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
    const nextName = cleanCastName(member.name);
    const norm = normalizePersonName(nextName);
    if (norm) existingNorms.add(norm);
    const matched = norm ? extraByNorm.get(norm) : undefined;
    const nextProfile = member.profilePath || (norm ? credits.profiles.get(norm) ?? null : null);
    const nextCharacter = member.character || matched?.character || '';
    if (
      nextName !== member.name ||
      nextProfile !== member.profilePath ||
      nextCharacter !== member.character
    ) {
      changed = true;
      return { ...member, name: nextName, profilePath: nextProfile, character: nextCharacter };
    }
    return member;
  });

  if (cast.length < MAX_CAST_MEMBERS) {
    for (const extra of credits.cast) {
      if (cast.length >= MAX_CAST_MEMBERS) break;
      const norm = normalizePersonName(extra.name);
      if (!norm || existingNorms.has(norm)) continue;
      existingNorms.add(norm);
      cast.push({ ...extra, name: cleanCastName(extra.name) });
      changed = true;
    }
  }

  return changed ? { ...detail, cast } : detail;
}
