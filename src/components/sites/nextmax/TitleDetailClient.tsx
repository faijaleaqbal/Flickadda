'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { RecommendationItem, TitleDetail } from '@/types/nextmax';
import {
  formatReleaseDate,
  formatVoteCount,
  getDisplayRating,
  getReleaseLabel,
  isUpcomingItem,
} from '@/lib/titleAvailability';
import { LIVE_MOVIE_STATUS } from '@/lib/liveMovies';
import { countryForItem, countryLabel } from '@/lib/countries';
import { languageLabel } from '@/lib/catalogueFilters';
import { titlePath, watchPath } from '@/lib/slug';
import { AvailabilityBadge } from './AvailabilityBadge';
import { FavoriteIcon, PlayArrowIcon } from './icons';
import { isSafeImageUrl, MediaImage } from './MediaImage';
import { useProfile } from './ProfileProvider';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

interface TitleDetailClientProps {
  detail: TitleDetail;
}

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

function RecommendationRail({ items }: { items: RecommendationItem[] }) {
  return (
    <div className="rec-rail">
      {items.map((rec) => (
        <Link
          key={`${rec.type}-${rec.id}`}
          href={titlePath(rec.type, rec.id, rec.title)}
          className="rec-card"
        >
          <MediaImage
            src={rec.posterPath}
            alt={rec.title}
            label={rec.title}
            width={118}
            height={177}
          />
          <span>{rec.title}</span>
        </Link>
      ))}
    </div>
  );
}

export function TitleDetailClient({ detail }: TitleDetailClientProps) {
  const {
    isGuestAccount,
    setAmbientColor,
    watchlists,
    toggleListMembership,
    addWatchlist,
    removeWatchlist,
    getTitleListCount,
    isLiked,
    toggleLike,
    watchProgress,
  } = useProfile();

  const [selectedSeason, setSelectedSeason] = useState<number>(
    detail.seasons[0]?.seasonNumber ?? 1
  );
  const [watchlistOpen, setWatchlistOpen] = useState(false);
  const [newListName, setNewListName] = useState('');
  const [logoBroken, setLogoBroken] = useState(false);
  const [logoReady, setLogoReady] = useState(false);

  useEffect(() => {
    setAmbientColor(detail.ambientColor || '#7c3aed');
    return () => {
      setAmbientColor('#7c3aed');
    };
  }, [detail.ambientColor, setAmbientColor]);

  const heroBg = detail.backdropPath || detail.posterPath;
  const runtimeLabel = formatRuntime(detail.runtime);
  const displayRating = getDisplayRating(detail);
  const upcoming = isUpcomingItem(detail);
  const releaseStatus = getReleaseLabel(detail);
  const voteCountLabel = formatVoteCount(detail.voteCount);
  const countryCode = countryForItem(detail);
  const savedListCount = getTitleListCount(detail.id, detail.type);
  const liked = isLiked(detail.id, detail.type);
  const categoryHref = detail.isAnime ? '/anime' : detail.type === 'tv' ? '/shows' : '/movies';
  const categoryLabel = detail.isAnime ? 'Anime' : detail.type === 'tv' ? 'Shows' : 'Movies';
  const mediaKindLabel = detail.isAnime ? 'Anime' : detail.type === 'tv' ? 'Series' : 'Film';
  const showLogo = isSafeImageUrl(detail.logoPath) && !logoBroken;
  const safeLogoUrl = showLogo ? detail.logoPath ?? undefined : undefined;
  const showLogoReady = showLogo && logoReady;

  const episodeCount =
    detail.numberOfEpisodes ??
    detail.seasons.reduce((sum, season) => sum + season.episodes.length, 0);
  const seasonCount = detail.numberOfSeasons ?? detail.seasons.length;
  const releaseDate = formatDateLabel(detail.releaseDate);

  const resumeEntry = Object.values(watchProgress)
    .filter((entry) => entry.id === detail.id && entry.type === detail.type)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];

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
    detail.seasons.find((s) => s.seasonNumber === selectedSeason) ?? detail.seasons[0];

  const facts: Array<{ term: string; value: string }> = [
    detail.originalLanguage
      ? { term: 'Language', value: languageLabel(detail.originalLanguage) }
      : null,
    countryCode ? { term: 'Country', value: countryLabel(countryCode) } : null,
    releaseStatus ? { term: 'Status', value: releaseStatus } : null,
    releaseDate ? { term: 'Release date', value: releaseDate } : null,
    runtimeLabel ? { term: 'Runtime', value: runtimeLabel } : null,
    detail.certification ? { term: 'Age rating', value: detail.certification } : null,
    detail.genres.length > 0 ? { term: 'Genres', value: detail.genres.join(', ') } : null,
    displayRating !== null
      ? {
          term: 'Score',
          value: voteCountLabel
            ? `${displayRating.toFixed(1)} / 10 · ${voteCountLabel}`
            : `${displayRating.toFixed(1)} / 10`,
        }
      : null,
    detail.type === 'tv' && seasonCount > 0
      ? { term: 'Seasons', value: String(seasonCount) }
      : null,
    detail.type === 'tv' && episodeCount > 0
      ? { term: 'Episodes', value: String(episodeCount) }
      : null,
    detail.directors.length > 0
      ? { term: detail.type === 'tv' ? 'Directed by' : 'Director', value: detail.directors.join(', ') }
      : null,
    detail.creators.length > 0
      ? { term: 'Created by', value: detail.creators.join(', ') }
      : null,
  ].filter((entry): entry is { term: string; value: string } => entry !== null);

  return (
    <>
      <SiteHeader />

      <main>
        <section className="title-detail-hero">
          {heroBg && (
            <MediaImage
              src={heroBg}
              alt=""
              className="hero-backdrop"
              decorative
              ratio="wide"
              loading="eager"
            />
          )}

          <div className="title-detail-hero-inner">
            <div className="title-detail-heading">
              {/*
                The H1 keeps the plain title text in the DOM at all times. The
                transparent logo replaces it visually when it loads; when the
                logo is missing or 404s the text is what renders.
              */}
              <h1 data-has-logo={showLogoReady ? 'true' : 'false'}>
                {showLogo && safeLogoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={safeLogoUrl}
                    alt=""
                    aria-hidden="true"
                    decoding="async"
                    className="home-hero-logo"
                    style={{ visibility: showLogoReady ? 'visible' : 'hidden' }}
                    onLoad={() => setLogoReady(true)}
                    onError={() => setLogoBroken(true)}
                  />
                )}
                <span className={`title-detail-title-text${showLogoReady ? ' visually-hidden' : ''}`}>
                  {detail.title}
                </span>
              </h1>

              <div className="home-hero-meta">
                {displayRating !== null && <span>★ {displayRating.toFixed(1)}</span>}
                <AvailabilityBadge item={detail} />
                {detail.certification && (
                  <b className="home-hero-cert">{detail.certification}</b>
                )}
                {detail.year > 0 && <span>{detail.year}</span>}
                {runtimeLabel && <span>{runtimeLabel}</span>}
                <span>{mediaKindLabel}</span>
                {detail.originalLanguage && (
                  <span>{languageLabel(detail.originalLanguage)}</span>
                )}
                {detail.genres.map((genre) => (
                  <span key={genre}>{genre}</span>
                ))}
              </div>
            </div>

            {detail.tagline && (
              <p className="title-dialog-tagline">&ldquo;{detail.tagline}&rdquo;</p>
            )}

            <div className="title-dialog-actions">
              {upcoming ? (
                <span className="dialog-pill">Upcoming</span>
              ) : (
                <Link href={watchPath(detail.status === LIVE_MOVIE_STATUS ? detail : { type: detail.type, id: detail.id })} className="hero-play">
                  <PlayArrowIcon size={20} />
                  <span>
                    {detail.sourceUnavailable ? 'Check source' : resumeEntry && resumeEntry.progressRatio > 0.01
                      ? 'Resume'
                      : detail.status === LIVE_MOVIE_STATUS
                        ? 'Try player'
                        : 'Watch'}
                  </span>
                </Link>
              )}
              {!upcoming && detail.sourceUnavailable && <span className="dialog-pill" role="status">Source unavailable</span>}

              {!isGuestAccount && (
                <>
                  <div className="watchlist-wrap">
                    <button
                      type="button"
                      className="dialog-pill"
                      aria-expanded={watchlistOpen}
                      onClick={() => setWatchlistOpen((prev) => !prev)}
                    >
                      <span>
                        {savedListCount > 0 ? `+ ${savedListCount} · Watchlist` : 'Save for later'}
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
                </>
              )}

              {detail.trailerKey && /^[A-Za-z0-9_-]{4,32}$/.test(detail.trailerKey) && (
                <a
                  href={`https://www.youtube.com/watch?v=${encodeURIComponent(detail.trailerKey)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="dialog-pill"
                >
                  <PlayArrowIcon size={18} />
                  <span>Trailer</span>
                </a>
              )}

              <Link href={categoryHref} className="dialog-pill">
                {categoryLabel}
              </Link>
            </div>

            {!isGuestAccount && watchlistOpen && (
              <div className="watchlist-panel">
                <p className="watchlist-panel-title">Save to a list</p>

                {watchlists.map((list) => {
                  const checked = list.items.some(
                    (entry) => entry.id === detail.id && entry.type === detail.type
                  );
                  return (
                    <div key={list.id} className="watchlist-list-row">
                      <label className="watchlist-list-label">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleListMembership(list.id, watchlistPayload)}
                        />
                        <span>{list.name}</span>
                      </label>
                      <div className="watchlist-list-actions">
                        <span>{list.items.length}</span>
                        {watchlists.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Delete ${list.name}`}
                            className="watchlist-delete"
                            onClick={() => removeWatchlist(list.id)}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                <form className="watchlist-create-row" onSubmit={handleCreateWatchlist}>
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

                <p className="watchlist-note">Lists are saved to your profile.</p>
              </div>
            )}
          </div>
        </section>

        <nav className="title-detail-tabs" aria-label="Title sections">
          <a href="#overview">Overview</a>
          {detail.cast.length > 0 && <a href="#cast">Cast</a>}
          {detail.type === 'tv' && detail.seasons.length > 0 && <a href="#episodes">Episodes</a>}
          {detail.recommendations.length > 0 && <a href="#similar">More like this</a>}
        </nav>

        <div className="title-detail-body">
          <aside className="title-detail-aside" aria-label="Poster and key facts">
            <div className="detail-poster">
              <MediaImage
                src={detail.posterPath ?? detail.backdropPath}
                alt={detail.title}
                label={detail.title}
                width={320}
                height={480}
              />
              <AvailabilityBadge item={detail} className="availability-badge-card" />
            </div>

            {facts.length > 0 && (
              <dl className="detail-facts">
                {facts.map((fact) => (
                  <div key={fact.term}>
                    <dt>{fact.term}</dt>
                    <dd>{fact.value}</dd>
                  </div>
                ))}
              </dl>
            )}

          </aside>

          <div className="title-detail-main">
            <section id="overview" className="title-detail-section">
              <h2>Overview</h2>
              <p className="detail-overview">
                {detail.overview || 'No synopsis has been recorded for this title yet.'}
              </p>

              {displayRating !== null && (
                <div className="rating-box">
                  <strong>
                    {displayRating.toFixed(1)} <span>/10</span>
                  </strong>
                  <small>
                    {voteCountLabel
                      ? `Catalogue rating · ${voteCountLabel}`
                      : 'Catalogue rating'}
                  </small>
                </div>
              )}
            </section>

            {detail.cast.length > 0 && (
              <section id="cast" className="title-detail-section">
                <h2>Cast</h2>
                <div className="cast-grid">
                  {detail.cast.map((member) => (
                    <div key={member.id} className="cast-card">
                      {member.profilePath ? (
                        <MediaImage
                          src={member.profilePath}
                          alt={member.name}
                          label={member.name}
                          width={52}
                          height={52}
                          ratio="square"
                        />
                      ) : (
                        <div className="cast-placeholder" aria-hidden="true">
                          {member.name
                            .split(' ')
                            .filter(Boolean)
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
              </section>
            )}

            {detail.type === 'tv' && currentSeason && (
              <section id="episodes" className="title-detail-section">
                <div className="title-detail-section-head">
                  <h2>Episodes</h2>
                  <span className="title-detail-section-meta">
                    {seasonCount} {seasonCount === 1 ? 'season' : 'seasons'}
                    {episodeCount > 0 ? ` · ${episodeCount} episodes` : ''}
                  </span>
                </div>

                <div className="season-tabs" role="tablist" aria-label="Seasons">
                  {detail.seasons.map((season) => (
                    <button
                      key={season.seasonNumber}
                      type="button"
                      role="tab"
                      className="season-tab"
                      data-active={
                        currentSeason.seasonNumber === season.seasonNumber ? 'true' : undefined
                      }
                      aria-selected={currentSeason.seasonNumber === season.seasonNumber}
                      onClick={() => setSelectedSeason(season.seasonNumber)}
                    >
                      Season {season.seasonNumber}
                    </button>
                  ))}
                </div>

                <div className="episode-list">
                  {currentSeason.episodes.length === 0 && (
                    <p className="episode-empty">
                      Episode metadata for this season is not in the catalogue yet.
                    </p>
                  )}
                  {currentSeason.episodes.map((ep) => {
                    const epRuntime = ep.runtime ?? detail.runtime ?? null;
                    return (
                      <Link
                        key={ep.id}
                        href={watchPath(detail.status === LIVE_MOVIE_STATUS ? detail : { type: detail.type, id: detail.id },
                          { season: currentSeason.seasonNumber, episode: ep.episodeNumber })}
                        className="episode-row"
                      >
                        <div className="episode-row-main">
                          <strong>
                            {ep.episodeNumber}. {ep.name}
                          </strong>
                          {(ep.airDate || epRuntime || ep.overview) && (
                            <p>
                              {[
                                ep.airDate ? formatDateLabel(ep.airDate) : null,
                                epRuntime ? `${epRuntime} min` : null,
                                ep.overview || null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          )}
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </section>
            )}

            {detail.collection && detail.collection.items.length > 0 && (
              <section className="title-detail-section" aria-labelledby="collection-title">
                <h2 id="collection-title">{detail.collection.name}</h2>
                <RecommendationRail items={detail.collection.items} />
              </section>
            )}

            {detail.recommendations.length > 0 && (
              <section id="similar" className="title-detail-section">
                <h2>More like this</h2>
                <RecommendationRail items={detail.recommendations} />
              </section>
            )}

          </div>
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
