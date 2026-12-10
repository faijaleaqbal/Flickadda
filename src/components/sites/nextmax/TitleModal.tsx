'use client';

import Link from 'next/link';
import { isUpcomingMovie } from '@/lib/titleAvailability';
import { LIVE_MOVIE_STATUS } from '@/lib/liveMovies';
import { useEffect, useState } from 'react';
import type { MediaItem, MediaType, TitleDetail } from '@/types/nextmax';
import { TitleCardLink } from './TitleCardLink';
import { CloseIcon, PlayArrowIcon } from './icons';
import { useProfile } from './ProfileProvider';

export interface TitleModalTarget {
  id: number;
  type: MediaType;
  initial?: Partial<MediaItem>;
}

interface TitleModalProps {
  target: TitleModalTarget | null;
  onClose: () => void;
  onSelectTitle: (nextTarget: TitleModalTarget) => void;
}

type ModalTab = 'overview' | 'cast' | 'more' | 'details';

function formatRuntime(minutes: number | null | undefined): string | null {
  if (!minutes || minutes <= 0) return null;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  if (hrs === 0) return `${mins}m`;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function formatDateLabel(dateStr: string | undefined): string {
  if (!dateStr) return 'TBA';
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function TitleModal({
  target,
  onClose,
  onSelectTitle,
}: TitleModalProps) {
  if (!target) return null;
  return (
    <TitleModalDialog
      key={`${target.type}-${target.id}`}
      target={target}
      onClose={onClose}
      onSelectTitle={onSelectTitle}
    />
  );
}

function TitleModalDialog({
  target,
  onClose,
  onSelectTitle,
}: {
  target: TitleModalTarget;
  onClose: () => void;
  onSelectTitle: (nextTarget: TitleModalTarget) => void;
}) {
  const {
    watchlists,
    toggleListMembership,
    addWatchlist,
    removeWatchlist,
    getTitleListCount,
  } = useProfile();

  const [detail, setDetail] = useState<TitleDetail | null>(null);
  const [fetchDone, setFetchDone] = useState(false);
  const [activeTab, setActiveTab] = useState<ModalTab>('overview');
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [newListName, setNewListName] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    fetch(`/api/title/${target.type}/${target.id}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? (res.json() as Promise<TitleDetail>) : null))
      .then((data) => {
        if (data && !controller.signal.aborted) {
          setDetail(data);
        }
      })
      .catch(() => {
        // Fallback to initial item data if fetch is aborted or unavailable
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setFetchDone(true);
        }
      });

    return () => controller.abort();
  }, [target.id, target.type]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  const loading = !fetchDone;
  const current = {
    id: detail?.id ?? target.id,
    type: detail?.type ?? target.type,
    title: detail?.title ?? target.initial?.title ?? 'Loading…',
    overview: detail?.overview ?? target.initial?.overview ?? '',
    tagline: detail?.tagline ?? target.initial?.tagline ?? '',
    year: detail?.year ?? target.initial?.year ?? 2026,
    releaseDate: detail?.releaseDate ?? target.initial?.releaseDate ?? '',
    rating: detail?.rating ?? target.initial?.rating ?? null,
    voteCount: detail?.voteCount ?? target.initial?.voteCount ?? 0,
    certification: detail?.certification ?? target.initial?.certification ?? '',
    runtime: detail?.runtime ?? target.initial?.runtime ?? null,
    genres: detail?.genres ?? target.initial?.genres ?? [],
    status: detail?.status ?? target.initial?.status ?? 'Released',
    logoPath: detail?.logoPath ?? target.initial?.logoPath ?? null,
    backdropPath: detail?.backdropPath ?? target.initial?.backdropPath ?? null,
    posterPath: detail?.posterPath ?? target.initial?.posterPath ?? null,
    trailerKey: detail?.trailerKey ?? target.initial?.trailerKey ?? null,
    cast: detail?.cast ?? [],
    recommendations: detail?.recommendations ?? [],
  };

  const runtimeLabel = formatRuntime(current.runtime);
  const savedListCount = getTitleListCount(current.id, current.type);
  const heroBg = current.backdropPath || current.posterPath;

  const watchlistPayload = {
    id: current.id,
    type: current.type,
    title: current.title,
    posterPath: current.posterPath,
    backdropPath: current.backdropPath,
    year: current.year,
    rating: current.rating,
  };

  const handleCreateWatchlist = (event: React.FormEvent) => {
    event.preventDefault();
    if (!newListName.trim()) return;
    addWatchlist(newListName);
    setNewListName('');
  };

  return (
    <div
      className="title-modal"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="title-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={current.title}
      >
        <button
          type="button"
          className="title-dialog-close"
          aria-label="Close modal"
          onClick={onClose}
        >
          <CloseIcon size={20} />
        </button>

        <div className="title-dialog-hero">
          {heroBg && (
            <img
              src={heroBg}
              alt=""
              className="title-dialog-backdrop"
            />
          )}

          <div className="title-dialog-head">
            {current.logoPath ? (
              <img
                src={current.logoPath}
                alt={current.title}
                className="title-dialog-logo"
              />
            ) : (
              <h1>{current.title}</h1>
            )}

            <div className="title-dialog-meta">
              {current.rating !== null && current.rating > 0 && (
                <span>★ {current.rating.toFixed(1)}</span>
              )}
              {current.certification && (
                <span className="home-hero-cert">{current.certification}</span>
              )}
              <span>{current.year}</span>
              {runtimeLabel && <span>{runtimeLabel}</span>}
              {current.genres.map((genre) => (
                <span key={genre}>{genre}</span>
              ))}
            </div>

            {current.tagline && (
              <p className="title-dialog-tagline">
                &ldquo;{current.tagline}&rdquo;
              </p>
            )}

            <div className="title-dialog-actions">
              {isUpcomingMovie(current) ? (
                <span className="dialog-pill">Upcoming</span>
              ) : (
                <Link
                  href={`/watch/${current.type}/${current.id}`}
                  className="dialog-play"
                  onClick={onClose}
                >
                  <PlayArrowIcon size={18} />
                  <span>{current.status === LIVE_MOVIE_STATUS ? 'Try player' : 'Watch'}</span>
                </Link>
              )}

              <div className="watchlist-wrap">
                <button
                  type="button"
                  className="dialog-pill"
                  aria-expanded={watchlistOpen}
                  onClick={() => setWatchlistOpen((prev) => !prev)}
                >
                  <span>
                    {savedListCount > 0
                      ? `+ ${savedListCount} · Watchlist`
                      : 'Save for later'}
                  </span>
                </button>
              </div>

              {current.trailerKey && (
                <a
                  href={`https://www.youtube.com/watch?v=${encodeURIComponent(
                    current.trailerKey
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dialog-pill"
                >
                  <PlayArrowIcon size={18} />
                  <span>Watch trailer</span>
                </a>
              )}

              <Link
                href={`/title/${current.type}/${current.id}`}
                className="dialog-pill"
                onClick={onClose}
              >
                More info
              </Link>
            </div>

            {watchlistOpen && (
              <div className="watchlist-panel">
                <p className="watchlist-panel-title">Save to a list</p>

                {watchlists.map((list) => {
                  const checked = list.items.some(
                    (entry) =>
                      entry.id === current.id && entry.type === current.type
                  );
                  return (
                    <div key={list.id} className="watchlist-list-row">
                      <label className="watchlist-list-label">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            toggleListMembership(list.id, watchlistPayload)
                          }
                        />
                        <span>{list.name}</span>
                      </label>
                      <div
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 8,
                        }}
                      >
                        <span style={{ color: 'var(--ink-faint)', fontSize: 13 }}>
                          {list.items.length}
                        </span>
                        {watchlists.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Delete ${list.name}`}
                            onClick={() => removeWatchlist(list.id)}
                            style={{
                              background: 'transparent',
                              border: 0,
                              color: 'var(--ink-faint)',
                              cursor: 'pointer',
                              padding: 2,
                            }}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                <form
                  className="watchlist-create-row"
                  onSubmit={handleCreateWatchlist}
                >
                  <input
                    type="text"
                    value={newListName}
                    onChange={(e) => setNewListName(e.target.value)}
                    placeholder="New list name"
                    aria-label="New list name"
                  />
                  <button type="submit" className="watchlist-create-btn">
                    Create
                  </button>
                </form>

                <p className="watchlist-note">
                  Lists are stored in this browser only.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="title-dialog-body">
          <div
            className="title-tabs"
            role="tablist"
            aria-label="Title information"
          >
            {(
              [
                { id: 'overview', label: 'Overview' },
                { id: 'cast', label: 'Cast' },
                { id: 'more', label: 'More like this' },
                { id: 'details', label: 'Details' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                className="title-tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab === 'overview' && (
            <div className="title-tabpanel" role="tabpanel">
              <p style={{ margin: 0, maxWidth: '66ch', color: 'var(--ink)' }}>
                {current.overview || 'No synopsis available for this title.'}
              </p>

              <div className="rating-box">
                <strong>
                  {current.rating !== null && current.rating > 0
                    ? current.rating.toFixed(1)
                    : '—'}{' '}
                  <span>/10</span>
                </strong>
                <small>
                  TMDB · {current.voteCount.toLocaleString('en-US')} votes
                </small>
              </div>

              <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-faint)' }}>
                Release date: {formatDateLabel(current.releaseDate)} ·{' '}
                {current.status}
              </p>
            </div>
          )}

          {activeTab === 'cast' && (
            <div className="title-tabpanel" role="tabpanel">
              {loading && current.cast.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--ink-soft)' }}>
                  Loading cast…
                </p>
              ) : current.cast.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--ink-soft)' }}>
                  Cast credits are not available for this title yet.
                </p>
              ) : (
                <div className="cast-grid">
                  {current.cast.map((member) => (
                    <div key={member.id} className="cast-card">
                      {member.profilePath ? (
                        <img
                          src={member.profilePath}
                          alt={member.name}
                          width={52}
                          height={52}
                        />
                      ) : (
                        <div className="cast-placeholder" aria-hidden="true">
                          {member.name
                            .split(' ')
                            .slice(0, 2)
                            .map((part) => part[0] ?? '')
                            .join('')
                            .toUpperCase()}
                        </div>
                      )}
                      <div className="cast-card-text">
                        <strong>{member.name}</strong>
                        <span>{member.character}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'more' && (
            <div className="title-tabpanel" role="tabpanel">
              {loading && current.recommendations.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--ink-soft)' }}>
                  Loading recommendations…
                </p>
              ) : current.recommendations.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--ink-soft)' }}>
                  No related recommendations listed for this title.
                </p>
              ) : (
                <div className="rec-rail">
                  {current.recommendations.map((rec) => (
                    <TitleCardLink
                      key={`${rec.type}-${rec.id}`}
                      item={rec}
                      className="rec-card"
                      onOpen={() =>
                        onSelectTitle({
                          id: rec.id,
                          type: rec.type,
                          initial: {
                            id: rec.id,
                            type: rec.type,
                            title: rec.title,
                            overview: rec.overview,
                            posterPath: rec.posterPath,
                            backdropPath: rec.backdropPath,
                            year: rec.year,
                            rating: rec.rating,
                            originalLanguage: rec.originalLanguage,
                          },
                        })
                      }
                    >
                      {rec.posterPath ? (
                        <img
                          src={rec.posterPath}
                          alt={rec.title}
                          width={118}
                          height={177}
                        />
                      ) : (
                        <div
                          style={{
                            width: 118,
                            aspectRatio: '2 / 3',
                            borderRadius: 10,
                            background: 'var(--surface-3)',
                            border: '1px solid var(--line)',
                          }}
                        />
                      )}
                      <span>{rec.title}</span>
                    </TitleCardLink>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'details' && (
            <div className="title-tabpanel" role="tabpanel">
              <dl className="details-grid">
                <div>
                  <dt>Status</dt>
                  <dd>{current.status || 'Released'}</dd>
                </div>
                <div>
                  <dt>Release date</dt>
                  <dd>{formatDateLabel(current.releaseDate)}</dd>
                </div>
                <div>
                  <dt>Runtime</dt>
                  <dd>{runtimeLabel ?? '—'}</dd>
                </div>
                <div>
                  <dt>Age Rating</dt>
                  <dd>{current.certification || 'Unrated'}</dd>
                </div>
                <div>
                  <dt>Genres</dt>
                  <dd>
                    {current.genres.length > 0
                      ? current.genres.join(', ')
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt>Score</dt>
                  <dd>
                    {current.rating !== null && current.rating > 0
                      ? `${current.rating.toFixed(1)} / 10`
                      : '—'}
                  </dd>
                </div>
                <div>
                  <dt>TMDB ID</dt>
                  <dd>{current.id}</dd>
                </div>
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
