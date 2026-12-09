'use client';

import { usePathname, useRouter } from 'next/navigation';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  DEFAULT_PROFILE,
  commitProfileSelection,
  countListsContainingItem,
  createNewProfile,
  createWatchlist,
  deleteWatchlist,
  getActiveProfile,
  getAllWatchProgress,
  getStoredLocale,
  getStoredProfiles,
  getWatchProgress,
  getWatchlists,
  hasProfileSession,
  isItemInWatchlist,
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
import { TitleModal, type TitleModalTarget } from './TitleModal';

const PUBLIC_NO_GATE_PREFIXES = ['/profiles', '/credits', '/privacy', '/terms', '/dmca'];

interface StoreSnapshot {
  hydrated: boolean;
  profiles: UserProfile[];
  activeProfileId: string;
  locale: string;
  sessionActive: boolean;
  watchlists: Watchlist[];
  watchProgress: Record<string, WatchProgress>;
}

const SERVER_SNAPSHOT: StoreSnapshot = {
  hydrated: false,
  profiles: [DEFAULT_PROFILE],
  activeProfileId: DEFAULT_PROFILE.id,
  locale: 'en-US',
  sessionActive: true,
  watchlists: [],
  watchProgress: {},
};

let cachedClientSnapshot: StoreSnapshot | null = null;
const storeListeners = new Set<() => void>();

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
    sessionActive: hasProfileSession(),
    watchlists: getWatchlists(active.id),
    watchProgress: getAllWatchProgress(active.id),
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
  storeListeners.add(listener);
  const onStorage = () => emitStoreChange();
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', onStorage);
  }
  return () => {
    storeListeners.delete(listener);
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', onStorage);
    }
  };
}

interface ProfileContextValue {
  profiles: UserProfile[];
  activeProfile: UserProfile;
  locale: string;
  sessionActive: boolean;
  hydrated: boolean;
  watchlists: Watchlist[];
  watchProgress: Record<string, WatchProgress>;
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
  openTitleModal: (target: TitleModalTarget) => void;
  closeTitleModal: () => void;
}

const ProfileContext = createContext<ProfileContextValue | null>(null);

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  const snapshot = useSyncExternalStore(
    subscribeStore,
    readClientSnapshot,
    () => SERVER_SNAPSHOT
  );

  const [ambientColor, setAmbientColorState] = useState<string>('#ff1900');
  const [modalTarget, setModalTarget] = useState<TitleModalTarget | null>(null);

  useEffect(() => {
    if (!snapshot.hydrated) return;
    const bypassGate = PUBLIC_NO_GATE_PREFIXES.some((prefix) =>
      pathname.startsWith(prefix)
    );
    if (!snapshot.sessionActive && !bypassGate) {
      const search =
        typeof window !== 'undefined' ? window.location.search : '';
      const nextUrl = `${pathname}${search}`;
      router.replace(`/profiles?next=${encodeURIComponent(nextUrl || '/')}`);
    }
  }, [pathname, router, snapshot.hydrated, snapshot.sessionActive]);

  const setAmbientColor = useCallback((color: string) => {
    const nextColor = color || '#ff1900';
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
      setActiveProfileId(target.id);
      syncProfileCookies(target);
      emitStoreChange();
    },
    [snapshot.profiles]
  );

  const updateProfileAvatar = useCallback(
    (profileId: string, style: string, seed?: string) => {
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
    []
  );

  const addProfile = useCallback(
    (input: {
      name: string;
      isKids?: boolean;
      avatarStyle?: string;
      avatarSeed?: string;
    }) => {
      const created = createNewProfile({
        name: input.name,
        isKids: input.isKids,
        avatarStyle: input.avatarStyle,
        avatarSeed: input.avatarSeed,
        locale: snapshot.locale,
      });
      const current = getStoredProfiles();
      saveStoredProfiles([...current, created]);
      setActiveProfileId(created.id);
      syncProfileCookies(created);
      emitStoreChange();
      return created;
    },
    [snapshot.locale]
  );

  const setLocale = useCallback((nextLocale: string) => {
    setStoredLocale(nextLocale);
    emitStoreChange();
  }, []);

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
      togglePrimaryWatchlistItem(item, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id]
  );

  const toggleListMembership = useCallback(
    (listId: string, item: Omit<WatchlistItem, 'addedAt'>) => {
      toggleItemInWatchlist(listId, item, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id]
  );

  const addWatchlist = useCallback(
    (name: string) => {
      createWatchlist(name, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id]
  );

  const removeWatchlist = useCallback(
    (listId: string) => {
      deleteWatchlist(listId, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id]
  );

  const getProgressForTitle = useCallback(
    (type: MediaType, id: number, season?: number, episode?: number) => {
      return getWatchProgress(type, id, season, episode, activeProfile.id);
    },
    [activeProfile.id]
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
      saveWatchProgress(input, activeProfile.id);
      emitStoreChange();
    },
    [activeProfile.id]
  );

  const openTitleModal = useCallback((target: TitleModalTarget) => {
    setModalTarget(target);
  }, []);

  const closeTitleModal = useCallback(() => {
    setModalTarget(null);
  }, []);

  const value = useMemo<ProfileContextValue>(
    () => ({
      profiles: snapshot.profiles,
      activeProfile,
      locale: snapshot.locale,
      sessionActive: snapshot.sessionActive,
      hydrated: snapshot.hydrated,
      watchlists: snapshot.watchlists,
      watchProgress: snapshot.watchProgress,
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
      openTitleModal,
      closeTitleModal,
    }),
    [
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
      openTitleModal,
      closeTitleModal,
    ]
  );

  return (
    <ProfileContext.Provider value={value}>
      {children}
      <TitleModal
        target={modalTarget}
        onClose={closeTitleModal}
        onSelectTitle={(nextTarget) => setModalTarget(nextTarget)}
      />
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
