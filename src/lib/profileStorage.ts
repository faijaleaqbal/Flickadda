import { accountRead, accountWrite, accountWritesSucceeded, currentAccount, isGuestAccount, selectionKey } from './accountClient';
import { isAudioLanguageOptionId, type AudioLanguageOptionId } from './nexusBridge';
import type {
  MediaType,
  UserProfile,
  WatchProgress,
  Watchlist,
  WatchlistItem,
} from '@/types/nextmax';

export const PROFILE_SESSION_KEY = 'moviedekho:profile-session:v1';
export const PROFILES_STORAGE_KEY = 'moviedekho:profiles:v1';
export const ACTIVE_PROFILE_KEY = 'moviedekho:active-profile:v1';
export const WATCHLISTS_STORAGE_PREFIX = 'moviedekho:watchlists:v1:';
export const PROGRESS_STORAGE_PREFIX = 'moviedekho:progress:v1:';
export const LIKES_STORAGE_PREFIX = 'moviedekho:likes:v1:';
export const PROFILE_SKIP_KEY = 'moviedekho:profile-skip:v1';
export const LOCALE_COOKIE = 'moviedekho_locale';
export const GUEST_WATCHLISTS_KEY = 'moviedekho:guest:watchlists:v1';
export const GUEST_PROGRESS_KEY = 'moviedekho:guest:progress:v1';
export const GUEST_LIKES_KEY = 'moviedekho:guest:likes:v1';
export const GUEST_LIBRARY_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const GUEST_PROFILE_ID = 'guest';
export const AUDIO_LANGUAGE_PREFERENCE_KEY = 'moviedekho:audio-language:v1';
export const WATCH_TITLE_META_KEY = 'moviedekho:watch-title-meta:v1';

export const DEFAULT_PROFILE: UserProfile = {
  id: 'default',
  name: 'You',
  avatarSeed: 'moviedekho-default',
  avatarStyle: 'lorelei',
  preferences: {
    locale: 'en-US',
  },
};

export const GUEST_PROFILE: UserProfile = {
  id: GUEST_PROFILE_ID,
  name: 'Guest',
  avatarSeed: 'moviedekho-guest',
  avatarStyle: 'lorelei',
  preferences: {
    locale: 'en-US',
  },
};

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

interface GuestStorageEnvelope<T> {
  expiresAt: number;
  data: T;
}

function readGuestStorage<T>(key: string): T | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GuestStorageEnvelope<T>>;
    if (typeof parsed.expiresAt !== 'number' || Date.now() > parsed.expiresAt) {
      window.localStorage.removeItem(key);
      return null;
    }
    return parsed.data ?? null;
  } catch {
    return null;
  }
}

function writeGuestStorage<T>(key: string, data: T): void {
  if (!isBrowser()) return;
  try {
    const expiresAt = Date.now() + GUEST_LIBRARY_TTL_MS;
    const payload: GuestStorageEnvelope<T> = { expiresAt, data };
    window.localStorage.setItem(key, JSON.stringify(payload));
  } catch {
    // Storage disabled
  }
}

function clearGuestStorage(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(GUEST_WATCHLISTS_KEY);
    window.localStorage.removeItem(GUEST_PROGRESS_KEY);
    window.localStorage.removeItem(GUEST_LIKES_KEY);
  } catch {
    // Storage disabled
  }
}

function safeReadLocal(key: string): string | null {
  if (!isBrowser()) return null;
  if (isGuestAccount()) {
    if (key.startsWith(WATCHLISTS_STORAGE_PREFIX)) {
      const data = readGuestStorage<Watchlist[]>(GUEST_WATCHLISTS_KEY);
      return data ? JSON.stringify(data) : null;
    }
    if (key.startsWith(PROGRESS_STORAGE_PREFIX)) {
      const data = readGuestStorage<Record<string, WatchProgress>>(GUEST_PROGRESS_KEY);
      return data ? JSON.stringify(data) : null;
    }
    if (key.startsWith(LIKES_STORAGE_PREFIX)) {
      const data = readGuestStorage<string[]>(GUEST_LIKES_KEY);
      return data ? JSON.stringify(data) : null;
    }
    return null;
  }
  if (key !== ACTIVE_PROFILE_KEY) return accountRead(key);
  try { return sessionStorage.getItem(selectionKey()); } catch { return null; }
}
function safeWriteLocal(key: string, value: string) {
  if (!isBrowser()) return;
  if (isGuestAccount()) {
    try {
      if (key.startsWith(WATCHLISTS_STORAGE_PREFIX)) {
        writeGuestStorage<Watchlist[]>(GUEST_WATCHLISTS_KEY, JSON.parse(value) as Watchlist[]);
      } else if (key.startsWith(PROGRESS_STORAGE_PREFIX)) {
        writeGuestStorage<Record<string, WatchProgress>>(
          GUEST_PROGRESS_KEY,
          JSON.parse(value) as Record<string, WatchProgress>
        );
      } else if (key.startsWith(LIKES_STORAGE_PREFIX)) {
        writeGuestStorage<string[]>(GUEST_LIKES_KEY, JSON.parse(value) as string[]);
      }
    } catch {
      // Ignore malformed payloads
    }
    return;
  }
  if (key !== ACTIVE_PROFILE_KEY) return accountWrite(key,value);
  try { sessionStorage.setItem(selectionKey(),value); } catch { /* Storage disabled */ }
}

export function getCookie(name: string): string | null {
  if (!isBrowser()) return null;
  try {
    const prefix = `${name}=`;
    for (const entry of document.cookie.split('; ')) {
      if (entry.startsWith(prefix)) {
        return decodeURIComponent(entry.slice(prefix.length));
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function setCookie(name: string, value: string, maxAgeSeconds = 60 * 60 * 24 * 365): void {
  if (!isBrowser()) return;
  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax${secure}`;
  } catch {
    // Ignore cookie write failures
  }
}

export function hasProfileSession(): boolean {
  if (!isBrowser()) return false;
  try {
    return window.sessionStorage.getItem(PROFILE_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export type ProfileChoice = 'profile' | 'guest' | 'none';

export function getProfileChoice(): ProfileChoice {
  return safeReadLocal(ACTIVE_PROFILE_KEY) ? 'profile' : 'none';
}

export function markProfileSession(active = true): void {
  if (!isBrowser()) return;
  try {
    if (active) {
      window.sessionStorage.setItem(PROFILE_SESSION_KEY, '1');
    } else {
      window.sessionStorage.removeItem(PROFILE_SESSION_KEY);
    }
  } catch {
    // Ignore sessionStorage failures
  }
}

export function getStoredProfiles(): UserProfile[] {
  if (isGuestAccount()) return [GUEST_PROFILE];
  const raw = safeReadLocal(PROFILES_STORAGE_KEY);
  if (!raw) return [DEFAULT_PROFILE];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [DEFAULT_PROFILE];
    }
    const valid = parsed.filter((item): item is UserProfile => {
      if (typeof item !== 'object' || item === null) return false;
      const candidate = item as Record<string, unknown>;
      return (
        typeof candidate.id === 'string' &&
        typeof candidate.name === 'string' &&
        typeof candidate.avatarSeed === 'string' &&
        typeof candidate.avatarStyle === 'string'
      );
    });
    return valid.length > 0 ? valid : [DEFAULT_PROFILE];
  } catch {
    return [DEFAULT_PROFILE];
  }
}

export function saveStoredProfiles(profiles: UserProfile[]): UserProfile[] {
  const normalized = profiles.length > 0 ? profiles : [DEFAULT_PROFILE];
  safeWriteLocal(PROFILES_STORAGE_KEY, JSON.stringify(normalized));
  return normalized;
}

export function getActiveProfileId(): string {
  if (isGuestAccount()) return GUEST_PROFILE_ID;
  const stored = safeReadLocal(ACTIVE_PROFILE_KEY);
  return stored && stored.trim().length > 0 ? stored : DEFAULT_PROFILE.id;
}

export function setActiveProfileId(profileId: string): void {
  safeWriteLocal(ACTIVE_PROFILE_KEY, profileId);
}

export function getActiveProfile(): UserProfile {
  if (isGuestAccount()) return GUEST_PROFILE;
  const profiles = getStoredProfiles();
  const activeId = getActiveProfileId();
  return profiles.find((p) => p.id === activeId) ?? profiles[0] ?? DEFAULT_PROFILE;
}

export function syncProfileCookies(profile: UserProfile): void {
  setCookie(LOCALE_COOKIE, profile.preferences?.locale || 'en-US');
}

export function commitProfileSelection(profile: UserProfile, allProfiles?: UserProfile[]): UserProfile[] {
  const current = allProfiles ?? getStoredProfiles();
  const exists = current.some((p) => p.id === profile.id);
  const nextProfiles = exists
    ? current.map((p) => (p.id === profile.id ? profile : p))
    : [...current, profile];
  saveStoredProfiles(nextProfiles);
  setActiveProfileId(profile.id);
  syncProfileCookies(profile);
  markProfileSession(true);
  return nextProfiles;
}

export function createNewProfile(input: {
  name: string;
  avatarStyle?: string;
  avatarSeed?: string;
  locale?: string;
}): UserProfile {
  const cleanName = input.name.trim().slice(0,64) || 'Guest';
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const id = `${slug || 'profile'}-${Date.now().toString(36)}`;
  return {
    id,
    name: cleanName,
    avatarSeed: input.avatarSeed?.trim() || `${slug || 'moviedekho'}-${Math.floor(Math.random() * 10000)}`,
    avatarStyle: input.avatarStyle?.trim() || 'lorelei',
    preferences: {
      locale: input.locale || getStoredLocale(),
    },
  };
}

export function getStoredLocale(): string {
  const cookieLocale = getCookie(LOCALE_COOKIE);
  if (cookieLocale) return cookieLocale;
  const active = getActiveProfile();
  return active.preferences?.locale || 'en-US';
}

export function setStoredLocale(locale: string): void {
  setCookie(LOCALE_COOKIE, locale);
  const profiles = getStoredProfiles();
  const activeId = getActiveProfileId();
  const updated = profiles.map((p) =>
    p.id === activeId ? { ...p, preferences: { ...p.preferences, locale } } : p
  );
  saveStoredProfiles(updated);
}

function defaultWatchlists(): Watchlist[] {
  const now = Date.now();
  return [
    {
      id: 'my-watchlist',
      name: 'My Watchlist',
      items: [],
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function getWatchlists(profileId = getActiveProfileId()): Watchlist[] {
  const raw = safeReadLocal(`${WATCHLISTS_STORAGE_PREFIX}${profileId}`);
  if (!raw) return defaultWatchlists();
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return defaultWatchlists();
    }
    return parsed as Watchlist[];
  } catch {
    return defaultWatchlists();
  }
}

export function saveWatchlists(lists: Watchlist[], profileId = getActiveProfileId()): Watchlist[] {
  const normalized = lists.length > 0 ? lists : defaultWatchlists();
  safeWriteLocal(`${WATCHLISTS_STORAGE_PREFIX}${profileId}`, JSON.stringify(normalized));
  return normalized;
}

export function createWatchlist(name: string, profileId = getActiveProfileId()): Watchlist[] {
  const trimmed = name.trim();
  if (!trimmed) return getWatchlists(profileId);
  const current = getWatchlists(profileId);
  const now = Date.now();
  const id = `${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'list'}-${now.toString(36)}`;
  return saveWatchlists(
    [
      ...current,
      {
        id,
        name: trimmed,
        items: [],
        createdAt: now,
        updatedAt: now,
      },
    ],
    profileId
  );
}

export function deleteWatchlist(listId: string, profileId = getActiveProfileId()): Watchlist[] {
  const current = getWatchlists(profileId);
  if (current.length <= 1) return current;
  return saveWatchlists(
    current.filter((list) => list.id !== listId),
    profileId
  );
}

export function toggleItemInWatchlist(
  listId: string,
  item: Omit<WatchlistItem, 'addedAt'>,
  profileId = getActiveProfileId()
): Watchlist[] {
  const current = getWatchlists(profileId);
  const now = Date.now();
  const next = current.map((list) => {
    if (list.id !== listId) return list;
    const exists = list.items.some((entry) => entry.id === item.id && entry.type === item.type);
    const nextItems = exists
      ? list.items.filter((entry) => !(entry.id === item.id && entry.type === item.type))
      : [{ ...item, addedAt: now }, ...list.items];
    return {
      ...list,
      items: nextItems,
      updatedAt: now,
    };
  });
  return saveWatchlists(next, profileId);
}

export function isItemInWatchlist(
  lists: Watchlist[],
  id: number,
  type: MediaType
): boolean {
  return lists.some((list) => list.items.some((entry) => entry.id === id && entry.type === type));
}

export function countListsContainingItem(
  lists: Watchlist[],
  id: number,
  type: MediaType
): number {
  return lists.filter((list) => list.items.some((entry) => entry.id === id && entry.type === type)).length;
}

export function togglePrimaryWatchlistItem(
  item: Omit<WatchlistItem, 'addedAt'>,
  profileId = getActiveProfileId()
): Watchlist[] {
  const current = getWatchlists(profileId);
  const primary = current[0];
  if (!primary) return current;
  return toggleItemInWatchlist(primary.id, item, profileId);
}

function titleKeyOf(item: Pick<WatchlistItem, 'id' | 'type'>): string {
  return `${item.type}:${item.id}`;
}

/**
 * Likes are their own store. Liking a title and adding it to a watchlist are
 * two independent decisions, so neither one may flip the other.
 */
export function getLikedKeys(profileId = getActiveProfileId()): string[] {
  const raw = safeReadLocal(`${LIKES_STORAGE_PREFIX}${profileId}`);
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === 'string');
  } catch {
    return [];
  }
}

export function saveLikedKeys(keys: string[], profileId = getActiveProfileId()): string[] {
  const unique = [...new Set(keys)];
  safeWriteLocal(`${LIKES_STORAGE_PREFIX}${profileId}`, JSON.stringify(unique));
  return unique;
}

export function isTitleLiked(likes: readonly string[], id: number, type: MediaType): boolean {
  return likes.includes(`${type}:${id}`);
}

export function toggleLikedTitle(
  item: Pick<WatchlistItem, 'id' | 'type'>,
  profileId = getActiveProfileId()
): string[] {
  const key = titleKeyOf(item);
  const current = getLikedKeys(profileId);
  const next = current.includes(key)
    ? current.filter((entry) => entry !== key)
    : [...current, key];
  return saveLikedKeys(next, profileId);
}

export function buildProgressKey(
  type: MediaType,
  id: number,
  season?: number,
  episode?: number
): string {
  if (type === 'tv' && season !== undefined && episode !== undefined) {
    return `tv:${id}:s${season}:e${episode}`;
  }
  return `${type}:${id}`;
}

export function getAllWatchProgress(
  profileId = getActiveProfileId()
): Record<string, WatchProgress> {
  const raw = safeReadLocal(`${PROGRESS_STORAGE_PREFIX}${profileId}`);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Record<string, WatchProgress>;
  } catch {
    return {};
  }
}

export function getWatchProgress(
  type: MediaType,
  id: number,
  season?: number,
  episode?: number,
  profileId = getActiveProfileId()
): WatchProgress | null {
  const all = getAllWatchProgress(profileId);
  const exactKey = buildProgressKey(type, id, season, episode);
  if (all[exactKey]) return all[exactKey];
  if (type === 'tv') {
    const prefix = `tv:${id}:`;
    const latest = Object.values(all)
      .filter((entry) => entry.key.startsWith(prefix))
      .sort((a, b) => b.updatedAt - a.updatedAt)[0];
    return latest ?? null;
  }
  return null;
}

export function saveWatchProgress(
  input: {
    id: number;
    type: MediaType;
    season?: number;
    episode?: number;
    positionSeconds: number;
    durationSeconds: number;
  },
  profileId = getActiveProfileId()
): Record<string, WatchProgress> {
  const all = getAllWatchProgress(profileId);
  const key = buildProgressKey(input.type, input.id, input.season, input.episode);
  const duration = Math.max(1, input.durationSeconds);
  const clampedPos = Math.max(0, Math.min(input.positionSeconds, duration));
  const next: Record<string, WatchProgress> = {
    ...all,
    [key]: {
      key,
      id: input.id,
      type: input.type,
      season: input.season,
      episode: input.episode,
      positionSeconds: clampedPos,
      durationSeconds: duration,
      progressRatio: Math.min(1, Math.max(0, clampedPos / duration)),
      updatedAt: Date.now(),
    },
  };
  safeWriteLocal(`${PROGRESS_STORAGE_PREFIX}${profileId}`, JSON.stringify(next));
  return next;
}

/** Drops one resume marker (Continue Watching "remove" button). */
export function removeWatchProgress(
  key: string,
  profileId = getActiveProfileId()
): Record<string, WatchProgress> {
  const all = getAllWatchProgress(profileId);
  if (!(key in all)) return all;
  const next = { ...all };
  delete next[key];
  safeWriteLocal(`${PROGRESS_STORAGE_PREFIX}${profileId}`, JSON.stringify(next));
  return next;
}

function dedupeWatchlistItems(items: WatchlistItem[]): WatchlistItem[] {
  const seen = new Set<string>();
  const result: WatchlistItem[] = [];
  for (const item of items) {
    const key = `${item.type}:${item.id}`;
    if (!seen.has(key)) {
      seen.add(key);
      result.push(item);
    }
  }
  return result;
}

/**
 * Merges browser-stored guest watchlists and watch progress into the
 * signed-in account's active profile without duplicates, then clears guest data.
 */
export async function mergeGuestLibraryIntoAccount(): Promise<boolean> {
  const owner = currentAccount();
  if (!isBrowser() || !owner || isGuestAccount()) return false;
  const guestLists = readGuestStorage<Watchlist[]>(GUEST_WATCHLISTS_KEY);
  const guestProgress = readGuestStorage<Record<string, WatchProgress>>(GUEST_PROGRESS_KEY);

  const hasListItems = Array.isArray(guestLists) && guestLists.some((l) => l.items.length > 0);
  const hasProgress = guestProgress !== null && Object.keys(guestProgress).length > 0;
  if (!hasListItems && !hasProgress) {
    clearGuestStorage();
    return false;
  }

  const targetProfileId = getActiveProfileId();

  if (hasListItems && guestLists) {
    const accountLists = getWatchlists(targetProfileId);
    const mergedLists = accountLists.map((list) => ({
      ...list,
      items: dedupeWatchlistItems(list.items),
    }));

    for (const gList of guestLists) {
      if (!Array.isArray(gList.items) || gList.items.length === 0) continue;
      const gNameLower = gList.name.trim().toLowerCase();
      const target = mergedLists.find(
        (l) => l.id === gList.id || l.name.trim().toLowerCase() === gNameLower
      );
      if (target) {
        const seen = new Set(target.items.map((item) => `${item.type}:${item.id}`));
        for (const item of gList.items) {
          const itemKey = `${item.type}:${item.id}`;
          if (!seen.has(itemKey)) {
            seen.add(itemKey);
            target.items.push(item);
          }
        }
        target.updatedAt = Math.max(target.updatedAt, gList.updatedAt || Date.now());
      } else if (mergedLists.length < 8) {
        mergedLists.push({
          ...gList,
          items: dedupeWatchlistItems(gList.items),
        });
      }
    }

    saveWatchlists(mergedLists, targetProfileId);
  }

  if (hasProgress && guestProgress) {
    const accountProgress = getAllWatchProgress(targetProfileId);
    const mergedProgress = { ...accountProgress };
    for (const [key, entry] of Object.entries(guestProgress)) {
      if (!mergedProgress[key] || entry.updatedAt > mergedProgress[key].updatedAt) {
        mergedProgress[key] = entry;
      }
    }
    safeWriteLocal(`${PROGRESS_STORAGE_PREFIX}${targetProfileId}`, JSON.stringify(mergedProgress));
  }

  if (!(await accountWritesSucceeded(owner))) return false;
  clearGuestStorage();
  return true;
}

export function getSavedAudioLanguage(): AudioLanguageOptionId | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(AUDIO_LANGUAGE_PREFERENCE_KEY);
    return isAudioLanguageOptionId(raw) ? raw : null;
  } catch {
    return null;
  }
}

export function saveAudioLanguage(language: AudioLanguageOptionId): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(AUDIO_LANGUAGE_PREFERENCE_KEY, language);
  } catch {
    // Storage disabled
  }
}

export interface WatchTitleMeta {
  title: string;
  posterPath: string | null;
}

const MAX_WATCH_TITLE_META_ENTRIES = 100;

export function getWatchTitleMeta(type: MediaType, id: number): WatchTitleMeta | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(WATCH_TITLE_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const entry = parsed[`${type}:${id}`];
    if (!entry || typeof entry !== 'object') return null;
    const record = entry as Record<string, unknown>;
    if (typeof record.title !== 'string' || !record.title) return null;
    const posterPath = typeof record.posterPath === 'string' ? record.posterPath : null;
    return { title: record.title, posterPath };
  } catch {
    return null;
  }
}

export function rememberWatchTitleMeta(type: MediaType, id: number, meta: WatchTitleMeta): void {
  if (!isBrowser() || !meta.title) return;
  try {
    const raw = window.localStorage.getItem(WATCH_TITLE_META_KEY);
    const current = raw ? (JSON.parse(raw) as Record<string, WatchTitleMeta>) : {};
    const safeCurrent = current && typeof current === 'object' && !Array.isArray(current) ? current : {};
    const key = `${type}:${id}`;
    const existing = safeCurrent[key];
    const nextMeta: WatchTitleMeta = {
      title: meta.title,
      posterPath: meta.posterPath ?? existing?.posterPath ?? null,
    };
    delete safeCurrent[key];
    const entries = Object.entries(safeCurrent);
    while (entries.length >= MAX_WATCH_TITLE_META_ENTRIES) {
      entries.shift();
    }
    entries.push([key, nextMeta]);
    window.localStorage.setItem(WATCH_TITLE_META_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Storage disabled
  }
}
