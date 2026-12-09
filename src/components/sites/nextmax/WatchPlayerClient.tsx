'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { STREAM_PROVIDERS, buildProviderEmbedUrl } from '@/data/providers';
import type { TitleDetail } from '@/types/nextmax';
import { useProfile } from './ProfileProvider';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';

interface WatchPlayerClientProps {
  detail: TitleDetail;
  season: number;
  episode: number;
}

type PlayerStatus = 'loading' | 'ready' | 'error';

export function WatchPlayerClient({
  detail,
  season,
  episode,
}: WatchPlayerClientProps) {
  const { setAmbientColor, getProgressForTitle, recordProgress } = useProfile();

  const [providerIndex, setProviderIndex] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [playerStatus, setPlayerStatus] = useState<PlayerStatus>('loading');

  const selectedProvider = STREAM_PROVIDERS[providerIndex] ?? STREAM_PROVIDERS[0];
  const externalEmbedUrl = buildProviderEmbedUrl(
    selectedProvider,
    detail.type,
    detail.id,
    season,
    episode
  );
  const playerUrl = `/api/player?provider=${encodeURIComponent(
    selectedProvider.label
  )}&host=${encodeURIComponent(
    selectedProvider.host
  )}&title=${encodeURIComponent(detail.title)}&type=${detail.type}&id=${
    detail.id
  }&season=${season}&episode=${episode}&backdrop=${encodeURIComponent(
    detail.backdropPath || ''
  )}`;

  const currentSeason =
    detail.type === 'tv'
      ? detail.seasons.find((s) => s.seasonNumber === season) ?? detail.seasons[0]
      : undefined;

  const currentEpisode = currentSeason?.episodes.find(
    (ep) => ep.episodeNumber === episode
  );

  const runtimeMinutes =
    currentEpisode?.runtime ??
    detail.runtime ??
    (detail.type === 'tv' ? 42 : 110);
  const durationSeconds = Math.max(60, runtimeMinutes * 60);

  useEffect(() => {
    setAmbientColor(detail.ambientColor || '#7c3aed');
    return () => {
      setAmbientColor('#7c3aed');
    };
  }, [detail.ambientColor, setAmbientColor]);

  useEffect(() => {
    const existing = getProgressForTitle(
      detail.type,
      detail.id,
      detail.type === 'tv' ? season : undefined,
      detail.type === 'tv' ? episode : undefined
    );
    const nextPosition =
      existing && existing.positionSeconds > 0
        ? existing.positionSeconds
        : Math.round(durationSeconds * 0.12);

    recordProgress({
      id: detail.id,
      type: detail.type,
      season: detail.type === 'tv' ? season : undefined,
      episode: detail.type === 'tv' ? episode : undefined,
      positionSeconds: nextPosition,
      durationSeconds,
    });
  }, [
    detail.id,
    detail.type,
    season,
    episode,
    durationSeconds,
    getProgressForTitle,
    recordProgress,
  ]);

  const handleSelectProvider = (index: number) => {
    setProviderIndex(index);
    setPlayerStatus('loading');
  };

  const handleReloadPlayer = () => {
    setReloadNonce((prev) => prev + 1);
    setPlayerStatus('loading');
  };

  const statusText =
    playerStatus === 'ready'
      ? `Playing (${selectedProvider.label})`
      : playerStatus === 'error'
        ? 'Unable to load this stream — try another provider or reload.'
        : 'Loading the player…';

  return (
    <>
      <SiteHeader />

      <main>
        <div className="watch-layout">
          <h1>{detail.title}</h1>

          {detail.type === 'tv' && (
            <p className="watch-episode-sub">
              SEASON {season}, EPISODE {episode}
            </p>
          )}

          {detail.type === 'tv' && detail.seasons.length > 0 && (
            <div className="season-tabs" aria-label="Seasons">
              {detail.seasons.map((s) => (
                <Link
                  key={s.seasonNumber}
                  href={`/watch/tv/${detail.id}?season=${s.seasonNumber}&episode=1`}
                  className="season-tab"
                  data-active={s.seasonNumber === season ? 'true' : undefined}
                >
                  Season {s.seasonNumber}
                </Link>
              ))}
            </div>
          )}

          <p className="watch-disclosure">
            Playback is provided by a third-party player. The player loads on
            this page, but playback starts only when you press play.
            Availability, advertising, and content rights for each title are
            outside this site’s control. FlickAdda hosts no media; only your own
            watch position is stored, in this browser.
          </p>

          <div className="provider-grid" role="group" aria-label="Stream providers">
            {STREAM_PROVIDERS.map((provider, index) => (
              <button
                key={provider.id}
                type="button"
                className="provider-option"
                aria-pressed={providerIndex === index}
                onClick={() => handleSelectProvider(index)}
              >
                {provider.label}
              </button>
            ))}
          </div>

          <div className="player-frame">
            <iframe
              key={`${selectedProvider.id}-${detail.type}-${detail.id}-${season}-${episode}-${reloadNonce}`}
              src={playerUrl}
              title={`${detail.title} — ${selectedProvider.label}`}
              allow="encrypted-media; autoplay *; fullscreen *"
              allowFullScreen
              referrerPolicy="no-referrer"
              onLoad={() => setPlayerStatus('ready')}
              onError={() => setPlayerStatus('error')}
            />
          </div>

          <div className="player-controls">
            <button
              type="button"
              className="btn btn-primary"
              onClick={handleReloadPlayer}
            >
              Reload player
            </button>
            <a
              href={externalEmbedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost"
            >
              Open {selectedProvider.host}
            </a>
            <span className="player-status" role="status" aria-live="polite">
              {statusText}
            </span>
          </div>

          {detail.type === 'tv' && currentSeason && (
            <>
              <h2>Episodes</h2>
              <div className="episode-list">
                {currentSeason.episodes.map((ep) => {
                  const isCurrent = ep.episodeNumber === episode;
                  return (
                    <Link
                      key={ep.id}
                      href={`/watch/tv/${detail.id}?season=${season}&episode=${ep.episodeNumber}`}
                      className="episode-row"
                      data-current={isCurrent ? 'true' : undefined}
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
                      {isCurrent && (
                        <span className="episode-now-playing">Now playing</span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </main>

      <SiteFooter />
    </>
  );
}
