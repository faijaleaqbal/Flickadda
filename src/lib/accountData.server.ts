import { db } from '@/lib/account.server';
import { getMediaItem } from '@/data/catalog';
import { libraryCard, resolveRankedCard } from '@/lib/rankedIndexes.server';
import { DEFAULT_PROFILE, PROFILES_STORAGE_KEY, WATCHLISTS_STORAGE_PREFIX, PROGRESS_STORAGE_PREFIX, LIKES_STORAGE_PREFIX } from '@/lib/profileStorage';
import type { MediaType, UserProfile, Watchlist, WatchProgress } from '@/types/nextmax';

export const PROFILE_ID_PATTERN = /^[a-z0-9-]{1,100}$/;
export const PROGRESS_KEY = /^(movie|tv):([1-9]\d{0,11})(?::s(\d{1,5}):e(\d{1,5}))?$/;

export function accountProfiles(account: string): UserProfile[] {
  const row = db().prepare('SELECT value FROM settings WHERE account=? AND key=?').get(account, PROFILES_STORAGE_KEY);
  if (!row) return [DEFAULT_PROFILE];
  try {
    const parsed: unknown = JSON.parse(String(row.value));
    return Array.isArray(parsed) && parsed.length > 0 ? parsed as UserProfile[] : [DEFAULT_PROFILE];
  } catch { return [DEFAULT_PROFILE]; }
}

export function ownsProfile(account: string, profile: unknown): profile is string {
  return typeof profile === 'string' && PROFILE_ID_PATTERN.test(profile)
    && accountProfiles(account).some((p) => p.id === profile);
}

export function titleCard(type: unknown, id: unknown) {
  if ((type !== 'movie' && type !== 'tv') || typeof id !== 'number' || !Number.isSafeInteger(id) || id < 1) return null;
  const card = libraryCard(type, id);
  return card ? resolveRankedCard(card) : getMediaItem(type, id) ?? null;
}

function timestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= Date.now() + 300_000;
}

export function canonicalLists(value: unknown): Watchlist[] | null {
  if (!Array.isArray(value) || value.length < 1 || value.length > 32) return null;
  const ids = new Set<string>();
  const lists: Watchlist[] = [];
  for (const list of value) {
    if (!list || typeof list.id !== 'string' || !/^[a-z0-9-]{1,128}$/i.test(list.id) || ids.has(list.id) ||
      typeof list.name !== 'string' || !list.name.trim() || list.name.length > 128 ||
      !/^[\p{L}\p{N}\p{M}\p{P}\p{S} ]+$/u.test(list.name) ||
      !timestamp(list.createdAt) || !timestamp(list.updatedAt) ||
      !Array.isArray(list.items) || list.items.length > 500) return null;
    ids.add(list.id);
    const items: Watchlist['items'] = [];
    const seen = new Set<string>();
    for (const item of list.items) {
      if (!item || !timestamp(item.addedAt)) return null;
      const card = titleCard(item.type, item.id);
      if (!card) return null;
      const key = `${card.type}:${card.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ id: card.id, type: card.type, title: card.title, posterPath: card.posterPath,
        backdropPath: card.backdropPath, year: card.year, rating: card.rating, addedAt: item.addedAt });
    }
    lists.push({ id: list.id, name: list.name.trim(), items, createdAt: list.createdAt, updatedAt: list.updatedAt });
  }
  return lists;
}

export function canonicalProgress(value: unknown): Record<string, WatchProgress> | null {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) return null;
  const entries = Object.entries(value);
  if (entries.length > 2000) return null;
  const result: Record<string, WatchProgress> = {};
  for (const [key, entry] of entries) {
    const match = PROGRESS_KEY.exec(key);
    if (!match || !entry || typeof entry !== 'object' || entry.key !== key ||
        entry.type !== match[1] || entry.id !== Number(match[2]) ||
        (entry.type === 'movie' && match[3] !== undefined) || !titleCard(entry.type, entry.id) ||
        entry.season !== (match[3] === undefined ? undefined : Number(match[3])) ||
        entry.episode !== (match[4] === undefined ? undefined : Number(match[4])) ||
        typeof entry.positionSeconds !== 'number' || !Number.isFinite(entry.positionSeconds) ||
        typeof entry.durationSeconds !== 'number' || !Number.isFinite(entry.durationSeconds) ||
        entry.positionSeconds < 0 || entry.durationSeconds <= 0 || entry.positionSeconds > entry.durationSeconds ||
        !timestamp(entry.updatedAt)) return null;
    result[key] = { key, id: entry.id, type: entry.type as MediaType, season: entry.season, episode: entry.episode,
      positionSeconds: entry.positionSeconds, durationSeconds: entry.durationSeconds,
      progressRatio: entry.positionSeconds / entry.durationSeconds, updatedAt: entry.updatedAt };
  }
  return result;
}

export const PROFILE_DATA_PREFIXES = [WATCHLISTS_STORAGE_PREFIX, PROGRESS_STORAGE_PREFIX, LIKES_STORAGE_PREFIX] as const;
