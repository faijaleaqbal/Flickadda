'use client';

import Link from 'next/link';
import {
  formatReleaseDate,
  getReleaseLabel,
  isUpcomingItem,
} from '@/lib/titleAvailability';
import { LIVE_MOVIE_STATUS } from '@/lib/liveMovies';
import { titlePath, watchPath } from '@/lib/slug';
import { useEffect, useState } from 'react';
import type { MediaItem, MediaType, TitleDetail } from '@/types/nextmax';
import { TitleCardLink } from './TitleCardLink';
import { CloseIcon, PlayArrowIcon } from './icons';
import { isSafeImageUrl, MediaImage } from './MediaImage';
import { useProfile } from './ProfileProvider';
import { formatRatingLabel } from './ratingLabel';

export interface TitleModalTarget {
  id: number;
  type: MediaType;
  initial?: Partial<MediaItem>;
}

interface TitleModalProps {
  target: TitleModalTarget | null;
  onClose: () => void;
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
  if (!dateStr) return '';
  return formatReleaseDate(dateStr) || dateStr;
}

type CastEntry = TitleDetail['cast'][number] & {
  profileUrl?: string | null;
  image?: string | null;
};

function resolveCastHeadshot(member: CastEntry): string | null {
  const candidate = member.profilePath ?? member.profileUrl ?? member.image ?? null;
  return isSafeImageUrl(candidate) ? candidate : null;
}

export function TitleModal({
  target,
  onClose,
}: TitleModalProps) {
  if (!target) return null;
  return (
    <TitleModalDialog
      key={`${target.type}-${target.id}`}
      target={target}
      onClose={onClose}
    />
  );
}

function TitleModalDialog({
  target,
  onClose,
}: {
  target: TitleModalTarget;
  onClose: () => void;
}) {
  const {
    authState,
    watchlists,
    toggleListMembership,
    addWatchlist,
    removeWatchlist,
  } = useProfile();

  const [detail, setDetail] = useState<TitleDetail | null>(null);
  const [fetchDone, setFetchDone] = useState(false);
  const [activeTab, setActiveTab] = useState<ModalTab>('overview');
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [logoBroken, setLogoBroken] = useState(false);
  const [logoReady, setLogoReady] = useState(false);
  const selectedTitle = target.initial?.title;
  const selectedYear = target.initial?.year;

  useEffect(() => {
    const controller = new AbortController();

    const params = new URLSearchParams();
    if (selectedTitle) params.set('title', selectedTitle);
    if (selectedTitle && selectedYear) params.set('year', String(selectedYear));
    const query = params.toString();
    fetch(`/api/title/${target.type}/${target.id}${query ? `?${query}` : ''}`, {
      signal: controller.signal,
    })
      .then((res) => (res.ok ? (res.json() as Promise<TitleDetail>) : null))
      .then((data) => {
        if (
          data &&
          typeof data === 'object' &&
          typeof data.id === 'number' &&
          typeof data.title === 'string' &&
          !controller.signal.aborted
        ) {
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
  }, [target.id, target.type, selectedTitle, selectedYear]);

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

  const current = {
    id: detail?.id ?? target.id,
    type: detail?.type ?? target.type,
    title: detail?.title ?? target.initial?.title ?? 'Loading…',
    overview: detail?.overview ?? target.initial?.overview ?? '',
    tagline: detail?.tagline ?? target.initial?.tagline ?? '',
    year: detail?.year ?? target.initial?.year ?? 0,
    releaseDate: detail?.releaseDate ?? target.initial?.releaseDate ?? '',
    sourceUnavailable: detail?.sourceUnavailable || (fetchDone && !detail),
    rating: detail ? detail.rating : target.initial?.rating ?? null,
    voteCount: detail ? detail.voteCount : target.initial?.voteCount ?? 0,
    certification: detail?.certification ?? target.initial?.certification ?? '',
    runtime: detail ? detail.runtime : target.initial?.runtime ?? null,
    genres: detail?.genres ?? target.initial?.genres ?? [],
    status: detail?.status ?? target.initial?.status ?? '',
    logoPath: detail?.logoPath ?? target.initial?.logoPath ?? null,
    backdropPath: detail?.backdropPath ?? target.initial?.backdropPath ?? null,
    posterPath: detail?.posterPath ?? target.initial?.posterPath ?? null,
    trailerKey: detail ? detail.trailerKey : target.initial?.trailerKey ?? null,
    cast: detail?.cast ?? [],
    recommendations: detail?.recommendations ?? [],
  };

  const upcoming = isUpcomingItem(current);
  const inProduction = /^in production$/i.test(current.status?.trim() ?? '');
  const unreleased = upcoming || inProduction;
  const checkingAvailability =
    !detail &&
    !fetchDone &&
    !unreleased &&
    !current.releaseDate &&
    !current.status &&
    (current.year === 0 || current.year >= new Date().getFullYear());
  const runtimeLabel = unreleased ? null : formatRuntime(current.runtime);
  const certification = unreleased ? '' : current.certification;
  const ratingLabel = unreleased ? null : formatRatingLabel(current);
  const releaseStatus = inProduction ? 'In Production' : getReleaseLabel(current);
  const releaseDate = formatDateLabel(current.releaseDate);
  const tabs: Array<{ id: ModalTab; label: string }> = [];
  if (current.overview || ratingLabel || releaseDate || releaseStatus) tabs.push({ id: 'overview', label: 'Overview' });
  if (current.cast.length > 0) tabs.push({ id: 'cast', label: 'Cast' });
  if (current.recommendations.length > 0) tabs.push({ id: 'more', label: 'More like this' });
  if (releaseStatus || releaseDate || runtimeLabel || certification || current.genres.length > 0 || ratingLabel) {
    tabs.push({ id: 'details', label: 'Details' });
  }
  const visibleTab = tabs.some(({ id }) => id === activeTab) ? activeTab : tabs[0]?.id;
  const showLogo = isSafeImageUrl(current.logoPath) && !logoBroken;
  const safeLogoUrl = showLogo ? current.logoPath : undefined;
  const showLogoReady = showLogo && logoReady;
  const primaryList = watchlists[0];
  const savedToPrimary = primaryList?.items.some((item) => item.id === current.id && item.type === current.type) ?? false;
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
            <MediaImage
              src={heroBg}
              alt=""
              className="title-dialog-backdrop"
              decorative
              ratio="wide"
            />
          )}

          <div className="title-dialog-head">
            <h1 data-has-logo={showLogoReady ? 'true' : 'false'}>
              {showLogo && safeLogoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={safeLogoUrl}
                  alt=""
                  aria-hidden="true"
                  decoding="async"
                  className="title-dialog-logo"
                  style={{ visibility: showLogoReady ? 'visible' : 'hidden' }}
                  onLoad={() => setLogoReady(true)}
                  onError={() => setLogoBroken(true)}
                />
              )}
              <span
                className={`title-dialog-title-text${showLogoReady ? ' visually-hidden' : ''}`}
              >
                {current.title}
              </span>
            </h1>

            <div className="title-dialog-meta">
              {ratingLabel && <span>{ratingLabel}</span>}
              {unreleased && <span>{inProduction ? 'In Production' : 'Upcoming'}</span>}
              {certification && (
                <span className="home-hero-cert">{certification}</span>
              )}
              {current.year > 0 && <span>{current.year}</span>}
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
              {unreleased ? (
                <span className="dialog-pill">{inProduction ? 'In Production' : 'Upcoming'}</span>
              ) : checkingAvailability ? (
                <span className="dialog-pill" role="status">Checking availability…</span>
              ) : (
                <Link
                  href={watchPath(current.status === LIVE_MOVIE_STATUS ? current : { type: current.type, id: current.id })}
                  className="dialog-play"
                  onClick={onClose}
                >
                  <PlayArrowIcon size={18} />
                  <span>{current.sourceUnavailable ? 'Check source' : current.status === LIVE_MOVIE_STATUS ? 'Try player' : 'Watch'}</span>
                </Link>
              )}
              {!unreleased && current.sourceUnavailable && <span className="dialog-pill" role="status">Source unavailable</span>}

              {authState !== 'signed-out' && (
                <>
                  {primaryList && (
                    <button
                      type="button"
                      className="dialog-pill"
                      aria-pressed={savedToPrimary}
                      onClick={() => toggleListMembership(primaryList.id, watchlistPayload)}
                    >
                      {savedToPrimary ? 'Saved' : 'Save for later'}
                    </button>
                  )}
                  <button
                    type="button"
                    className="dialog-pill"
                    aria-expanded={watchlistOpen}
                    onClick={() => setWatchlistOpen((prev) => !prev)}
                  >
                    Manage lists
                  </button>
                </>
              )}

              {current.trailerKey && /^[A-Za-z0-9_-]{4,32}$/.test(current.trailerKey) && (
                <a
                  href={`https://www.youtube.com/watch?v=${encodeURIComponent(
                    current.trailerKey
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dialog-pill"
                >
                  <PlayArrowIcon size={18} />
                  <span>Trailer</span>
                </a>
              )}

              <Link
                href={titlePath(current.type, current.id, current.title)}
                className="dialog-pill"
                onClick={onClose}
              >
                More info
              </Link>
            </div>

            {authState !== 'signed-out' && watchlistOpen && (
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
                  Lists are saved to your profile.
                </p>
              </div>
            )}
          </div>
        </div>

        <div className="title-dialog-body" hidden={tabs.length === 0}>
          <div
            className="title-tabs"
            role="tablist"
            aria-label="Title information"
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                className="title-tab"
                aria-selected={visibleTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {visibleTab === 'overview' && (
            <div className="title-tabpanel" role="tabpanel">
              {current.overview && (
                <p style={{ margin: 0, maxWidth: '66ch', color: 'var(--ink)' }}>
                  {current.overview}
                </p>
              )}

              {ratingLabel && (
                <div className="rating-box">
                  <strong>{ratingLabel}</strong>
                  <small>Catalogue rating</small>
                </div>
              )}

              {(formatDateLabel(current.releaseDate) || releaseStatus) && (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--ink-faint)' }}>
                  {[
                    formatDateLabel(current.releaseDate)
                      ? `Release date: ${formatDateLabel(current.releaseDate)}`
                      : null,
                    releaseStatus || null,
                  ].filter(Boolean).join(' · ')}
                </p>
              )}
            </div>
          )}

          {visibleTab === 'cast' && (
            <div className="title-tabpanel" role="tabpanel">
              {!fetchDone && current.cast.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--ink-soft)' }}>
                  Loading cast…
                </p>
              ) : current.cast.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--ink-soft)' }}>
                  Cast credits are not available for this title yet.
                </p>
              ) : (
                <div className="cast-grid">
                  {current.cast.map((member) => {
                    const headshot = resolveCastHeadshot(member);
                    return (
                      <div key={member.id} className="cast-card">
                        {headshot ? (
                          <MediaImage
                            src={headshot}
                            alt={member.name}
                            label={member.name}
                            width={52}
                            height={52}
                            ratio="square"
                          />
                        ) : (
                          <div className="cast-placeholder" aria-hidden="true">
                            <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor">
                              <path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z" />
                            </svg>
                          </div>
                        )}
                        <div className="cast-card-text">
                          <strong>{member.name}</strong>
                          <span>{member.character}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {visibleTab === 'more' && (
            <div className="title-tabpanel" role="tabpanel">
              {!fetchDone && current.recommendations.length === 0 ? (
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
                      onClick={onClose}
                    >
                      <MediaImage
                        src={rec.posterPath}
                        alt={rec.title}
                        label={rec.title}
                        width={118}
                        height={177}
                      />
                      <span>{rec.title}</span>
                    </TitleCardLink>
                  ))}
                </div>
              )}
            </div>
          )}

          {visibleTab === 'details' && (
            <div className="title-tabpanel" role="tabpanel">
              <dl className="details-grid">
                {releaseStatus && (
                  <div>
                    <dt>Status</dt>
                    <dd>{releaseStatus}</dd>
                  </div>
                )}
                {formatDateLabel(current.releaseDate) && (
                  <div>
                    <dt>Release date</dt>
                    <dd>{formatDateLabel(current.releaseDate)}</dd>
                  </div>
                )}
                {runtimeLabel && (
                  <div>
                    <dt>Runtime</dt>
                    <dd>{runtimeLabel}</dd>
                  </div>
                )}
                {certification && (
                  <div>
                    <dt>Age Rating</dt>
                    <dd>{certification}</dd>
                  </div>
                )}
                {current.genres.length > 0 && (
                  <div>
                    <dt>Genres</dt>
                    <dd>{current.genres.join(', ')}</dd>
                  </div>
                )}
                {ratingLabel && (
                  <div>
                    <dt>Score</dt>
                    <dd>{ratingLabel}</dd>
                  </div>
                )}
              </dl>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
