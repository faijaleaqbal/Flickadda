'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useSavedTitle } from './useSavedTitle';
import { rankedPosterSources } from '@/lib/rankedPoster';
import { titlePath } from '@/lib/slug';
import { hasLegacyCatalogueId, legacyCatalogueId } from '@/lib/legacyCatalogue';
import type { Watchlist, WatchlistItem } from '@/types/nextmax';
import { WatchHistory } from './WatchHistory';
import { ContinueWatching } from '@/components/sites/nextmax/ContinueWatching';
import { EmptyState } from '@/components/sites/nextmax/EmptyState';
import { MediaImage } from '@/components/sites/nextmax/MediaImage';
import { CloseIcon } from '@/components/sites/nextmax/icons';
import { ProfileGate } from '@/components/sites/nextmax/ProfileGate';
import { useProfile } from '@/components/sites/nextmax/ProfileProvider';
import { GridSkeleton } from '@/components/sites/nextmax/Skeletons';

const MAX_LISTS = 8;

function WatchlistTile({
  item,
  onRemove,
}: {
  item: WatchlistItem;
  onRemove: () => void;
}) {
  const savedTitle = item.title && !/^Title \d+$/i.test(item.title) ? item.title : '';
  const id = legacyCatalogueId(item.type, item.id, savedTitle, { year: item.year });
  const unresolved = !savedTitle && hasLegacyCatalogueId(item.type, item.id);
  const catalogueItem = useSavedTitle(unresolved ? undefined : item.type, id, Boolean(item.posterPath && savedTitle));
  const title = savedTitle || catalogueItem?.title || 'Unavailable title';
  const href = titlePath(item.type, id, savedTitle || catalogueItem?.title || '');
  const poster = rankedPosterSources(catalogueItem?.posterPath ?? item.posterPath);
  const card = (
    <>
      <div className="poster-media">
        <MediaImage
          src={poster.src}
          srcSet={poster.srcSet}
          sizes="(max-width: 640px) 42vw, 200px"
          alt={title}
          label={title}
          width={200}
          height={300}
        />
      </div>
      <h2 className="poster-title">{title}</h2>
      <p className="poster-sub">
        {[item.year ? String(item.year) : null, item.type === 'tv' ? 'Series' : 'Film']
          .filter(Boolean)
          .join(' · ')}
      </p>
    </>
  );

  return (
    <article className="my-list-card">
      {unresolved
        ? <div className="poster my-list-poster">{card}</div>
        : <Link href={href} className="poster my-list-poster" title={title}>{card}</Link>}
      <button
        type="button"
        className="my-list-remove"
        aria-label={`Remove ${title} from this list`}
        onClick={onRemove}
      >
        <CloseIcon size={16} />
      </button>
    </article>
  );
}

function WatchlistSection({
  list,
  onToggle,
  onDelete,
  canDelete,
}: {
  list: Watchlist;
  onToggle: (item: WatchlistItem) => void;
  onDelete: () => void;
  canDelete: boolean;
}) {
  return (
    <section className="my-list-section" aria-labelledby={`list-${list.id}`}>
      <div className="my-list-head">
        <h2 id={`list-${list.id}`}>{list.name}</h2>
        <span className="my-list-count">
          {`${list.items.length} ${list.items.length === 1 ? 'title' : 'titles'}`}
        </span>
        {canDelete && (
          <button type="button" className="my-list-delete" onClick={onDelete}>
            Delete list
          </button>
        )}
      </div>

      {list.items.length === 0 ? (
        <EmptyState
          compact
          title="This list is empty"
          description="Use “Save for later” on any title page and it lands here."
          action={{ href: '/movies', label: 'Browse movies' }}
        />
      ) : (
        <div className="grid my-list-grid">
          {list.items.map((item) => (
            <WatchlistTile
              key={`${list.id}-${item.type}-${item.id}`}
              item={item}
              onRemove={() => onToggle(item)}
            />
          ))}
        </div>
      )}
    </section>
  );
}

export function MyListClient() {
  const {
    isGuestAccount,
    hydrated,
    profileChoice,
    activeProfile,
    watchlists,
    addWatchlist,
    removeWatchlist,
    toggleListMembership,
  } = useProfile();
  const [newListName, setNewListName] = useState('');

  if (!hydrated) {
    return <GridSkeleton cards={6} />;
  }

  // Profile-specific feature: only ask "who's watching?" for signed-in accounts
  // that haven't selected a profile in this tab yet.
  if (!isGuestAccount && profileChoice === 'none') {
    return <ProfileGate nextHref="/my-list" />;
  }

  const totalSaved = watchlists.reduce((sum, list) => sum + list.items.length, 0);

  return (
    <>
      <div className="page-head">
        <div>
          <p className="eyebrow">
            {isGuestAccount ? 'GUEST SESSION · 30D' : `PROFILE · ${activeProfile.name.toUpperCase()}`}
          </p>
          <h1>MY LIST</h1>
        </div>
        <div className="my-list-actions">
          {isGuestAccount ? (
            <Link href="/login" className="btn btn-primary">
              Sign in to sync
            </Link>
          ) : (
            <Link href="/profiles" className="sort-pill">
              Switch profile
            </Link>
          )}
        </div>
      </div>

      <p className="page-intro">
        {isGuestAccount
          ? totalSaved === 0
            ? 'Your guest library is saved in this browser for 30 days. Save titles from any card or detail page, and sign in later to keep them.'
            : `${totalSaved} saved ${totalSaved === 1 ? 'title' : 'titles'} across ${watchlists.length} ${watchlists.length === 1 ? 'list' : 'lists'}. Saved in this browser for your 30d guest session — sign in anytime to merge into your account.`
          : totalSaved === 0
            ? 'Titles you save and anything you start watching are saved to this profile.'
            : `${totalSaved} saved ${totalSaved === 1 ? 'title' : 'titles'} across ${watchlists.length} ${watchlists.length === 1 ? 'list' : 'lists'}. Saved to this profile.`}
      </p>

      {!isGuestAccount && (
        <div id="history"><WatchHistory key={activeProfile.id} profile={activeProfile.id} /></div>
      )}
      <ContinueWatching showEmpty={isGuestAccount} />

      {watchlists.map((list) => (
        <WatchlistSection
          key={list.id}
          list={list}
          canDelete={watchlists.length > 1}
          onDelete={() => removeWatchlist(list.id)}
          onToggle={(item) =>
            toggleListMembership(list.id, {
              id: item.id,
              type: item.type,
              title: item.title,
              posterPath: item.posterPath,
              backdropPath: item.backdropPath,
              year: item.year,
              rating: item.rating,
            })
          }
        />
      ))}

      {watchlists.length < MAX_LISTS && (
        <form
          className="my-list-create"
          onSubmit={(event) => {
            event.preventDefault();
            if (!newListName.trim()) return;
            addWatchlist(newListName);
            setNewListName('');
          }}
        >
          <label htmlFor="new-watchlist-name">Create another list</label>
          <div className="my-list-create-row">
            <input
              id="new-watchlist-name"
              type="text"
              value={newListName}
              onChange={(event) => setNewListName(event.target.value)}
              placeholder="e.g. Weekend horror"
              maxLength={40}
            />
            <button type="submit" className="btn btn-primary">
              Create list
            </button>
          </div>
        </form>
      )}
    </>
  );
}
