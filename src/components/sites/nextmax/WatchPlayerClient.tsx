'use client';

import { recordOpening } from '@/lib/accountClient';
import {
  buildProgressKey,
  getSavedAudioLanguage,
  rememberWatchTitleMeta,
  saveAudioLanguage,
} from '@/lib/profileStorage';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  BLOCKED_PROVIDER_STREAMS,
  buildAllowedProviderEmbedUrl,
  getAllowedProvidersForTitle,
  getNextAllowedProvider,
  resolveAllowedProvider,
  type BlockedStreamRule,
  type StreamProviderId,
  type StreamTarget,
} from '@/data/providers';
import {
  AUDIO_LANGUAGE_OPTIONS,
  NEXUS_EMBED_ORIGIN,
  audioOptionLabel,
  createNexusHistoryId,
  formatPlayerTime,
  parseNexusHistoryMessage,
  resolveDefaultAudioLanguage,
  resolveInitialAudioPreference,
  type AudioLanguageOptionId,
} from '@/lib/nexusBridge';
import { formatReleaseDate, isUpcomingItem } from '@/lib/titleAvailability';
import { titlePath, watchPath } from '@/lib/slug';
import { LIVE_MOVIE_STATUS } from '@/lib/liveMovies';
import type { TitleDetail } from '@/types/nextmax';
import { useProfile } from './ProfileProvider';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import { WatchProgressEditor } from './WatchProgressEditor';

interface WatchPlayerClientProps {
  detail: Pick<
    TitleDetail,
    'type' | 'id' | 'title' | 'releaseDate' | 'status' | 'ambientColor' | 'runtime' | 'streamQuality'
  > & {
    originalLanguage?: string;
    posterPath?: string | null;
    seasons: Pick<TitleDetail['seasons'][number], 'seasonNumber' | 'episodes'>[];
  };
  available: boolean;
  season: number;
  episode: number;
  initialProvider?: string;
  blockedRules?: readonly BlockedStreamRule[];
}

interface PlaybackSnapshot {
  currentTime: number;
  duration: number;
}

type ProviderConfig = NonNullable<ReturnType<typeof resolveAllowedProvider>>;

interface Launch {
  position: number | null;
  audio: AudioLanguageOptionId;
  rollback?: AudioLanguageOptionId;
}

const SAVE_INTERVAL_SECONDS = 12;
const FIRST_FRAME_TIMEOUT_MS = 15_000;
const MIN_AUTO_RECORD_SECONDS = 5;
const PRIVACY_THIRD_PARTY_EMBEDS_PATH = '/privacy#third-party-embeds';
const SANDBOX = 'allow-scripts allow-same-origin allow-presentation';
// Filix withdraws playback when its own click handler cannot open a tab. Keep its
// popups sandboxed and keep top-level navigation blocked for every provider.
const FILIX_SANDBOX = `${SANDBOX} allow-popups`;

export function WatchProviderDisclosure({ provider }: { provider: ProviderConfig }) {
  const isExternalTab = provider.id === 'vidsrc';
  return (
    <div
      id="watch-provider-disclosure"
      className="player-notice self-center w-full"
      role="region"
      aria-label="Third-party player disclosure"
    >
      <p className="m-0">
        {isExternalTab ? (
          <>
            Opening <strong>{provider.label}</strong> ({provider.host}) launches a third-party
            player outside MovieDekho.{' '}
          </>
        ) : (
          <>
            Clicking Play loads third-party player <strong>{provider.label}</strong> (
            {provider.host}).{' '}
          </>
        )}
        {provider.label} operates independently from MovieDekho and may set cookies or show
        advertisements.{' '}
        <Link
          href={PRIVACY_THIRD_PARTY_EMBEDS_PATH}
          className="underline underline-offset-4 text-[var(--ink)] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          Read our Privacy Policy on third-party embeds
        </Link>
        .
      </p>
    </div>
  );
}

export function WatchPrePlayFacade({
  provider,
  failed = false,
  resumeSeconds = 0,
  onPlay,
}: {
  provider: ProviderConfig;
  failed?: boolean;
  resumeSeconds?: number;
  onPlay: () => void;
}) {
  return (
    <div className="player-frame">
      <button
        type="button"
        className="player-play-overlay"
        onClick={onPlay}
        aria-describedby="watch-provider-disclosure"
      >
        <span className="flex flex-col items-center gap-2">
          <span className="player-play-badge">
            {failed ? 'Try again' : resumeSeconds > 0 ? 'Resume at ' + formatPlayerTime(resumeSeconds) : 'Play'}
          </span>
          <span className="text-xs text-[#e2e5f0] bg-[#0b0d14]/85 px-3 py-1 rounded-full border border-white/20">
            External player: {provider.label} ({provider.host})
          </span>
        </span>
      </button>
    </div>
  );
}

function PlaybackStage({
  provider,
  target,
  rules,
  launch,
  title,
  onPlayback,
  onPause,
  onFailed,
}: {
  provider: ProviderConfig;
  target: StreamTarget;
  rules: readonly BlockedStreamRule[];
  launch: Launch;
  title: string;
  onPlayback: (playback: PlaybackSnapshot) => void;
  onPause: () => void;
  onFailed: () => void;
}) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const callbacks = useRef({ onPlayback, onPause, onFailed });
  const [historyId] = useState(createNexusHistoryId);
  const [status, setStatus] = useState('Starting video…');
  const [frameLoaded, setFrameLoaded] = useState(false);
  const isNexus = provider.id === 'nexus';
  const url = buildAllowedProviderEmbedUrl(provider, target, rules, {
    autoplay: true,
    audioLanguage: launch.audio,
    startAt: launch.position ?? undefined,
    history: isNexus ? { parentOrigin: window.location.origin, historyId } : null,
  });

  useEffect(() => {
    callbacks.current = { onPlayback, onPause, onFailed };
  }, [onPlayback, onPause, onFailed]);

  useEffect(() => {
    if (!url || (!isNexus && frameLoaded)) return;
    let session = '';
    let sequence = -1;
    let previousTime: number | null = null;
    let positionConfirmed = launch.position === null;
    let wasPlaying = false;
    let failed = false;
    let timer = window.setTimeout(fail, FIRST_FRAME_TIMEOUT_MS);
    if (!isNexus) return () => window.clearTimeout(timer);

    function fail() {
      if (failed) return;
      failed = true;
      window.clearTimeout(timer);
      callbacks.current.onFailed();
    }

    function receive(event: MessageEvent) {
      if (failed || event.source !== iframeRef.current?.contentWindow) return;
      const message = parseNexusHistoryMessage(event.data, event.origin, historyId);
      if (!message) return;
      if (message.event === 'unsupported') {
        fail();
        return;
      }
      if (message.event === 'ready' && message.sessionId !== session) {
        session = message.sessionId;
        sequence = message.sequence;
        previousTime = null;
        if (!wasPlaying && launch.position !== null && message.capabilities.seek) {
          iframeRef.current?.contentWindow?.postMessage(
            { type: 'nxsha:seek', version: 1, historyId, sessionId: session, currentTime: launch.position },
            NEXUS_EMBED_ORIGIN,
          );
        }
        return;
      }
      if (message.sessionId !== session || message.sequence <= sequence) return;
      sequence = message.sequence;
      const playback = message.playback;
      if (!playback) return;
      const { currentTime, duration, paused, ended } = playback;

      if (!positionConfirmed) {
        if (Math.abs(currentTime - (launch.position ?? 0)) > 3) return;
        positionConfirmed = true;
      }
      if (paused || ended) {
        previousTime = null;
        if (wasPlaying) {
          window.clearTimeout(timer);
          callbacks.current.onPause();
          setStatus(ended ? 'Playback finished.' : 'Paused at ' + formatPlayerTime(currentTime) + '.');
        }
        return;
      }
      const advanced = previousTime !== null && currentTime > previousTime && message.event !== 'seeked';
      previousTime = currentTime;
      if (!advanced) return;

      wasPlaying = true;
      window.clearTimeout(timer);
      timer = window.setTimeout(fail, FIRST_FRAME_TIMEOUT_MS);
      setStatus('Playing on Nexus · ' + formatPlayerTime(currentTime));
      callbacks.current.onPlayback({ currentTime, duration });
    }

    window.addEventListener('message', receive);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('message', receive);
    };
  }, [frameLoaded, historyId, isNexus, launch.position, url]);

  if (!url) return null;

  return (
    <>
      <div className="player-frame">
        <iframe
          ref={iframeRef}
          src={url}
          title={title}
          allow="autoplay; encrypted-media; fullscreen"
          allowFullScreen
          sandbox={isNexus ? SANDBOX : FILIX_SANDBOX}
          referrerPolicy="no-referrer"
          onLoad={isNexus ? undefined : () => setFrameLoaded(true)}
          onError={() => callbacks.current.onFailed()}
        />
      </div>
      <div className="player-controls">
        <span className="player-status" role="status">
          {isNexus || !frameLoaded
            ? status
            : 'Filix opened. Click the picture to play or pause; use its controls to seek and check available audio.'}
        </span>
        <a href={url} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
          Open player in a new tab
        </a>
      </div>
    </>
  );
}

export function WatchLookupUnavailable() {
  return (
    <div className="watch-page">
      <SiteHeader />
      <main className="watch-layout">
        <div className="watch-unavailable" role="status">
          <h1>Playback details are temporarily unavailable</h1>
          <p>The catalogue provider did not respond. Try again to check this title.</p>
          <button type="button" className="btn btn-ghost" onClick={() => window.location.reload()}>
            Check again
          </button>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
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

export function WatchSession({
  detail,
  available,
  season,
  episode,
  initialProvider,
  blockedRules = BLOCKED_PROVIDER_STREAMS,
  profileReady,
}: WatchPlayerClientProps & { profileReady: boolean }) {
  const { activeProfile, isGuestAccount, setAmbientColor, recordProgress, removeProgress, getProgressForTitle } = useProfile();
  const streamTarget: StreamTarget = { type: detail.type, id: detail.id, season, episode };
  const allowedProviders = getAllowedProvidersForTitle(streamTarget, blockedRules);
  const [manualProviderId, setManualProviderId] = useState<StreamProviderId | null>(null);
  const selectedProvider = resolveAllowedProvider(manualProviderId ?? initialProvider, streamTarget, blockedRules);
  const [audio, setAudio] = useState<AudioLanguageOptionId>('auto');
  const [launch, setLaunch] = useState<Launch | null>(null);
  const [generation, setGeneration] = useState(0);
  const [notice, setNotice] = useState('');
  const [failed, setFailed] = useState(false);
  const [restart, setRestart] = useState(false);
  const [retryAt, setRetryAt] = useState<number | null>(null);
  const latestPlayback = useRef<PlaybackSnapshot | null>(null);
  const lastSavedPosition = useRef(-Infinity);
  const switchingAudio = useRef(false);
  const attemptedProviders = useRef(new Set<StreamProviderId>());

  const inProduction = /^in production$/i.test(detail.status?.trim() ?? '');
  const isUpcoming = isUpcomingItem(detail) || inProduction;
  const seasons = detail.seasons;
  const currentSeason = detail.type === 'tv'
    ? seasons.find((item) => item.seasonNumber === season) ?? seasons[0]
    : undefined;
  const currentEpisode = currentSeason?.episodes.find((item) => item.episodeNumber === episode);
  const runtimeMinutes = currentEpisode?.runtime || detail.runtime;
  const progressKey = buildProgressKey(detail.type, detail.id, season, episode);
  const savedProgress = profileReady
    ? getProgressForTitle(detail.type, detail.id, detail.type === 'tv' ? season : undefined, detail.type === 'tv' ? episode : undefined)
    : null;
  const resumeAt = savedProgress && savedProgress.key === progressKey && savedProgress.progressRatio < 0.98
    ? savedProgress.positionSeconds
    : 0;
  const originalAudio = resolveDefaultAudioLanguage(detail.originalLanguage);

  useEffect(() => {
    rememberWatchTitleMeta(detail.type, detail.id, { title: detail.title, posterPath: detail.posterPath ?? null });
  }, [detail.id, detail.type, detail.title, detail.posterPath]);

  // Runs after hydration and before any Play click, so the first render stays
  // 'Auto' on both server and client. A saved preference never overrides a
  // Hindi original's own track.
  useEffect(() => {
    queueMicrotask(() => {
      setAudio(resolveInitialAudioPreference(detail.originalLanguage, getSavedAudioLanguage()));
    });
  }, [detail.originalLanguage]);

  useEffect(() => {
    if (!profileReady || isUpcoming || !available || isGuestAccount) return;
    recordOpening(activeProfile.id, progressKey, detail.title);
  }, [activeProfile.id, available, detail.title, isGuestAccount, isUpcoming, profileReady, progressKey]);

  function saveProgress(playback: PlaybackSnapshot | null, flush = false) {
    if (!playback || switchingAudio.current || playback.currentTime < MIN_AUTO_RECORD_SECONDS) return;
    if (Math.floor(playback.currentTime) === Math.floor(lastSavedPosition.current)) return;
    if (!flush && Math.abs(playback.currentTime - lastSavedPosition.current) < SAVE_INTERVAL_SECONDS) return;
    recordProgress({
      id: detail.id,
      type: detail.type,
      season: detail.type === 'tv' ? season : undefined,
      episode: detail.type === 'tv' ? episode : undefined,
      positionSeconds: playback.currentTime,
      durationSeconds: playback.duration,
    });
    lastSavedPosition.current = playback.currentTime;
  }

  function handlePlayback(playback: PlaybackSnapshot) {
    latestPlayback.current = playback;
    if (switchingAudio.current) {
      switchingAudio.current = false;
      setLaunch((current) => current ? { ...current, rollback: undefined } : current);
      setNotice('Playback resumed at ' + formatPlayerTime(playback.currentTime) + '. Check the active track in Nexus.');
    }
    saveProgress(playback);
  }

  function playbackPosition() {
    return latestPlayback.current?.currentTime ?? retryAt ?? (resumeAt > 0 ? resumeAt : restart ? 0 : null);
  }

  function startPlayer(providerId: StreamProviderId, position: number | null, requestedAudio: AudioLanguageOptionId, rollback?: AudioLanguageOptionId) {
    attemptedProviders.current.add(providerId);
    setManualProviderId(providerId);
    setFailed(false);
    switchingAudio.current = rollback !== undefined;
    setLaunch({ position, audio: requestedAudio, rollback });
    setGeneration((previous) => previous + 1);
    latestPlayback.current = null;
  }

  function chooseProvider(providerId: StreamProviderId) {
    if (selectedProvider?.id === providerId && !failed) return;
    const position = playbackPosition();
    saveProgress(latestPlayback.current, true);
    setNotice('');
    attemptedProviders.current.clear();
    if (launch && providerId !== 'vidsrc') {
      startPlayer(providerId, position, audio);
    } else {
      switchingAudio.current = false;
      setManualProviderId(providerId);
      setLaunch(null);
      setFailed(false);
    }
  }

  function tryAnotherProvider() {
    if (!selectedProvider) return;
    const next = getNextAllowedProvider(selectedProvider.id, streamTarget, blockedRules);
    if (next) chooseProvider(next.id);
  }

  function handleStartPlayback() {
    if (!selectedProvider || selectedProvider.id === 'vidsrc') return;
    attemptedProviders.current.clear();
    setNotice('');
    startPlayer(selectedProvider.id, playbackPosition(), audio);
  }

  function handleStartOver() {
    removeProgress(progressKey);
    lastSavedPosition.current = -Infinity;
    latestPlayback.current = null;
    switchingAudio.current = false;
    attemptedProviders.current.clear();
    setRestart(true);
    setRetryAt(null);
    setLaunch(null);
    setFailed(false);
    setNotice('Saved position cleared.');
  }

  function handlePlayerFailed() {
    if (!selectedProvider || !launch) return;
    if (switchingAudio.current && launch.rollback !== undefined) {
      switchingAudio.current = false;
      setAudio(launch.rollback);
      setRetryAt(launch.position);
      setLaunch(null);
      setNotice(audioOptionLabel(launch.audio) + ' audio request did not start. Your saved position is unchanged.');
      return;
    }

    const fallback = allowedProviders.find((provider) => provider.id !== 'vidsrc' && !attemptedProviders.current.has(provider.id));
    const position = latestPlayback.current?.currentTime ?? launch.position;
    saveProgress(latestPlayback.current, true);
    if (fallback) {
      // A failed source falls back on the title's own language, never a stale
      // preference that may not exist on the backup player.
      setAudio(originalAudio);
      setNotice(selectedProvider.label + ' did not start. Trying ' + fallback.label + ' automatically.');
      startPlayer(fallback.id, position, originalAudio);
    } else {
      setFailed(true);
      setNotice('Playback could not start. Try again or choose another player.');
    }
  }

  function handleAudioSelect(option: AudioLanguageOptionId) {
    if (option === audio || switchingAudio.current) return;
    const position = playbackPosition();
    saveAudioLanguage(option);
    setNotice('');
    if (selectedProvider?.id === 'nexus' && launch && !failed) {
      startPlayer('nexus', position, option, audio);
    }
    setAudio(option);
  }

  const externalEmbedUrl = selectedProvider
    ? buildAllowedProviderEmbedUrl(selectedProvider, streamTarget, blockedRules, { startAt: resumeAt || undefined })
    : null;
  const hasUsableSource = available && Boolean(externalEmbedUrl);
  const showEpisodes = !isUpcoming && Boolean(currentSeason?.episodes.length);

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

              <div className="audio-controls">
                <span className="audio-controls-label">Audio</span>
                <div className="audio-options" role="group" aria-label="Audio language">
                  {selectedProvider.id === 'nexus' ? AUDIO_LANGUAGE_OPTIONS.map((option) => (
                    <button
                      key={option.id}
                      type="button"
                      className="provider-option audio-option"
                      aria-pressed={audio === option.id}
                      disabled={launch?.rollback !== undefined}
                      onClick={() => handleAudioSelect(option.id)}
                    >
                      {option.code === null ? option.label : option.label + ' (request)'}
                    </button>
                  )) : (
                    <span className="player-status">
                      {originalAudio === 'auto' ? '' : audioOptionLabel(originalAudio) + ' is the original language. '}
                      Check Audio in {selectedProvider.label} for available tracks and dubs.
                    </span>
                  )}
                </div>
              </div>

              <div className="player-controls">
                <button type="button" className="btn btn-ghost" onClick={tryAnotherProvider}>
                  Try another player
                </button>
                {profileReady && (resumeAt > 0 || launch) && (
                  <button type="button" className="btn btn-ghost" onClick={handleStartOver}>Start over</button>
                )}
              </div>

              {notice && <p className="player-notice" role="status">{notice}</p>}

              {!profileReady ? (
                <div className="player-frame player-placeholder" aria-label="Loading profile" aria-busy="true" />
              ) : selectedProvider.id === 'vidsrc' ? (
                <div className="watch-unavailable external-player-panel">
                  <p>
                    <strong>VidSrc opens in a new tab, not inside MovieDekho.</strong>{' '}
                    Its player refuses to run inside MovieDekho&apos;s sandboxed frame, so VidSrc&apos;s own page
                    takes over. MovieDekho cannot see or save your progress while you watch there; Nexus does
                    keep your place.
                  </p>
                  <a href={externalEmbedUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
                    Open VidSrc in a new tab
                  </a>
                  <p className="player-status">
                    Nothing happened? Allow pop-ups for MovieDekho, or pick another player above.
                  </p>
                </div>
              ) : launch && !failed ? (
                <PlaybackStage
                  key={generation}
                  provider={selectedProvider}
                  target={streamTarget}
                  rules={blockedRules}
                  launch={launch}
                  title={detail.title + ' · ' + selectedProvider.label}
                  onPlayback={handlePlayback}
                  onPause={() => saveProgress(latestPlayback.current, true)}
                  onFailed={handlePlayerFailed}
                />
              ) : (
                <WatchPrePlayFacade
                  provider={selectedProvider}
                  failed={failed}
                  resumeSeconds={retryAt ?? resumeAt}
                  onPlay={handleStartPlayback}
                />
              )}

              {(!launch || failed || selectedProvider.id === 'vidsrc') && (
                <WatchProviderDisclosure provider={selectedProvider} />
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
              tracksProgress={selectedProvider?.id === 'nexus'}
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
