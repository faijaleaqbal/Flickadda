'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { RecommendationItem, TitleDetail } from '@/types/nextmax';
import {
  formatReleaseDate,
  getReleaseLabel,
  isUpcomingItem,
} from '@/lib/titleAvailability';
import { LIVE_MOVIE_STATUS } from '@/lib/liveMovies';
import { hasRealEpisodeMetadata } from '@/lib/metadataSanitize';
import { countryForItem, countryLabel } from '@/lib/countries';
import { languageLabel } from '@/lib/catalogueFilters';
import { rankedPosterSources } from '@/lib/rankedPoster';
import { titlePath, watchPath } from '@/lib/slug';
import { AvailabilityBadge } from './AvailabilityBadge';
import { FavoriteIcon, PlayArrowIcon } from './icons';
import { isSafeImageUrl, MediaImage } from './MediaImage';
import { useProfile } from './ProfileProvider';
import { cardRatingLabel, formatRatingLabel } from './ratingLabel';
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

type CastEntry = TitleDetail['cast'][number] & {
  profileUrl?: string | null;
  image?: string | null;
};

function resolveCastHeadshot(member: CastEntry): string | null {
  const candidate = member.profilePath ?? member.profileUrl ?? member.image ?? null;
  return isSafeImageUrl(candidate) ? candidate : null;
}

function RecommendationRail({ items }: { items: RecommendationItem[] }) {
  return (
    <div className="rec-rail">
      {items.map((rec, index) => (
        <Link
          key={`${rec.type}-${rec.id}`}
          href={titlePath(rec.type, rec.id, rec.title)}
          className="rec-card"
        >
          <MediaImage
            {...rankedPosterSources(rec.posterPath)}
            sizes="118px"
            loading={index < 6 ? 'eager' : 'lazy'}
            alt={rec.title}
            label={rec.title}
            width={118}
            height={177}
          />
          <span>{rec.title}</span>
          <AvailabilityBadge item={rec} />
          <small>{cardRatingLabel(rec)}</small>
        </Link>
      ))}
    </div>
  );
}

export function TitleDetailClient({ detail }: TitleDetailClientProps) {
  const {
    authState,
    isGuestAccount,
    setAmbientColor,
    watchlists,
    toggleListMembership,
    addWatchlist,
    removeWatchlist,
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
  const detailPoster = rankedPosterSources(detail.posterPath);
  const upcoming = isUpcomingItem(detail);
  const inProduction = /^in production$/i.test(detail.status?.trim() ?? '');
  const unreleased = upcoming || inProduction;
  const runtimeLabel = unreleased ? null : formatRuntime(detail.runtime);
  const ratingLabel = unreleased ? null : formatRatingLabel(detail);
  const hasOverview = Boolean(detail.overview || ratingLabel);
  const rawReleaseStatus = inProduction ? 'In Production' : getReleaseLabel(detail);
  const releaseStatus = detail.type === 'tv' && rawReleaseStatus === 'Released' ? '' : rawReleaseStatus;
  const countryCode = countryForItem(detail);
  const primaryList = watchlists[0];
  const savedToPrimary = primaryList?.items.some((item) => item.id === detail.id && item.type === detail.type) ?? false;
  const liked = isLiked(detail.id, detail.type);
  const categoryHref = detail.type === 'tv' ? '/shows' : '/movies';
  const categoryLabel = detail.type === 'tv' ? 'Shows' : 'Movies';
  const mediaKindLabel = detail.type === 'tv' ? 'Series' : 'Film';
  const showLogo = isSafeImageUrl(detail.logoPath) && !logoBroken;
  const safeLogoUrl = showLogo ? detail.logoPath ?? undefined : undefined;
  const showLogoReady = showLogo && logoReady;

  const hasRealEpisodes =
    detail.type === 'tv' &&
    !inProduction &&
    detail.seasons.some((s) => hasRealEpisodeMetadata(s.episodes));
  const episodeCount = hasRealEpisodes
    ? detail.seasons.reduce((sum, season) => sum + season.episodes.length, 0)
    : 0;
  const seasonCount = hasRealEpisodes ? detail.seasons.length : 0;
  const releaseDate = formatDateLabel(detail.releaseDate);

  const resumeEntry = Object.values(watchProgress)
    .filter((entry) => entry.id === detail.id && entry.type === detail.type && entry.positionSeconds > 0 && entry.progressRatio < 0.98)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const watchHref = watchPath(
    detail.status === LIVE_MOVIE_STATUS ? detail : { type: detail.type, id: detail.id },
    detail.type === 'tv' && resumeEntry?.season && resumeEntry.episode
      ? { season: resumeEntry.season, episode: resumeEntry.episode }
      : undefined,
  );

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
    !unreleased && detail.certification ? { term: 'Age rating', value: detail.certification } : null,
    detail.genres.length > 0 ? { term: 'Genres', value: detail.genres.join(', ') } : null,
    ratingLabel ? { term: 'Score', value: ratingLabel } : null,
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
                {ratingLabel && <span>{ratingLabel}</span>}
                <AvailabilityBadge item={detail} />
                {!unreleased && detail.certification && (
                  <b className="home-hero-cert">{detail.certification}</b>
                )}
                {upcoming && releaseDate ? <span>{releaseDate}</span> : detail.year > 0 && <span>{detail.year}</span>}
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
              {unreleased ? (
                <span className="dialog-pill">{inProduction ? 'In Production' : 'Upcoming'}</span>
              ) : (
                <Link href={watchHref} className="hero-play">
                  <PlayArrowIcon size={20} />
                  <span>
                    {detail.sourceUnavailable ? 'Check source' : resumeEntry
                      ? 'Resume'
                      : 'Watch'}
                  </span>
                </Link>
              )}
              {!unreleased && detail.sourceUnavailable && <span className="dialog-pill" role="status">Source unavailable</span>}

              {authState === 'signed-out' ? (
                <Link href="/login" className="dialog-pill">
                  Sign in to save
                </Link>
              ) : (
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

            {authState !== 'signed-out' && watchlistOpen && (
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

                <p className="watchlist-note">
                  {isGuestAccount
                    ? 'Lists are saved in this browser for your 30-day guest library.'
                    : 'Lists are saved to your profile.'}
                </p>
              </div>
            )}
          </div>
        </section>

        <nav className="title-detail-tabs" aria-label="Title sections">
          {hasOverview && <a href="#overview">Overview</a>}
          {detail.cast.length > 0 && <a href="#cast">Cast</a>}
          {hasRealEpisodes && <a href="#episodes">Episodes</a>}
          {detail.recommendations.length > 0 && <a href="#similar">More like this</a>}
        </nav>

        <div className="title-detail-body">
          <aside className="title-detail-aside" aria-label="Poster and key facts">
            <div className="detail-poster">
              <MediaImage
                src={detailPoster.src ?? detail.backdropPath}
                srcSet={detailPoster.srcSet}
                sizes="(max-width: 640px) 150px, (max-width: 980px) 170px, 280px"
                alt={detail.title}
                label={detail.title}
                width={320}
                height={480}
                loading="eager"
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
            {hasOverview && (
              <section id="overview" className="title-detail-section">
                <h2>Overview</h2>
                {detail.overview && <p className="detail-overview">{detail.overview}</p>}
                {ratingLabel && (
                  <div className="rating-box">
                    <strong>{ratingLabel}</strong>
                    <small>Catalogue rating</small>
                  </div>
                )}
              </section>
            )}

            {detail.cast.length > 0 && (
              <section id="cast" className="title-detail-section">
                <h2>Cast</h2>
                <div className="cast-grid">
                  {detail.cast.map((member) => {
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
              </section>
            )}

            {hasRealEpisodes && currentSeason && (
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
                    const epRuntime = typeof ep.runtime === 'number' && ep.runtime > 0 ? ep.runtime : null;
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
