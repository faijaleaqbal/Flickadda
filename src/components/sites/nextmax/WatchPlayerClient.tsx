'use client';

import { recordOpening } from '@/lib/accountClient';
import { buildProgressKey } from '@/lib/profileStorage';
import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  AUDIO_LANGUAGES,
  BLOCKED_PROVIDER_STREAMS,
  STREAM_PROVIDERS,
  buildAllowedProviderEmbedUrl,
  getAllowedProvidersForTitle,
  getNextAllowedProvider,
  resolveAllowedProvider,
  type AudioLanguageId,
  type BlockedStreamRule,
  type StreamProviderId,
} from '@/data/providers';
import { formatReleaseDate, isUpcomingItem } from '@/lib/titleAvailability';
import { titlePath, watchPath } from '@/lib/slug';
import { LIVE_MOVIE_STATUS } from '@/lib/liveMovies';
import type { TitleDetail } from '@/types/nextmax';
import { useProfile } from './ProfileProvider';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import { WatchProgressEditor } from './WatchProgressEditor';

interface WatchPlayerClientProps {
  detail: Pick<TitleDetail, 'type' | 'id' | 'title' | 'releaseDate' | 'status' | 'ambientColor' | 'runtime' | 'streamQuality'> & {
    seasons: Pick<TitleDetail['seasons'][number], 'seasonNumber' | 'episodes'>[];
  };
  available: boolean;
  season: number;
  episode: number;
  initialProvider?: string;
  blockedRules?: readonly BlockedStreamRule[];
}

type PlayerStatus = 'loading' | 'opened' | 'slow' | 'error';

const ALLOWED_PROVIDER_HOSTS = new Set<string>(STREAM_PROVIDERS.map((p) => p.host));

function isAllowedProviderUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' && ALLOWED_PROVIDER_HOSTS.has(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * The sandbox intentionally omits `allow-popups`: embedded players inject
 * pop-under ad scripts (Adsterra and similar) that used to open trading/ad tabs
 * whenever the player was clicked. Without the flag the browser blocks every
 * `window.open` from inside the embed, so no new tab can appear except through
 * the clearly labelled "Open … in a new tab" links below.
 */
const IFRAME_SANDBOX = 'allow-scripts allow-same-origin allow-presentation';

function EmbedPlayer({ url, title, onTryAnother, onReload }: {
  url: string;
  title: string;
  onTryAnother: () => void;
  onReload: () => void;
}) {
  const [status, setStatus] = useState<PlayerStatus>('loading');
  const loaded = useRef(false);
  const safeUrl = isAllowedProviderUrl(url) ? url : '';

  useEffect(() => {
    if (!safeUrl) return;
    let active = true;
    const timer = window.setTimeout(() => {
      if (active && !loaded.current) setStatus('slow');
    }, 12_000);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [safeUrl]);

  if (!safeUrl) {
    return (
      <div className="watch-unavailable">
        <p>Could not validate this player URL.</p>
      </div>
    );
  }

  return (
    <>
      <div className="player-frame">
        <iframe
          src={safeUrl}
          title={title}
          allow="encrypted-media; fullscreen"
          allowFullScreen
          sandbox={IFRAME_SANDBOX}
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
      <div className="player-controls">
        <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
          Open player in a new tab
        </a>
        <span className="player-status" role="status">
          {status === 'loading' ? 'Opening player…'
            : status === 'slow' ? 'This player is taking longer than expected.'
              : status === 'error' ? 'Could not open this player.'
                : 'Video not starting?'}
        </span>
        <button type="button" className="btn btn-ghost" onClick={onTryAnother}>
            Try another player
        </button>
        <button type="button" className="btn btn-ghost" onClick={onReload}>
          Reload player
        </button>
      </div>
    </>
  );
}

const PROVIDER_PREFERENCE_KEY = 'flickadda:stream-provider:v1';
const AUDIO_LANGUAGE_KEY = 'flickadda:audio-language:v1';
const noopSubscribe = () => () => {};

function readSavedProviderPreference(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(PROVIDER_PREFERENCE_KEY);
  } catch {
    return null;
  }
}

function readSavedAudioLanguage(): AudioLanguageId | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUDIO_LANGUAGE_KEY);
    return raw === 'hi' || raw === 'en' ? raw : null;
  } catch {
    return null;
  }
}

function persistProviderPreference(providerId: StreamProviderId): void {
  try {
    window.localStorage.setItem(PROVIDER_PREFERENCE_KEY, providerId);
  } catch {
    // Storage disabled — the choice still applies to this page view.
  }
}

function persistAudioLanguage(audioLang: AudioLanguageId): void {
  try {
    window.localStorage.setItem(AUDIO_LANGUAGE_KEY, audioLang);
  } catch {
    // Storage disabled — the choice still applies to this page view.
  }
}

export function WatchPlayerClient({
  detail,
  available,
  season,
  episode,
  initialProvider,
  blockedRules = BLOCKED_PROVIDER_STREAMS,
}: WatchPlayerClientProps) {
  const { activeProfile, hydrated } = useProfile();
  return (
    <WatchSession
      key={activeProfile?.id ?? 'default'}
      detail={detail}
      available={available}
      season={season}
      episode={episode}
      initialProvider={initialProvider}
      blockedRules={blockedRules}
      profileReady={hydrated}
    />
  );
}

function WatchSession({
  detail,
  available,
  season,
  episode,
  initialProvider,
  blockedRules = BLOCKED_PROVIDER_STREAMS,
  profileReady,
}: WatchPlayerClientProps & { profileReady: boolean }) {
  const { setAmbientColor, activeProfile, isGuestAccount } = useProfile();

  const streamTarget = {
    type: detail.type,
    id: detail.id,
    season: detail.type === 'tv' ? season : undefined,
    episode: detail.type === 'tv' ? episode : undefined,
  };
  const allowedProviders = getAllowedProvidersForTitle(streamTarget, blockedRules);
  const savedProvider = useSyncExternalStore(noopSubscribe, readSavedProviderPreference, () => null);
  const savedAudioLang = useSyncExternalStore(noopSubscribe, readSavedAudioLanguage, () => null);
  const [manualProviderId, setManualProviderId] = useState<StreamProviderId | null>(null);
  const [manualAudioLang, setManualAudioLang] = useState<AudioLanguageId | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const inProduction = /^in production$/i.test(detail.status?.trim() ?? '');
  const isUpcoming = isUpcomingItem(detail) || inProduction;
  const seasons = Array.isArray(detail.seasons) ? detail.seasons : [];
  const currentSeason =
    detail.type === 'tv'
      ? seasons.find((s) => s.seasonNumber === season) ?? seasons[0]
      : undefined;
  const currentEpisode = currentSeason?.episodes?.find((ep) => ep.episodeNumber === episode);

  useEffect(() => {
    if (!profileReady || isUpcoming || !available || isGuestAccount) return;
    // History records only that this page was opened. Playback percentage is
    // saved explicitly by the viewer; iframes cannot report it cross-origin.
    recordOpening(activeProfile.id, buildProgressKey(detail.type, detail.id, season, episode), detail.title);
  }, [
    available,
    isGuestAccount,
    profileReady,
    isUpcoming,
    activeProfile.id,
    detail.type,
    detail.id,
    detail.title,
    season,
    episode,
  ]);

  const selectedProvider = resolveAllowedProvider(
    manualProviderId ?? allowedProviders.find((provider) => provider.id === initialProvider)?.id ?? savedProvider,
    streamTarget,
    blockedRules
  );
  // A manual choice is remembered across titles; the stored preference is
  // validated on every load, so a pruned or blocked provider never sticks.
  function chooseProvider(providerId: StreamProviderId) {
    setManualProviderId(providerId);
    persistProviderPreference(providerId);
  }
  function tryAnotherProvider() {
    if (!selectedProvider) return;
    const next = getNextAllowedProvider(selectedProvider.id, streamTarget, blockedRules);
    if (next) chooseProvider(next.id);
  }

  const selectedAudioLang: AudioLanguageId = manualAudioLang ?? savedAudioLang ?? 'en';
  function chooseAudioLang(audioLang: AudioLanguageId) {
    setManualAudioLang(audioLang);
    persistAudioLanguage(audioLang);
  }

  const externalEmbedUrl = selectedProvider
    ? buildAllowedProviderEmbedUrl(selectedProvider, streamTarget, blockedRules, selectedAudioLang)
    : null;
  const hasUsableSource = available && Boolean(selectedProvider && externalEmbedUrl);
  const showEpisodes = !isUpcoming && Boolean(currentSeason?.episodes.length);

  const runtimeMinutes =
    (currentEpisode?.runtime && currentEpisode.runtime > 0
      ? currentEpisode.runtime
      : null) ?? detail.runtime;

  useEffect(() => {
    setAmbientColor(detail.ambientColor || '#7c3aed');
    return () => {
      setAmbientColor('#7c3aed');
    };
  }, [detail.ambientColor, setAmbientColor]);

  return (
    <div className="watch-page">
      <SiteHeader />

      <main>
        <div className="watch-layout">
          <h1>{detail.title}</h1>

          {detail.type === 'tv' && (
            <p className="watch-episode-sub">
              SEASON {season}, EPISODE {episode}
            </p>
          )}

          {isUpcoming ? (
            <div className="watch-unavailable">
              <p>
                {inProduction
                  ? 'This title is currently in production. No player is available yet.'
                  : 'This title is marked as upcoming. No player is available yet.'}
              </p>
              <Link href={titlePath(detail.type, detail.id, detail.title)} className="btn btn-ghost">View title details</Link>
            </div>
          ) : !hasUsableSource || !selectedProvider || !externalEmbedUrl ? (
            <div className="watch-unavailable" role="status">
              <p>Source unavailable. A matching source for {detail.title} could not be confirmed right now.</p>
              <button type="button" className="btn btn-ghost" onClick={() => window.location.reload()}>
                Check again
              </button>
            </div>
          ) : (
            <>
              <div className="provider-grid" role="group" aria-label="Stream providers">
                {allowedProviders.map((provider) => (
                  <button
                    key={provider.id}
                    type="button"
                    className="provider-option"
                    aria-label={provider.label}
                    title={provider.host}
                    aria-pressed={selectedProvider.id === provider.id}
                    onClick={() => chooseProvider(provider.id)}
                  >
                    {provider.label}
                  </button>
                ))}
              </div>

              <label className="watch-audio">
                Audio preference
                <select
                  value={selectedAudioLang}
                  onChange={(event) => chooseAudioLang(event.currentTarget.value === 'hi' ? 'hi' : 'en')}
                >
                  {AUDIO_LANGUAGES.map((lang) => <option key={lang.id} value={lang.id}>{lang.label}</option>)}
                </select>
              </label>

              {profileReady && selectedProvider.id === 'vidsrc' ? (
                <a href={externalEmbedUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                  Open VidSrc in a new tab
                </a>
              ) : profileReady ? (
                <EmbedPlayer
                  key={`${selectedProvider.id}:${detail.type}:${detail.id}:${season}:${episode}:${selectedAudioLang}:${reloadNonce}`}
                  url={externalEmbedUrl}
                  title={`${detail.title} · ${selectedProvider.label}`}
                  onTryAnother={tryAnotherProvider}
                  onReload={() => setReloadNonce((prev) => prev + 1)}
                />
              ) : (
                <div className="player-frame player-placeholder" aria-label="Loading profile" aria-busy="true" />
              )}
              {selectedProvider.id === 'vidsrc' && detail.streamQuality ? (
                <p className="watch-disclosure quality-note">
                  Provider reports this title in up to {detail.streamQuality}.
                </p>
              ) : null}
              <p className="watch-disclosure">
                {selectedProvider.id === 'vidsrc'
                  ? 'VidSrc opens in its own tab for playback.'
                  : 'Audio preference is sent to the player. Use its audio menu to see which tracks are available.'}
              </p>
              {selectedProvider.id === 'filix' && (
                <p className="watch-disclosure">If Filix stays on “Connecting” or “Buffering”, use Try another player.</p>
              )}
            </>
          )}

          {!isUpcoming && profileReady && (
            <WatchProgressEditor
              id={detail.id}
              type={detail.type}
              season={detail.type === 'tv' ? season : undefined}
              episode={detail.type === 'tv' ? episode : undefined}
              runtimeMinutes={runtimeMinutes}
            />
          )}

          {showEpisodes && (
            <nav className="season-tabs" aria-label="Seasons">
              {seasons.map((s) => (
                <Link
                  prefetch={false}
                  key={s.seasonNumber}
                  href={watchPath(detail.status === LIVE_MOVIE_STATUS ? detail : { type: detail.type, id: detail.id },
                    { season: s.seasonNumber, episode: s.episodes?.[0]?.episodeNumber ?? 1 })}
                  className="season-tab"
                  aria-current={s.seasonNumber === season ? 'page' : undefined}
                  data-active={s.seasonNumber === season ? 'true' : undefined}
                >
                  Season {s.seasonNumber}
                </Link>
              ))}
            </nav>
          )}

          {showEpisodes && currentSeason && (
            <>
              <h2>Episodes</h2>
              <div className="episode-list">
                {currentSeason.episodes.map((ep) => {
                  const isCurrent = ep.episodeNumber === episode;
                  const epRuntime = typeof ep.runtime === 'number' && ep.runtime > 0 ? ep.runtime : null;
                  const airDateLabel = ep.airDate ? formatReleaseDate(ep.airDate) || ep.airDate : null;
                  return (
                    <Link
                      prefetch={false}
                      key={ep.id}
                      href={watchPath(detail.status === LIVE_MOVIE_STATUS ? detail : { type: detail.type, id: detail.id },
                        { season, episode: ep.episodeNumber })}
                      className="episode-row"
                      aria-current={isCurrent ? 'page' : undefined}
                      data-current={isCurrent ? 'true' : undefined}
                    >
                      <div className="episode-row-main">
                        <strong>
                          {ep.episodeNumber}. {ep.name || `Episode ${ep.episodeNumber}`}
                        </strong>
                        {(airDateLabel || epRuntime || ep.overview) && (
                          <p>
                            {[airDateLabel, epRuntime ? `${epRuntime} min` : null, ep.overview || null]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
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
          <Link
            href={titlePath(detail.type, detail.id, detail.title)}
            className="watch-details-link"
          >
            Back to title details
          </Link>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
