'use client';

import Link from 'next/link';
import { isUpcomingMovie } from '@/lib/titleAvailability';
import { LIVE_MOVIE_STATUS } from '@/lib/liveMovies';
import { useEffect, useState } from 'react';
import { formatRuntime } from '@/data/catalog';
import type { TitleDetail } from '@/types/nextmax';
import { FavoriteIcon, PlayArrowIcon } from './icons';
import { useProfile } from './ProfileProvider';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

interface TitleDetailClientProps {
  detail: TitleDetail;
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

export function TitleDetailClient({ detail }: TitleDetailClientProps) {
  const {
    setAmbientColor,
    watchlists,
    toggleListMembership,
    addWatchlist,
    removeWatchlist,
    getTitleListCount,
    isLiked,
    toggleLike,
  } = useProfile();

  const [selectedSeason, setSelectedSeason] = useState<number>(
    detail.seasons[0]?.seasonNumber ?? 1
  );
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [newListName, setNewListName] = useState('');

  useEffect(() => {
    setAmbientColor(detail.ambientColor || '#7c3aed');
    return () => {
      setAmbientColor('#7c3aed');
    };
  }, [detail.ambientColor, setAmbientColor]);

  const heroBg = detail.backdropPath || detail.posterPath;
  const runtimeLabel = formatRuntime(detail.runtime);
  const savedListCount = getTitleListCount(detail.id, detail.type);
  const liked = isLiked(detail.id, detail.type);
  const categoryHref = detail.type === 'tv' ? '/shows' : '/movies';
  const categoryLabel = detail.type === 'tv' ? 'Shows' : 'Movies';
  const mediaKindLabel = detail.type === 'tv' ? 'Series' : 'Film';

  const watchlistPayload = {
    id: detail.id,
    type: detail.type,
    title: detail.title,
    posterPath: detail.posterPath,
    backdropPath: detail.backdropPath,
    year: detail.year,
    rating: detail.rating,
  };

  const handleCreateWatchlist = (event: React.FormEvent) => {
    event.preventDefault();
    if (!newListName.trim()) return;
    addWatchlist(newListName);
    setNewListName('');
  };

  const currentSeason =
    detail.seasons.find((s) => s.seasonNumber === selectedSeason) ??
    detail.seasons[0];

  const detailsSummaryParts = [
    mediaKindLabel,
    detail.year ? String(detail.year) : null,
    detail.runtime && detail.runtime > 0 ? `${detail.runtime} min` : null,
    detail.rating !== null && detail.rating > 0
      ? `${detail.rating.toFixed(1)} / 10`
      : null,
    ...detail.genres,
  ].filter(Boolean);

  return (
    <>
      <SiteHeader />

      <main>
        <section className="title-detail-hero">
          {heroBg && (
            <img src={heroBg} alt="" className="hero-backdrop" />
          )}

          <div className="title-detail-hero-inner">
            {detail.logoPath ? (
              <img
                src={detail.logoPath}
                alt={detail.title}
                className="home-hero-logo"
              />
            ) : (
              <h1>{detail.title}</h1>
            )}

            <div className="home-hero-meta">
              {detail.rating !== null && detail.rating > 0 && (
                <span>★ {detail.rating.toFixed(1)}</span>
              )}
              {detail.certification && (
                <b className="home-hero-cert">{detail.certification}</b>
              )}
              <span>{detail.year}</span>
              {runtimeLabel && <span>{runtimeLabel}</span>}
              <span>{mediaKindLabel}</span>
              {detail.genres.map((genre) => (
                <span key={genre}>{genre}</span>
              ))}
            </div>

            {detail.tagline && (
              <p className="title-dialog-tagline">
                &ldquo;{detail.tagline}&rdquo;
              </p>
            )}

            <div className="title-dialog-actions">
              {isUpcomingMovie(detail) ? (
                <span className="dialog-pill">Upcoming</span>
              ) : (
                <Link
                  href={`/watch/${detail.type}/${detail.id}`}
                  className="hero-play"
                >
                  <PlayArrowIcon size={20} />
                  <span>{detail.status === LIVE_MOVIE_STATUS ? 'Try player' : 'Watch'}</span>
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

              <button
                type="button"
                className="dialog-pill hero-like"
                aria-pressed={liked}
                onClick={() => toggleLike(watchlistPayload)}
              >
                <FavoriteIcon filled={liked} size={18} />
                <span>{liked ? 'Liked' : 'Like'}</span>
              </button>

              {detail.trailerKey && (
                <a
                  href={`https://www.youtube.com/watch?v=${encodeURIComponent(
                    detail.trailerKey
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dialog-pill"
                >
                  <PlayArrowIcon size={18} />
                  <span>Watch trailer</span>
                </a>
              )}

              <Link href={categoryHref} className="dialog-pill">
                {categoryLabel}
              </Link>
            </div>

            {watchlistOpen && (
              <div className="watchlist-panel">
                <p className="watchlist-panel-title">Save to a list</p>

                {watchlists.map((list) => {
                  const checked = list.items.some(
                    (entry) =>
                      entry.id === detail.id && entry.type === detail.type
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
        </section>

        <nav className="title-detail-tabs" aria-label="Title sections">
          <a href="#overview">Overview</a>
          {detail.type === 'tv' && detail.seasons.length > 0 && (
            <a href="#episodes">Episodes</a>
          )}
          <a href="#details">Details</a>
        </nav>

        <section id="overview" className="title-detail-section">
          <p style={{ margin: 0, maxWidth: '66ch', color: 'var(--ink)' }}>
            {detail.overview || 'No synopsis available for this title.'}
          </p>

          <div className="rating-box">
            <strong>
              {detail.rating !== null && detail.rating > 0
                ? detail.rating.toFixed(1)
                : '—'}{' '}
              <span>/10</span>
            </strong>
            <small>
              TMDB · {detail.voteCount.toLocaleString('en-US')} votes
            </small>
          </div>

          {detail.cast.length > 0 && (
            <>
              <h2>Cast</h2>
              <div className="cast-grid">
                {detail.cast.map((member) => (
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
            </>
          )}
        </section>

        {detail.type === 'tv' && currentSeason && (
          <section id="episodes" className="title-detail-section">
            <div className="season-tabs" role="tablist" aria-label="Seasons">
              {detail.seasons.map((season) => (
                <button
                  key={season.seasonNumber}
                  type="button"
                  role="tab"
                  className="season-tab"
                  data-active={
                    currentSeason.seasonNumber === season.seasonNumber
                      ? 'true'
                      : undefined
                  }
                  aria-selected={
                    currentSeason.seasonNumber === season.seasonNumber
                  }
                  onClick={() => setSelectedSeason(season.seasonNumber)}
                >
                  Season {season.seasonNumber}
                </button>
              ))}
            </div>

            <h2>Season {currentSeason.seasonNumber}</h2>

            <div className="episode-list">
              {currentSeason.episodes.map((ep) => (
                <Link
                  key={ep.id}
                  href={`/watch/tv/${detail.id}?season=${currentSeason.seasonNumber}&episode=${ep.episodeNumber}`}
                  className="episode-row"
                >
                  <div className="episode-row-main">
                    <strong>
                      {ep.episodeNumber}. {ep.name}
                    </strong>
                    <p>
                      {ep.airDate ? `${ep.airDate} · ` : ''}
                      {ep.overview}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {detail.recommendations.length > 0 && (
          <section className="title-detail-section">
            <h2>More like this</h2>
            <div className="rec-rail">
              {detail.recommendations.map((rec) => (
                <Link
                  key={`${rec.type}-${rec.id}`}
                  href={`/title/${rec.type}/${rec.id}`}
                  className="rec-card"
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
                </Link>
              ))}
            </div>
          </section>
        )}

        <section id="details" className="title-detail-section">
          <h2>Details</h2>
          <p style={{ margin: 0, fontSize: 14, color: 'var(--ink-soft)' }}>
            {detailsSummaryParts.join(' · ')}
          </p>

          <dl className="details-grid">
            <div>
              <dt>Status</dt>
              <dd>{detail.status || 'Released'}</dd>
            </div>
            <div>
              <dt>Release date</dt>
              <dd>{formatDateLabel(detail.releaseDate)}</dd>
            </div>
            <div>
              <dt>Runtime</dt>
              <dd>{runtimeLabel || '—'}</dd>
            </div>
            <div>
              <dt>Age Rating</dt>
              <dd>{detail.certification || 'Unrated'}</dd>
            </div>
            <div>
              <dt>Genres</dt>
              <dd>
                {detail.genres.length > 0 ? detail.genres.join(', ') : '—'}
              </dd>
            </div>
            <div>
              <dt>Score</dt>
              <dd>
                {detail.rating !== null && detail.rating > 0
                  ? `${detail.rating.toFixed(1)} / 10`
                  : '—'}
              </dd>
            </div>
            <div>
              <dt>TMDB ID</dt>
              <dd>{detail.id}</dd>
            </div>
            {detail.type === 'tv' && detail.seasons.length > 0 && (
              <div>
                <dt>Seasons</dt>
                <dd>{detail.seasons.length}</dd>
              </div>
            )}
          </dl>
        </section>
      </main>

      <SiteFooter />
    </>
  );
}
