'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { AVATAR_STYLES, UI_LOCALES, buildAvatarUrl } from '@/data/avatars';
import type { AvatarStyleCategory } from '@/types/nextmax';
import {
  AddIcon,
  ArrowForwardIcon,
  CheckIcon,
  ChevronDownIcon,
  SmileyIcon,
} from './icons';
import { useProfile } from './ProfileProvider';

interface ProfileGateProps {
  nextHref?: string;
}

type GalleryFilter = 'All' | AvatarStyleCategory;

function sanitizeNextPath(raw: string | undefined): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.includes('\\')) return '/';
  if ([...raw].some((char) => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127)) return '/';
  const base = 'https://flickadda.invalid';
  const target = new URL(raw, base);
  if (target.origin !== base || target.pathname === '/profiles') return '/';
  return target.pathname + target.search + target.hash;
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
    setLocale,
    continueSession,
  } = useProfile();

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newIsKids, setNewIsKids] = useState(false);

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
      isKids: newIsKids,
      avatarStyle: activeProfile.avatarStyle,
    });
    setNewName('');
    setNewIsKids(false);
    setShowCreate(false);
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
            <img
              src="/assets/brand/flickadda-mark.svg"
              alt="FlickAdda"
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
            return (
              <button
                key={profile.id}
                type="button"
                className="profile-entry-card"
                aria-pressed={isSelected}
                onClick={() => selectProfile(profile.id)}
              >
                <span className="profile-entry-avatar">
                  <img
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
                {profile.isKids && (
                  <span className="profile-kids-tag">Kids</span>
                )}
              </button>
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

            <label className="profile-entry-kids">
              <input
                type="checkbox"
                checked={newIsKids}
                onChange={(e) => setNewIsKids(e.target.checked)}
                style={{ marginTop: 3, accentColor: 'var(--accent)' }}
              />
              <SmileyIcon size={20} style={{ flexShrink: 0, marginTop: 1 }} />
              <div className="profile-entry-kids-text">
                <strong>Kids profile</strong>
                <span>
                  Only certified G/PG films and TV-Y through TV-PG titles are
                  shown.
                </span>
              </div>
            </label>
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
              <img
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
            onSubmit={async (event) => {
              event.preventDefault();
              try {
                await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
              } finally {
                location.assign('/login');
              }
            }}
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
                  activeProfile.avatarSeed === 'flickadda-default' &&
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
                          ? 'flickadda-default'
                          : style.id
                      )
                    }
                  >
                    <img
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
          Kids profiles use a curated allowlist with age certifications and genre
          checks. These filters are not a guarantee of suitability.
        </p>
      </section>
    </div>
  );
}
