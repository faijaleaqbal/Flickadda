'use client';

import dynamic from 'next/dynamic';
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  currentAccount,
  deleteAccount as deleteAccountClient,
  deleteAccountProfile as deleteAccountProfileClient,
  exportAccountData as exportAccountDataClient,
  isGuestAccount as isGuestAccountClient,
  subscribeAccount,
  type AccountExportBundle,
  type AccountMutationResult,
  type DeleteAccountResponse,
  type DeleteProfileResponse,
} from '@/lib/accountClient';
import {
  DEFAULT_PROFILE,
  GUEST_PROFILE,
  LOCALE_COOKIE,
  buildProgressKey,
  commitProfileSelection,
  countListsContainingItem,
  createNewProfile,
  createWatchlist,
  deleteWatchlist,
  getActiveProfile,
  getActiveProfileId,
  getAllWatchProgress,
  getCookie,
  getStoredLocale,
  getStoredProfiles,
  getWatchlists,
  getProfileChoice,
  getLikedKeys,
  isItemInWatchlist,
  isTitleLiked,
  markProfileSession,
  removeWatchProgress,
  saveStoredProfiles,
  saveWatchProgress,
  setActiveProfileId,
  setStoredLocale,
  syncProfileCookies,
  toggleItemInWatchlist,
  toggleLikedTitle,
  togglePrimaryWatchlistItem,
} from '@/lib/profileStorage';
import type {
  MediaType,
  UserProfile,
  WatchProgress,
  Watchlist,
  WatchlistItem,
} from '@/types/nextmax';
import type { ProfileChoice } from '@/lib/profileStorage';
import type { TitleModalTarget } from './TitleModal';

const DynamicTitleModal = dynamic(
  () => import('./TitleModal').then((mod) => mod.TitleModal),
  { ssr: false }
);

interface StoreSnapshot {
  hydrated: boolean;
  profiles: UserProfile[];
  activeProfileId: string;
  locale: string;
  watchlists: Watchlist[];
  likes: string[];
  watchProgress: Record<string, WatchProgress>;
  profileChoice: ProfileChoice;
}

const SERVER_SNAPSHOT: StoreSnapshot = {
  hydrated: false,
  profiles: [DEFAULT_PROFILE],
  activeProfileId: DEFAULT_PROFILE.id,
  locale: 'en-US',
  watchlists: [],
  likes: [],
  watchProgress: {},
  profileChoice: 'none',
};

let cachedClientSnapshot: StoreSnapshot | null = null;
const storeListeners = new Set<() => void>();
let unsubscribeAccountListener: (() => void) | null = null;

// Auth state helper imported above with accountClient mutations.

export type AuthState = 'signed-out' | 'guest' | 'signed-in';

function readClientSnapshot(): StoreSnapshot {
  if (typeof window === 'undefined') return SERVER_SNAPSHOT;
  if (cachedClientSnapshot) return cachedClientSnapshot;
  const guest = isGuestAccountClient();
  if (!guest && !currentAccount()) {
    cachedClientSnapshot = {
      ...SERVER_SNAPSHOT,
      hydrated: true,
      locale: getCookie(LOCALE_COOKIE) || 'en-US',
    };
    return cachedClientSnapshot;
  }
  const profiles = getStoredProfiles();
  const active = getActiveProfile();
  cachedClientSnapshot = {
    hydrated: true,
    profiles,
    activeProfileId: active.id,
    locale: getStoredLocale(),
    watchlists: getWatchlists(active.id),
    likes: getLikedKeys(active.id),
    watchProgress: getAllWatchProgress(active.id),
    profileChoice: getProfileChoice(),
  };
  return cachedClientSnapshot;
}

function emitStoreChange(): void {
  cachedClientSnapshot = null;
  for (const listener of storeListeners) {
    listener();
  }
}

function subscribeStore(listener: () => void): () => void {
  const wasEmpty = storeListeners.size === 0;
  storeListeners.add(listener);
  if (wasEmpty) {
    if (typeof window !== 'undefined') {
      window.addEventListener('storage', emitStoreChange);
    }
    unsubscribeAccountListener = subscribeAccount(emitStoreChange);
  }
  return () => {
    storeListeners.delete(listener);
    if (storeListeners.size === 0) {
      if (typeof window !== 'undefined') {
        window.removeEventListener('storage', emitStoreChange);
      }
      unsubscribeAccountListener?.();
      unsubscribeAccountListener = null;
    }
  };
}

interface ProfileContextValue {
  authState: AuthState;
  isAuthenticated: boolean;
  isGuestAccount: boolean;
  profiles: UserProfile[];
  activeProfile: UserProfile;
  locale: string;
  hydrated: boolean;
  watchlists: Watchlist[];
  watchProgress: Record<string, WatchProgress>;
  profileChoice: ProfileChoice;
  ambientColor: string;
  setAmbientColor: (color: string) => void;
  selectProfile: (profileId: string) => void;
  updateProfileAvatar: (profileId: string, style: string, seed?: string) => void;
  addProfile: (input: {
    name: string;
    avatarStyle?: string;
    avatarSeed?: string;
  }) => UserProfile;
  deleteProfile: (profileId: string) => Promise<AccountMutationResult<DeleteProfileResponse>>;
  deleteAccount: (confirmation: string) => Promise<AccountMutationResult<DeleteAccountResponse>>;
  exportAccountData: () => Promise<AccountMutationResult<AccountExportBundle>>;
  setLocale: (locale: string) => void;
  continueSession: (profileId?: string) => void;
  isLiked: (id: number, type: MediaType) => boolean;
  getTitleListCount: (id: number, type: MediaType) => number;
  toggleLike: (item: Omit<WatchlistItem, 'addedAt'>) => void;
  toggleListMembership: (
    listId: string,
    item: Omit<WatchlistItem, 'addedAt'>
  ) => void;
  addWatchlist: (name: string) => void;
  removeWatchlist: (listId: string) => void;
  getProgressForTitle: (
    type: MediaType,
    id: number,
    season?: number,
    episode?: number
  ) => WatchProgress | null;
  recordProgress: (input: {
    id: number;
    type: MediaType;
    season?: number;
    episode?: number;
    positionSeconds: number;
    durationSeconds: number;
  }) => void;
  removeProgress: (key: string) => void;
  openTitleModal: (target: TitleModalTarget) => void;
  closeTitleModal: () => void;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function ProfileProvider({
  children,
  isGuestAccount = false,
  isAuthenticated = false,
  accountReady = true,
}: {
  children: React.ReactNode;
  isGuestAccount?: boolean;
  isAuthenticated?: boolean;
  accountReady?: boolean;
}) {
  const authState: AuthState = isGuestAccount
    ? 'guest'
    : isAuthenticated
      ? 'signed-in'
      : 'signed-out';

  const serverSnapshot = useMemo(() => {
    if (isGuestAccount) {
      return {
        ...SERVER_SNAPSHOT,
        profiles: [GUEST_PROFILE],
        activeProfileId: GUEST_PROFILE.id,
      };
    }
    return SERVER_SNAPSHOT;
  }, [isGuestAccount]);

  const rawSnapshot = useSyncExternalStore(
    subscribeStore,
    readClientSnapshot,
    () => serverSnapshot
  );
  const snapshot = accountReady ? rawSnapshot : serverSnapshot;

  const [ambientColor, setAmbientColorState] = useState<string>('#7c3aed');
  const [modalTarget, setModalTarget] = useState<TitleModalTarget | null>(null);

  const setAmbientColor = useCallback((color: string) => {
    const nextColor = color || '#7c3aed';
    setAmbientColorState(nextColor);
    if (typeof document !== 'undefined') {
      document.documentElement.style.setProperty(
        '--ambient-poster-color',
        nextColor
      );
    }
  }, []);

  const activeProfile = useMemo(() => {
    return (
      snapshot.profiles.find((p) => p.id === snapshot.activeProfileId) ??
      snapshot.profiles[0] ??
      DEFAULT_PROFILE
    );
  }, [snapshot.profiles, snapshot.activeProfileId]);

  const selectProfile = useCallback(
    (profileId: string) => {
      const target =
        snapshot.profiles.find((p) => p.id === profileId) ?? DEFAULT_PROFILE;
      // Choosing a profile here counts as answering "who's watching?".
      commitProfileSelection(target, getStoredProfiles());
      emitStoreChange();
    },
    [snapshot.profiles]
  );

  const updateProfileAvatar = useCallback(
    (profileId: string, style: string, seed?: string) => {
      if (authState !== 'signed-in') return;
      const current = getStoredProfiles();
      const next = current.map((profile) =>
        profile.id === profileId
          ? {
              ...profile,
              avatarStyle: style,
              avatarSeed: seed ?? profile.avatarSeed,
            }
          : profile
      );
      saveStoredProfiles(next);
      emitStoreChange();
    },
    [authState]
  );

  const addProfile = useCallback(
    (input: {
      name: string;
      avatarStyle?: string;
      avatarSeed?: string;
    }) => {
      const current = getStoredProfiles();
      if (authState !== 'signed-in' || current.length >= 3) return current[0] ?? DEFAULT_PROFILE;
      const created = createNewProfile({
        name: input.name,
        avatarStyle: input.avatarStyle,
        avatarSeed: input.avatarSeed,
        locale: snapshot.locale,
      });
      saveStoredProfiles([...current, created]);
      setActiveProfileId(created.id);
      syncProfileCookies(created);
      emitStoreChange();
      return created;
    },
    [authState, snapshot.locale]
  );

  const deleteProfile = useCallback(
    async (profileId: string): Promise<AccountMutationResult<DeleteProfileResponse>> => {
      if (authState !== 'signed-in') {
        return {
          ok: false,
          status: 403,
          code: 'FORBIDDEN',
          error: 'Sign in with a MovieDekho account to delete profiles.',
        };
      }
      const result = await deleteAccountProfileClient(profileId);
      if (result.ok) {
        if (getActiveProfileId() === profileId) {
          const fallback =
            result.data.profiles.find((p) => p.id === DEFAULT_PROFILE.id) ??
            result.data.profiles[0] ??
            DEFAULT_PROFILE;
          setActiveProfileId(fallback.id);
          syncProfileCookies(fallback);
        }
        emitStoreChange();
      }
      return result;
    },
    [authState]
  );

  const deleteAccount = useCallback(
    async (confirmation: string): Promise<AccountMutationResult<DeleteAccountResponse>> => {
      if (authState !== 'signed-in') {
        return {
          ok: false,
          status: 403,
          code: 'FORBIDDEN',
          error: 'Guest sessions do not have a permanent account to delete.',
        };
      }
      const result = await deleteAccountClient(confirmation);
      if (result.ok) {
        markProfileSession(false);
        emitStoreChange();
      }
      return result;
    },
    [authState]
  );

  const exportAccountData = useCallback(async (): Promise<AccountMutationResult<AccountExportBundle>> => {
    if (authState === 'signed-out') {
      return {
        ok: false,
        status: 401,
        code: 'UNAUTHORIZED',
        error: 'Sign in or open a guest session to export your data.',
      };
    }
    return exportAccountDataClient();
  }, [authState]);

  const setLocale = useCallback((nextLocale: string) => {
    if (authState !== 'signed-in') return;
    setStoredLocale(nextLocale);
    emitStoreChange();
  }, [authState]);

  const continueSession = useCallback(
    (profileId?: string) => {
      const chosenId = profileId ?? activeProfile.id;
      const chosen =
        snapshot.profiles.find((p) => p.id === chosenId) ?? activeProfile;
      commitProfileSelection(
        {
          ...chosen,
          preferences: {
            ...chosen.preferences,
            locale: snapshot.locale,
          },
        },
        snapshot.profiles
      );
      emitStoreChange();
    },
    [activeProfile, snapshot.locale, snapshot.profiles]
  );

  const isLiked = useCallback(
    (id: number, type: MediaType) => isTitleLiked(snapshot.likes, id, type),
    [snapshot.likes]
  );

  const getTitleListCount = useCallback(
    (id: number, type: MediaType) =>
      countListsContainingItem(snapshot.watchlists, id, type),
    [snapshot.watchlists]
  );

  const toggleLike = useCallback(
    (item: Omit<WatchlistItem, 'addedAt'>) => {
      if (authState === 'signed-out') return;
      toggleLikedTitle(item, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id, authState]
  );

  const toggleListMembership = useCallback(
    (listId: string, item: Omit<WatchlistItem, 'addedAt'>) => {
      if (authState === 'signed-out') return;
      toggleItemInWatchlist(listId, item, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id, authState]
  );

  const addWatchlist = useCallback(
    (name: string) => {
      if (authState === 'signed-out') return;
      createWatchlist(name, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id, authState]
  );

  const removeWatchlist = useCallback(
    (listId: string) => {
      if (authState === 'signed-out') return;
      deleteWatchlist(listId, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id, authState]
  );

  const getProgressForTitle = useCallback(
    (type: MediaType, id: number, season?: number, episode?: number) => {
      if (authState === 'signed-out') return null;
      const all = snapshot.watchProgress;
      const exactKey = buildProgressKey(type, id, season, episode);
      if (all[exactKey]) return all[exactKey];
      if (type === 'tv') {
        const prefix = `tv:${id}:`;
        const latest = Object.values(all)
          .filter((entry) => entry && typeof entry.key === 'string' && entry.key.startsWith(prefix))
          .sort((a, b) => b.updatedAt - a.updatedAt)[0];
        return latest ?? null;
      }
      return null;
    },
    [snapshot.watchProgress, authState]
  );

  const recordProgress = useCallback(
    (input: {
      id: number;
      type: MediaType;
      season?: number;
      episode?: number;
      positionSeconds: number;
      durationSeconds: number;
    }) => {
      if (authState === 'signed-out') return;
      saveWatchProgress(input, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id, authState]
  );

  const removeProgress = useCallback(
    (key: string) => {
      if (authState === 'signed-out') return;
      removeWatchProgress(key, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id, authState]
  );

  const openTitleModal = useCallback((target: TitleModalTarget) => {
    setModalTarget(target);
  }, []);

  const closeTitleModal = useCallback(() => {
    setModalTarget(null);
  }, []);

  const value = useMemo<ProfileContextValue>(
    () => ({
      authState,
      isAuthenticated: isAuthenticated || isGuestAccount,
      isGuestAccount,
      profiles: snapshot.profiles,
      activeProfile,
      locale: snapshot.locale,
      hydrated: snapshot.hydrated,
      watchlists: snapshot.watchlists,
      watchProgress: snapshot.watchProgress,
      profileChoice: snapshot.profileChoice,
      ambientColor,
      setAmbientColor,
      selectProfile,
      updateProfileAvatar,
      addProfile,
      deleteProfile,
      deleteAccount,
      exportAccountData,
      setLocale,
      continueSession,
      isLiked,
      getTitleListCount,
      toggleLike,
      toggleListMembership,
      addWatchlist,
      removeWatchlist,
      getProgressForTitle,
      recordProgress,
      removeProgress,
      openTitleModal,
      closeTitleModal,
    }),
    [
      authState,
      isAuthenticated,
      isGuestAccount,
      snapshot,
      activeProfile,
      ambientColor,
      setAmbientColor,
      selectProfile,
      updateProfileAvatar,
      addProfile,
      deleteProfile,
      deleteAccount,
      exportAccountData,
      setLocale,
      continueSession,
      isLiked,
      getTitleListCount,
      toggleLike,
      toggleListMembership,
      addWatchlist,
      removeWatchlist,
      getProgressForTitle,
      recordProgress,
      removeProgress,
      openTitleModal,
      closeTitleModal,
    ]
  );

  return (
    <ProfileContext.Provider value={value}>
      {children}
      {modalTarget ? (
        <DynamicTitleModal
          target={modalTarget}
          onClose={closeTitleModal}
        />
      ) : null}
    </ProfileContext.Provider>
  );
}

export function useProfile(): ProfileContextValue {
  const ctx = useContext(ProfileContext);
  if (!ctx) {
    throw new Error('useProfile must be used inside ProfileProvider');
  }
  return ctx;
}
