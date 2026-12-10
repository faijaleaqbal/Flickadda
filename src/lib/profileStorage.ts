import type {
  MediaType,
  UserProfile,
  WatchProgress,
  Watchlist,
  WatchlistItem,
} from '@/types/nextmax';

export const PROFILE_SESSION_KEY = 'flickadda:profile-session:v1';
export const PROFILES_STORAGE_KEY = 'flickadda:profiles:v1';
export const ACTIVE_PROFILE_KEY = 'flickadda:active-profile:v1';
export const WATCHLISTS_STORAGE_PREFIX = 'flickadda:watchlists:v1:';
export const PROGRESS_STORAGE_PREFIX = 'flickadda:progress:v1:';
export const PROFILE_SKIP_KEY = 'flickadda:profile-skip:v1';
export const PROFILE_MODE_COOKIE = 'flickadda_profile_mode';
export const LOCALE_COOKIE = 'flickadda_locale';

export const DEFAULT_PROFILE: UserProfile = {
  id: 'default',
  name: 'You',
  avatarSeed: 'flickadda-default',
  avatarStyle: 'lorelei',
  isKids: false,
  preferences: {
    locale: 'en-US',
  },
};

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof document !== 'undefined';
}

function safeReadLocal(key: string): string | null {
  if (!isBrowser()) return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeWriteLocal(key: string, value: string): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Ignore storage quota / privacy mode failures
  }
}

export function getCookie(name: string): string | null {
  if (!isBrowser()) return null;
  try {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const match = document.cookie.match(new RegExp(`(?:^|; )${escaped}=([^;]*)`));
    return match ? decodeURIComponent(match[1]) : null;
  } catch {
    return null;
  }
}

export function setCookie(name: string, value: string, maxAgeSeconds = 60 * 60 * 24 * 365): void {
  if (!isBrowser()) return;
  try {
    document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${maxAgeSeconds}; SameSite=Lax`;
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

/** The visitor explicitly skipped profile selection ("continue as guest"). */
export function hasSkippedProfile(): boolean {
  return safeReadLocal(PROFILE_SKIP_KEY) === '1';
}

export function markProfileSkipped(): void {
  safeWriteLocal(PROFILE_SKIP_KEY, '1');
  syncProfileCookies(DEFAULT_PROFILE);
}

export function clearProfileSkip(): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.removeItem(PROFILE_SKIP_KEY);
  } catch {
    // Ignore storage failures
  }
}

/**
 * Whether this browser has already answered "who's watching?". A stored
 * profile list means a profile was committed; the skip flag means the visitor
 * chose guest mode. Nothing stored means we have never asked.
 */
export function getProfileChoice(): ProfileChoice {
  if (hasSkippedProfile()) return 'guest';
  return safeReadLocal(PROFILES_STORAGE_KEY) ? 'profile' : 'none';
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
  const stored = safeReadLocal(ACTIVE_PROFILE_KEY);
  return stored && stored.trim().length > 0 ? stored : DEFAULT_PROFILE.id;
}

export function setActiveProfileId(profileId: string): void {
  safeWriteLocal(ACTIVE_PROFILE_KEY, profileId);
}

export function getActiveProfile(): UserProfile {
  const profiles = getStoredProfiles();
  const activeId = getActiveProfileId();
  return profiles.find((p) => p.id === activeId) ?? profiles[0] ?? DEFAULT_PROFILE;
}

export function syncProfileCookies(profile: UserProfile): void {
  setCookie(PROFILE_MODE_COOKIE, profile.isKids ? 'kids' : 'regular');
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
  clearProfileSkip();
  return nextProfiles;
}

export function createNewProfile(input: {
  name: string;
  isKids?: boolean;
  avatarStyle?: string;
  avatarSeed?: string;
  locale?: string;
}): UserProfile {
  const cleanName = input.name.trim() || 'Guest';
  const slug = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const id = `${slug || 'profile'}-${Date.now().toString(36)}`;
  return {
    id,
    name: cleanName,
    avatarSeed: input.avatarSeed?.trim() || `${slug || 'flickadda'}-${Math.floor(Math.random() * 10000)}`,
    avatarStyle: input.avatarStyle?.trim() || 'lorelei',
    isKids: Boolean(input.isKids),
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
