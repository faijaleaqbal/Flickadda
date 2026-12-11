'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AVATAR_STYLES, buildAvatarUrl } from '@/data/avatars';
import { AddIcon, CheckIcon, ChevronDownIcon } from './icons';
import { useProfile } from './ProfileProvider';

const NAV_ITEMS = [
  { href: '/', label: 'HOME' },
  { href: '/movies', label: 'MOVIES' },
  { href: '/shows', label: 'SHOWS' },
  { href: '/anime', label: 'ANIME' },
  { href: '/kids', label: 'KIDS' },
  { href: '/my-list', label: 'MY LIST' },
  { href: '/search', label: 'SEARCH' },
] as const;

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    authState,
    isGuestAccount,
    profiles,
    activeProfile,
    selectProfile,
    updateProfileAvatar,
    addProfile,
  } = useProfile();
  const [isSolid, setIsSolid] = useState(false);
  const [showAvatars, setShowAvatars] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newKids, setNewKids] = useState(false);
  const [guestBusy, setGuestBusy] = useState(false);
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const onScroll = () => {
      setIsSolid(window.scrollY > 24);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const el = detailsRef.current;
      if (el && el.open && !el.contains(event.target as Node)) {
        el.open = false;
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      const el = detailsRef.current;
      if (event.key === 'Escape' && el && el.open) {
        el.open = false;
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleCreateProfile = (event: React.FormEvent) => {
    event.preventDefault();
    if (!newName.trim()) return;
    addProfile({ name: newName, isKids: newKids });
    setNewName('');
    setNewKids(false);
    setShowAddForm(false);
  };

  const handleGuestContinue = async () => {
    if (guestBusy) return;
    setGuestBusy(true);
    try {
      const response = await fetch('/api/auth/guest', {
        method: 'POST',
        headers: { 'X-FlickAdda-Login': '1' },
      });
      if (response.ok) {
        location.reload();
        return;
      }
      router.push('/login');
    } catch {
      router.push('/login');
    } finally {
      setGuestBusy(false);
    }
  };

  const closeMenu = () => {
    if (detailsRef.current) detailsRef.current.open = false;
  };

  const quickAvatars = AVATAR_STYLES.slice(20, 32);
  const displayName = isGuestAccount ? 'Guest' : activeProfile?.name || 'Profile';

  return (
    <header className="site-header" data-solid={isSolid ? 'true' : 'false'}>
      <div className="header-inner">
        <Link href="/" className="brand brand-logo-only" aria-label="Home">
          <span className="brand-mark">
            <Image
              src="/assets/brand/flickadda-mark.svg"
              alt="FlickAdda"
              width={40}
              height={40}
            />
          </span>
        </Link>

        <nav className="nav-links" aria-label="Primary">
          {NAV_ITEMS.map((item) => {
            const isActive =
              item.href === '/'
                ? pathname === '/'
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'page' : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {authState === 'signed-out' ? (
          <div className="header-auth-actions">
            <Link href="/login" className="btn btn-ghost header-auth-btn">
              Sign in
            </Link>
            <button
              type="button"
              className="btn btn-primary header-auth-btn"
              onClick={handleGuestContinue}
              disabled={guestBusy}
            >
              {guestBusy ? 'Opening…' : 'Continue as Guest'}
            </button>
          </div>
        ) : (
        <details className="profile-picker" ref={detailsRef}>
          <summary
            className="profile-menu-trigger"
            aria-label={`Profile menu for ${displayName}`}
          >
            <Image
              src={buildAvatarUrl(
                activeProfile.avatarSeed,
                activeProfile.avatarStyle
              )}
              alt=""
              className="profile-menu-avatar"
              width={30}
              height={30}
            />
            <span className="profile-menu-name">{displayName}</span>
            <ChevronDownIcon className="profile-menu-chevron" />
          </summary>

          <div className="profile-menu-panel">
            <div className="profile-menu-head">
              <h3>{isGuestAccount ? 'Guest session' : 'Who’s watching?'}</h3>
              {isGuestAccount ? (
                <>
                  <Link
                    href="/my-list"
                    className="profile-menu-manage"
                    onClick={closeMenu}
                  >
                    My List &amp; Continue Watching
                  </Link>
                  <Link
                    href="/login"
                    className="profile-menu-manage"
                    onClick={closeMenu}
                  >
                    24h session · saved in this browser · Sign in
                  </Link>
                </>
              ) : (
                <Link
                  href="/profiles"
                  className="profile-menu-manage"
                  onClick={closeMenu}
                >
                  Manage profiles, language and Kids mode
                </Link>
              )}
            </div>

            {!isGuestAccount && (
              <div className="profile-card-grid">
                {profiles.map((profile) => {
                  const isSelected = profile.id === activeProfile.id;
                  return (
                    <button
                      key={profile.id}
                      type="button"
                      className="profile-mini-card"
                      aria-pressed={isSelected}
                      onClick={() => selectProfile(profile.id)}
                    >
                      <span className="profile-mini-avatar-wrap">
                        <Image
                          src={buildAvatarUrl(
                            profile.avatarSeed,
                            profile.avatarStyle
                          )}
                          alt={profile.name}
                          width={68}
                          height={68}
                        />
                        {isSelected && (
                          <span className="profile-mini-badge" aria-hidden="true">
                            <CheckIcon size={14} />
                          </span>
                        )}
                      </span>
                      <span className="profile-mini-name">{profile.name}</span>
                      {profile.isKids && (
                        <span className="profile-kids-tag">Kids</span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {!isGuestAccount && (
              <Link href="/my-list#history" className="profile-menu-manage" onClick={closeMenu}>
                Watch history
              </Link>
            )}
            <form
              method="post"
              action="/api/auth/logout"
            >
              <button type="submit" className="profile-menu-secondary-btn">
                {isGuestAccount ? 'End guest session' : 'Sign out'}
              </button>
            </form>

            {!isGuestAccount && (
              <>
                <button
                  type="button"
                  className="profile-menu-secondary-btn"
                  aria-expanded={showAvatars}
                  onClick={() => setShowAvatars((prev) => !prev)}
                >
                  Change avatar
                </button>

                {showAvatars && (
                  <div className="profile-avatar-choices">
                    {quickAvatars.map((style) => (
                      <button
                        key={style.id}
                        type="button"
                        className="profile-avatar-choice"
                        aria-pressed={activeProfile.avatarStyle === style.id}
                        onClick={() =>
                          updateProfileAvatar(
                            activeProfile.id,
                            style.id,
                            activeProfile.avatarSeed === 'flickadda-default'
                              ? style.id
                              : activeProfile.avatarSeed
                          )
                        }
                      >
                        <Image
                          src={buildAvatarUrl(
                            activeProfile.avatarSeed === 'flickadda-default'
                              ? style.id
                              : activeProfile.avatarSeed,
                            style.id
                          )}
                          alt={style.name}
                          width={44}
                          height={44}
                        />
                        <span>{style.name}</span>
                      </button>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  className="profile-menu-add-btn" disabled={profiles.length >= 3}
                  aria-expanded={showAddForm}
                  onClick={() => setShowAddForm((prev) => !prev)}
                >
                  <AddIcon size={18} />
                  <span>{profiles.length >= 3 ? '3 of 3 profiles' : 'Add profile'}</span>
                </button>

                {showAddForm && profiles.length < 3 && (
                  <form className="profile-add-form" onSubmit={handleCreateProfile}>
                    <input
                      type="text"
                      maxLength={64} value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Profile name"
                      aria-label="Profile name"
                    />
                    <label className="profile-kids-toggle">
                      <input
                        type="checkbox"
                        checked={newKids}
                        onChange={(e) => setNewKids(e.target.checked)}
                      />
                      <span>Kids profile (G/PG &amp; TV-Y–TV-PG)</span>
                    </label>
                    <button type="submit" className="btn btn-primary">
                      Create profile
                    </button>
                  </form>
                )}
              </>
            )}
          </div>
        </details>
        )}
      </div>
    </header>
  );
}
