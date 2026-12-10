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
import { subscribeAccount } from '@/lib/accountClient';
import {
  DEFAULT_PROFILE,
  buildProgressKey,
  commitProfileSelection,
  countListsContainingItem,
  createNewProfile,
  createWatchlist,
  deleteWatchlist,
  getActiveProfile,
  getAllWatchProgress,
  getStoredLocale,
  getStoredProfiles,
  getWatchlists,
  getProfileChoice,
  isItemInWatchlist,
  removeWatchProgress,
  saveStoredProfiles,
  saveWatchProgress,
  setActiveProfileId,
  setStoredLocale,
  syncProfileCookies,
  toggleItemInWatchlist,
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
  watchProgress: Record<string, WatchProgress>;
  profileChoice: ProfileChoice;
}

const SERVER_SNAPSHOT: StoreSnapshot = {
  hydrated: false,
  profiles: [DEFAULT_PROFILE],
  activeProfileId: DEFAULT_PROFILE.id,
  locale: 'en-US',
  watchlists: [],
  watchProgress: {},
  profileChoice: 'none',
};

let cachedClientSnapshot: StoreSnapshot | null = null;
const storeListeners = new Set<() => void>();
let unsubscribeAccountListener: (() => void) | null = null;

function readClientSnapshot(): StoreSnapshot {
  if (typeof window === 'undefined') return SERVER_SNAPSHOT;
  if (cachedClientSnapshot) return cachedClientSnapshot;
  const profiles = getStoredProfiles();
  const active = getActiveProfile();
  cachedClientSnapshot = {
    hydrated: true,
    profiles,
    activeProfileId: active.id,
    locale: getStoredLocale(),
    watchlists: getWatchlists(active.id),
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
    isKids?: boolean;
    avatarStyle?: string;
    avatarSeed?: string;
  }) => UserProfile;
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
  initialKids,
  isGuestAccount = false,
}: {
  children: React.ReactNode;
  initialKids: boolean;
  isGuestAccount?: boolean;
}) {
  const serverSnapshot = useMemo(() => initialKids
    ? { ...SERVER_SNAPSHOT, profiles: [{ ...DEFAULT_PROFILE, isKids: true }] }
    : SERVER_SNAPSHOT, [initialKids]);

  const snapshot = useSyncExternalStore(
    subscribeStore,
    readClientSnapshot,
    () => serverSnapshot
  );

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
      if (isGuestAccount) return;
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
    [isGuestAccount]
  );

  const addProfile = useCallback(
    (input: {
      name: string;
      isKids?: boolean;
      avatarStyle?: string;
      avatarSeed?: string;
    }) => {
      const current = getStoredProfiles();
      if (isGuestAccount || current.length >= 3) return current[0] ?? DEFAULT_PROFILE;
      const created = createNewProfile({
        name: input.name,
        isKids: input.isKids,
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
    [isGuestAccount, snapshot.locale]
  );

  const setLocale = useCallback((nextLocale: string) => {
    if (isGuestAccount) return;
    setStoredLocale(nextLocale);
    emitStoreChange();
  }, [isGuestAccount]);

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
    (id: number, type: MediaType) =>
      isItemInWatchlist(snapshot.watchlists, id, type),
    [snapshot.watchlists]
  );

  const getTitleListCount = useCallback(
    (id: number, type: MediaType) =>
      countListsContainingItem(snapshot.watchlists, id, type),
    [snapshot.watchlists]
  );

  const toggleLike = useCallback(
    (item: Omit<WatchlistItem, 'addedAt'>) => {
      if (isGuestAccount) return;
      togglePrimaryWatchlistItem(item, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id, isGuestAccount]
  );

  const toggleListMembership = useCallback(
    (listId: string, item: Omit<WatchlistItem, 'addedAt'>) => {
      if (isGuestAccount) return;
      toggleItemInWatchlist(listId, item, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id, isGuestAccount]
  );

  const addWatchlist = useCallback(
    (name: string) => {
      if (isGuestAccount) return;
      createWatchlist(name, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id, isGuestAccount]
  );

  const removeWatchlist = useCallback(
    (listId: string) => {
      if (isGuestAccount) return;
      deleteWatchlist(listId, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id, isGuestAccount]
  );

  const getProgressForTitle = useCallback(
    (type: MediaType, id: number, season?: number, episode?: number) => {
      if (isGuestAccount) return null;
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
    [snapshot.watchProgress, isGuestAccount]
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
      if (isGuestAccount) return;
      saveWatchProgress(input, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id, isGuestAccount]
  );

  const removeProgress = useCallback(
    (key: string) => {
      if (isGuestAccount) return;
      removeWatchProgress(key, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id, isGuestAccount]
  );

  const openTitleModal = useCallback((target: TitleModalTarget) => {
    setModalTarget(target);
  }, []);

  const closeTitleModal = useCallback(() => {
    setModalTarget(null);
  }, []);

  const value = useMemo<ProfileContextValue>(
    () => ({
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
      isGuestAccount,
      snapshot,
      activeProfile,
      ambientColor,
      setAmbientColor,
      selectProfile,
      updateProfileAvatar,
      addProfile,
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
