'use client';

import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { AVATAR_STYLES, UI_LOCALES, buildAvatarUrl } from '@/data/avatars';
import type { AvatarStyleCategory, UserProfile } from '@/types/nextmax';
import { AccountDangerZone } from './AccountDangerZone';
import {
  AddIcon,
  ArrowForwardIcon,
  CheckIcon,
  ChevronDownIcon,
  TrashIcon,
} from './icons';
import { useProfile } from './ProfileProvider';

interface ProfileGateProps {
  nextHref?: string;
}

type GalleryFilter = 'All' | AvatarStyleCategory;

function sanitizeNextPath(raw: string | undefined): string {
  if (!raw || !raw.startsWith('/') || /^\/{2,}/.test(raw) || raw.includes('\\')) return '/';
  if ([...raw].some((char) => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127)) return '/';
  const base = 'https://moviedekho.invalid';
  try {
    const target = new URL(raw, base);
    if (target.origin !== base || /^\/{2,}/.test(target.pathname) || target.pathname === '/profiles') {
      return '/';
    }
    return target.pathname + target.search + target.hash;
  } catch {
    return '/';
  }
}

export function ProfileGate({ nextHref = '/' }: ProfileGateProps) {
  const router = useRouter();
  const {
    isGuestAccount,
    profiles,
    activeProfile,
    locale,
    selectProfile,
    updateProfileAvatar,
    addProfile,
    deleteProfile,
    setLocale,
    continueSession,
  } = useProfile();

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');

  const [confirmDeleteTarget, setConfirmDeleteTarget] =
    useState<UserProfile | null>(null);
  const [deletingProfileId, setDeletingProfileId] = useState<string | null>(
    null
  );
  const [profileDeleteError, setProfileDeleteError] = useState<string | null>(
    null
  );
  const [profileDeleteNotice, setProfileDeleteNotice] = useState<string | null>(
    null
  );

  const [showGallery, setShowGallery] = useState(false);
  const [galleryFilter, setGalleryFilter] =
    useState<GalleryFilter>('Characters');
  const [styleQuery, setStyleQuery] = useState('');

  const counts = useMemo(() => {
    let minimalist = 0;
    let characters = 0;
    let scenes = 0;
    for (const style of AVATAR_STYLES) {
      if (style.category === 'Minimalist') minimalist += 1;
      else if (style.category === 'Characters') characters += 1;
      else if (style.category === 'Scenes') scenes += 1;
    }
    return {
      All: AVATAR_STYLES.length,
      Minimalist: minimalist,
      Characters: characters,
      Scenes: scenes,
    };
  }, []);

  const filteredStyles = useMemo(() => {
    const q = styleQuery.trim().toLowerCase();
    return AVATAR_STYLES.filter((style) => {
      if (galleryFilter !== 'All' && style.category !== galleryFilter) {
        return false;
      }
      if (q && !style.name.toLowerCase().includes(q) && !style.id.includes(q)) {
        return false;
      }
      return true;
    });
  }, [galleryFilter, styleQuery]);

  const handleCreateSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!newName.trim()) return;
    addProfile({
      name: newName,
      avatarStyle: activeProfile.avatarStyle,
    });
    setNewName('');
    setShowCreate(false);
    setProfileDeleteNotice(null);
  };

  const handleRequestDeleteProfile = (profile: UserProfile) => {
    if (isGuestAccount || profile.id === 'default' || deletingProfileId) return;
    setConfirmDeleteTarget(profile);
    setProfileDeleteError(null);
    setProfileDeleteNotice(null);
  };

  const handleCancelDeleteProfile = () => {
    if (deletingProfileId) return;
    setConfirmDeleteTarget(null);
    setProfileDeleteError(null);
  };

  const handleConfirmDeleteProfile = async () => {
    if (!confirmDeleteTarget || deletingProfileId) return;
    const target = confirmDeleteTarget;
    setDeletingProfileId(target.id);
    setProfileDeleteError(null);
    try {
      const result = await deleteProfile(target.id);
      if (!result.ok) {
        setProfileDeleteError(result.error);
        return;
      }
      setConfirmDeleteTarget(null);
      setProfileDeleteNotice(`Profile “${target.name}” was deleted.`);
    } finally {
      setDeletingProfileId(null);
    }
  };

  const handleContinue = () => {
    continueSession(activeProfile.id);
    router.push(sanitizeNextPath(nextHref));
  };

  return (
    <div className="profile-entry">
      <div className="profile-entry-texture" aria-hidden="true" />

      <section
        className="profile-entry-panel"
        aria-labelledby="profile-entry-title"
      >
        <div className="profile-entry-top">
          <span className="profile-entry-brand">
            <Image
              src="/assets/brand/moviedekho-mark.svg"
              alt="MovieDekho"
              width={42}
              height={42}
            />
          </span>

          <div className="profile-entry-locale">
            <label htmlFor="profile-locale-select">Language</label>
            <select
              id="profile-locale-select"
              aria-label="Select language"
              value={locale}
              onChange={(event) => setLocale(event.target.value)}
            >
              {UI_LOCALES.map((loc) => (
                <option key={loc.code} value={loc.code}>
                  {loc.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <h1 id="profile-entry-title">Who&apos;s watching?</h1>

        <div className="profile-entry-grid">
          {profiles.map((profile) => {
            const isSelected = profile.id === activeProfile.id;
            const isDefaultProfile = profile.id === 'default';
            return (
              <div key={profile.id} className="flex flex-col gap-2">
                <button
                  type="button"
                  className="profile-entry-card w-full"
                  aria-pressed={isSelected}
                  onClick={() => selectProfile(profile.id)}
                >
                  <span className="profile-entry-avatar">
                    <Image
                      src={buildAvatarUrl(profile.avatarSeed, profile.avatarStyle)}
                      alt={profile.name}
                      width={92}
                      height={92}
                    />
                    {isSelected && (
                      <span className="profile-entry-selected" aria-hidden="true">
                        <CheckIcon size={16} />
                      </span>
                    )}
                  </span>
                  <span className="profile-entry-card-name">{profile.name}</span>
                </button>

                {!isGuestAccount && (
                  isDefaultProfile ? (
                    <button
                      type="button"
                      disabled
                      aria-label="Primary profile cannot be deleted"
                      title="Primary profile cannot be deleted"
                      className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-xs font-medium text-[#b2b7c9] opacity-65 cursor-not-allowed"
                    >
                      Primary
                    </button>
                  ) : (
                    <button
                      type="button"
                      aria-label={`Delete profile ${profile.name}`}
                      disabled={Boolean(deletingProfileId)}
                      onClick={() => handleRequestDeleteProfile(profile)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-red-400/30 bg-red-950/25 px-2.5 py-1.5 text-xs font-semibold text-[#fecaca] hover:bg-red-900/45 disabled:opacity-50 cursor-pointer transition-colors"
                    >
                      <TrashIcon size={14} />
                      <span>Delete</span>
                    </button>
                  )
                )}
              </div>
            );
          })}

          {!isGuestAccount && (
            <button
              type="button"
              className="profile-entry-add"
              disabled={profiles.length >= 3}
              aria-expanded={showCreate}
              onClick={() => setShowCreate((prev) => !prev)}
            >
              <span className="profile-entry-add-icon" aria-hidden="true">
                <AddIcon size={20} />
              </span>
              <span>{profiles.length >= 3 ? '3 of 3 profiles' : 'Add profile'}</span>
            </button>
          )}
        </div>

        {!isGuestAccount && confirmDeleteTarget && (
          <div
            role="alertdialog"
            aria-labelledby="profile-delete-confirm-title"
            aria-describedby="profile-delete-confirm-desc"
            className="rounded-2xl border border-red-400/35 bg-red-950/25 p-4 flex flex-col gap-3"
          >
            <div className="flex flex-col gap-1">
              <h2
                id="profile-delete-confirm-title"
                className="text-base font-bold text-[#fecaca] m-0"
              >
                Delete profile &ldquo;{confirmDeleteTarget.name}&rdquo;?
              </h2>
              <p
                id="profile-delete-confirm-desc"
                className="text-sm text-[#f7f7fb] m-0"
              >
                This permanently deletes the &ldquo;{confirmDeleteTarget.name}&rdquo;
                profile along with its watchlists, likes, and playback progress.
                Your primary profile and account will remain intact.
              </p>
            </div>

            {profileDeleteError && (
              <div
                role="alert"
                className="rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2 text-sm text-[#fecaca]"
              >
                {profileDeleteError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={Boolean(deletingProfileId)}
                aria-busy={deletingProfileId === confirmDeleteTarget.id}
                onClick={handleConfirmDeleteProfile}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-red-500/50 bg-[#b91c1c] px-5 py-2.5 text-xs font-bold uppercase tracking-[0.1em] text-white hover:bg-[#991b1b] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-colors"
              >
                <TrashIcon size={15} />
                <span>
                  {deletingProfileId === confirmDeleteTarget.id
                    ? 'Deleting…'
                    : 'Delete profile'}
                </span>
              </button>
              <button
                type="button"
                disabled={Boolean(deletingProfileId)}
                onClick={handleCancelDeleteProfile}
                className="btn btn-ghost text-xs py-2.5 px-5 disabled:opacity-50"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {profileDeleteNotice && (
          <p
            role="status"
            className="m-0 rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-2.5 text-sm text-[#86efac]"
          >
            {profileDeleteNotice}
          </p>
        )}

        {!isGuestAccount && showCreate && profiles.length < 3 && (
          <form className="profile-entry-create" onSubmit={handleCreateSubmit}>
            <div className="profile-entry-create-row">
              <div className="profile-entry-field">
                <label htmlFor="new-profile-name">Profile name</label>
                <input
                  id="new-profile-name" maxLength={64}
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Enter a name"
                />
              </div>
              <button type="submit" className="btn btn-primary">
                CREATE PROFILE
              </button>
            </div>
          </form>
        )}

        <div className="profile-entry-actions">
          {!isGuestAccount && (
            <button
              type="button"
              className="profile-entry-avatar-action"
              aria-expanded={showGallery}
              onClick={() => setShowGallery((prev) => !prev)}
            >
              <Image
                src={buildAvatarUrl(
                  activeProfile.avatarSeed,
                  activeProfile.avatarStyle
                )}
                alt=""
                width={30}
                height={30}
              />
              <span>Choose an avatar</span>
              <ChevronDownIcon size={18} />
            </button>
          )}

          <button
            type="button"
            className="btn btn-primary profile-entry-continue"
            onClick={handleContinue}
          >
            <span>{activeProfile.id === 'default' ? 'Continue' : `Continue as ${activeProfile.name}`}</span>
            <ArrowForwardIcon size={18} />
          </button>

          <form
            method="post"
            action="/api/auth/logout"
          >
            <button type="submit" className="btn btn-ghost">Sign out</button>
          </form>
        </div>

        {!isGuestAccount && showGallery && (
          <div className="avatar-gallery" aria-label="Avatar style gallery">
            <div className="avatar-gallery-controls">
              <input
                type="search"
                className="avatar-gallery-search"
                value={styleQuery}
                onChange={(e) => setStyleQuery(e.target.value)}
                placeholder={`Search ${AVATAR_STYLES.length} styles`}
                aria-label={`Search ${AVATAR_STYLES.length} styles`}
              />

              <div className="avatar-gallery-tabs" role="group" aria-label="Avatar categories">
                {(['All', 'Minimalist', 'Characters', 'Scenes'] as const).map(
                  (category) => (
                    <button
                      key={category}
                      type="button"
                      className="avatar-gallery-tab"
                      aria-pressed={galleryFilter === category}
                      onClick={() => setGalleryFilter(category)}
                    >
                      {category} {counts[category]}
                    </button>
                  )
                )}
              </div>
            </div>

            <div className="avatar-gallery-grid">
              {filteredStyles.map((style) => {
                const isCurrent = activeProfile.avatarStyle === style.id;
                const previewSeed =
                  activeProfile.avatarSeed === 'moviedekho-default' &&
                  style.id !== 'lorelei'
                    ? style.id
                    : activeProfile.avatarSeed;

                return (
                  <button
                    key={style.id}
                    type="button"
                    className="avatar-gallery-item"
                    aria-pressed={isCurrent}
                    onClick={() =>
                      updateProfileAvatar(
                        activeProfile.id,
                        style.id,
                        style.id === 'lorelei' &&
                          activeProfile.id === 'default'
                          ? 'moviedekho-default'
                          : style.id
                      )
                    }
                  >
                    <Image
                      src={buildAvatarUrl(previewSeed, style.id)}
                      alt={style.name}
                      width={56}
                      height={56}
                      loading="lazy"
                    />
                    <strong>{style.name}</strong>
                    <span>{style.license}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <p className="profile-entry-footnote">
          Profiles keep separate watchlists, ratings and playback progress on this
          account.
        </p>

        <AccountDangerZone />
      </section>
    </div>
  );
}
