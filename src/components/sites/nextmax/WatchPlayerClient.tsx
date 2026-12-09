'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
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

type PlayerStatus = 'loading' | 'opened' | 'slow' | 'error';

function EmbedPlayer({ url, title }: { url: string; title: string }) {
  const [status, setStatus] = useState<PlayerStatus>('loading');
  const loaded = useRef(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!loaded.current) setStatus('slow');
    }, 12_000);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <>
      <div className="player-frame">
        <iframe
          src={url}
          title={title}
          allow="encrypted-media; fullscreen"
          allowFullScreen
          sandbox="allow-scripts allow-same-origin allow-presentation"
          referrerPolicy="no-referrer"
          onLoad={() => {
            loaded.current = true;
            setStatus('opened');
          }}
          onError={() => {
            loaded.current = true;
            setStatus('error');
          }}
        />
      </div>
      <span className="player-status" role="status">
        {status === 'loading'
          ? 'Opening player…'
          : status === 'slow'
            ? 'Taking longer than expected. Try another stream or reload.'
            : status === 'error'
              ? 'Could not open this player. Try another stream or reload.'
              : 'If the video does not start, try another stream.'}
      </span>
    </>
  );
}

export function WatchPlayerClient({
  detail,
  season,
  episode,
}: WatchPlayerClientProps) {
  const { activeProfile } = useProfile();
  return (
    <WatchSession
      key={activeProfile.id}
      detail={detail}
      season={season}
      episode={episode}
      isKids={Boolean(activeProfile.isKids)}
    />
  );
}

function WatchSession({
  detail,
  season,
  episode,
  isKids,
}: WatchPlayerClientProps & { isKids: boolean }) {
  const { setAmbientColor } = useProfile();

  const [providerIndex, setProviderIndex] = useState(0);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [isPlayerOpen, setPlayerOpen] = useState(false);

  const selectedProvider = STREAM_PROVIDERS[providerIndex] ?? STREAM_PROVIDERS[0];
  const externalEmbedUrl = buildProviderEmbedUrl(
    selectedProvider,
    detail.type,
    detail.id,
    season,
    episode
  );
  const currentSeason =
    detail.type === 'tv'
      ? detail.seasons.find((s) => s.seasonNumber === season) ?? detail.seasons[0]
      : undefined;

  useEffect(() => {
    setAmbientColor(detail.ambientColor || '#7c3aed');
    return () => {
      setAmbientColor('#7c3aed');
    };
  }, [detail.ambientColor, setAmbientColor]);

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
                  aria-current={s.seasonNumber === season ? 'page' : undefined}
                  data-active={s.seasonNumber === season ? 'true' : undefined}
                >
                  Season {s.seasonNumber}
                </Link>
              ))}
            </div>
          )}

          <p className="watch-disclosure">
            {isKids
              ? 'External players and their ads are not available in Kids profiles.'
              : 'Choose a stream and open the external player. Availability varies, and watch position is not synced from external players.'}
          </p>

          {!isKids && (
            <>
              <div className="provider-grid" role="group" aria-label="Stream providers">
                {STREAM_PROVIDERS.map((provider, index) => (
                  <button
                    key={provider.id}
                    type="button"
                    className="provider-option"
                    aria-label={`${provider.label}: ${provider.host}`}
                    aria-pressed={providerIndex === index}
                    onClick={() => setProviderIndex(index)}
                  >
                    {provider.label}
                  </button>
                ))}
              </div>

              {isPlayerOpen ? (
                <>
                  <EmbedPlayer
                    key={`${selectedProvider.id}:${reloadNonce}`}
                    url={externalEmbedUrl}
                    title={`${detail.title} · ${selectedProvider.label}`}
                  />
                  <div className="player-controls">
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => setReloadNonce((prev) => prev + 1)}
                    >
                      Reload player
                    </button>
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setPlayerOpen(false)}
                    >
                      Close player
                    </button>
                  </div>
                </>
              ) : (
                <div className="player-frame player-placeholder">
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setPlayerOpen(true)}
                  >
                    Open {selectedProvider.label}
                  </button>
                  <span className="player-status">{selectedProvider.host}</span>
                </div>
              )}
            </>
          )}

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
                      aria-current={isCurrent ? 'page' : undefined}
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
                        <span className="episode-now-playing">Selected</span>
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
