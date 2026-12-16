'use client';

import { recordOpening } from '@/lib/accountClient';
import {
  buildProgressKey,
  getSavedAudioLanguage,
  rememberWatchTitleMeta,
  saveAudioLanguage,
} from '@/lib/profileStorage';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  BLOCKED_PROVIDER_STREAMS,
  STREAM_PROVIDERS,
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
  type AudioLanguageCode,
  type AudioLanguageOptionId,
  type NexusPlayback,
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

type PlayerPhase = 'loading' | 'starting' | 'opened' | 'playing' | 'paused' | 'ended';

type PlayerFailureReason = 'no-ready' | 'unsupported' | 'timeout' | 'no-load';

interface PlaybackSnapshot {
  currentTime: number;
  duration: number;
  paused: boolean;
  ended: boolean;
}

interface AudioSwitchState {
  from: AudioLanguageOptionId;
  to: AudioLanguageOptionId;
  at: number;
  /** True while a previously playing video is being reloaded at its timestamp. */
  playing: boolean;
  /**
   * First playback timestamp reported after the switch. A switch only counts as
   * successful once the timeline moves *past* this frame: Nexus keeps posting
   * the same frozen timestamp while it is stuck looking for a track it does not
   * have, which is indistinguishable from playback by position alone.
   */
  firstFrame: number | null;
}

interface AutoFallbackState {
  from: StreamProviderId;
  to: StreamProviderId;
}

interface FailureState {
  failedProviderId: StreamProviderId;
  reason: PlayerFailureReason;
  afterFallback: boolean;
}

interface PlayerNotice {
  tone: 'warning' | 'success';
  text: string;
}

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
/**
 * `autoplay` lets a user-clicked reload, audio switch, or backup keep playing
 * without a second click. It is unrelated to the popup permissions above.
 */
const IFRAME_ALLOW = 'autoplay; encrypted-media; fullscreen';

/** Nexus sends `ready` within a few seconds; missing it means the embed itself did not load. */
const NEXUS_READY_TIMEOUT_MS = 20_000;
/** Nexus takes roughly 20–35 s to pick a source and start playing after Play is pressed. */
const NEXUS_STARTUP_TIMEOUT_MS = 45_000;
/** Filix is a plain page load; a missing load event means the backup embed did not open. */
const PLAYER_LOAD_TIMEOUT_MS = 15_000;

type ProviderConfig = (typeof STREAM_PROVIDERS)[number];

interface PlayerStageProps {
  provider: ProviderConfig;
  url: string;
  title: string;
  historyId: string | null;
  autoPlay: boolean;
  initialSeekSeconds: number;
  /** The viewer explicitly chose Start over, so 0 is a real target, not "none". */
  explicitSeekZero?: boolean;
  contextHint: string | null;
  onPlayback: (playback: PlaybackSnapshot) => void;
  onFailed: (reason: PlayerFailureReason, canAutoResume: boolean) => void;
  onStartPlayback: () => void;
  onTryAnother: () => void;
  onReload: () => void;
  onEngaged?: () => void;
  onOpened?: () => void;
}

/**
 * Renders one provider iframe for a single "generation". Nexus embeds report
 * real state through their parent history bridge, so status here reflects
 * playback instead of only the iframe `load` event.
 */
function PlayerStage({
  provider,
  url,
  title,
  historyId,
  autoPlay,
  initialSeekSeconds,
  explicitSeekZero = false,
  contextHint,
  onPlayback,
  onFailed,
  onStartPlayback,
  onTryAnother,
  onReload,
  onEngaged,
  onOpened,
}: PlayerStageProps) {
  const safeUrl = isAllowedProviderUrl(url) ? url : '';
  const isNexus = provider.id === 'nexus';
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const engageRef = useRef<() => void>(() => {});
  const filixDoneRef = useRef(false);
  const callbacksRef = useRef({ onPlayback, onFailed, onEngaged, onOpened });
  const [phase, setPhase] = useState<PlayerPhase>('loading');
  const [nexusReady, setNexusReady] = useState(false);
  /**
   * Live bridge state for this iframe mount. `initialSeekSeconds` can arrive
   * after Nexus already reported `ready` (profile hydration, a saved resume
   * point resolving late), and the old code only ever sent a seek from inside
   * the `ready` handler — which meant that resume silently fell back to 0:00.
   */
  const bridgeRef = useRef({ ready: false, sessionId: '', canSeek: false, time: 0 });
  const [startedOnce, setStartedOnce] = useState(false);
  const [playbackView, setPlaybackView] = useState<PlaybackSnapshot | null>(null);

  useEffect(() => {
    callbacksRef.current = { onPlayback, onFailed, onEngaged, onOpened };
  }, [onPlayback, onFailed, onEngaged, onOpened]);

  useEffect(() => {
    if (!safeUrl || !isNexus || !historyId) return;
    let active = true;
    let failed = false;
    let ready = false;
    let started = false;
    let engaged = false;
    const autoplayStarted = autoPlay;
    let pendingSeek =
      Number.isFinite(initialSeekSeconds) && initialSeekSeconds > 0.5 ? initialSeekSeconds : null;
    let lastPlaybackTime = 0;
    let readyTimer = 0;
    let startupTimer = 0;

    function clearStartupTimer() {
      if (startupTimer) {
        window.clearTimeout(startupTimer);
        startupTimer = 0;
      }
    }

    function fail(reason: PlayerFailureReason) {
      if (!active || failed) return;
      failed = true;
      clearStartupTimer();
      window.clearTimeout(readyTimer);
      callbacksRef.current.onFailed(reason, engaged || autoplayStarted);
    }

    function armStartupTimer() {
      if (!active || failed || started || startupTimer || !(engaged || autoplayStarted)) return;
      setPhase('starting');
      startupTimer = window.setTimeout(() => {
        startupTimer = 0;
        fail('timeout');
      }, NEXUS_STARTUP_TIMEOUT_MS);
    }

    function engage() {
      if (!active) return;
      engaged = true;
      callbacksRef.current.onEngaged?.();
      if (ready) armStartupTimer();
    }

    function handleBlur() {
      if (active && document.activeElement === iframeRef.current) engage();
    }

    function requestSeek(sessionId: string) {
      if (pendingSeek === null) return;
      iframeRef.current?.contentWindow?.postMessage(
        { type: 'nxsha:seek', version: 1, historyId, sessionId, currentTime: pendingSeek },
        NEXUS_EMBED_ORIGIN
      );
    }

    function handleMessage(event: MessageEvent) {
      if (event.source !== iframeRef.current?.contentWindow) return;
      if (!active || failed) return;
      const message = parseNexusHistoryMessage(event.data, event.origin, historyId ?? '');
      if (!message) return;

      if (message.event === 'unsupported') {
        // Nexus handed playback to an external embed it cannot report or seek.
        fail('unsupported');
        return;
      }

      if (message.event === 'ready') {
        const wasStarted = started;
        ready = true;
        bridgeRef.current.ready = true;
        bridgeRef.current.sessionId = message.sessionId;
        bridgeRef.current.canSeek = message.capabilities.seek;
        started = false;
        window.clearTimeout(readyTimer);
        readyTimer = 0;
        setNexusReady(true);
        if (wasStarted) {
          // Nexus replaced the video element (new internal source or retry): pick up where the viewer was.
          clearStartupTimer();
          setPhase('starting');
          if (lastPlaybackTime > 1) pendingSeek = lastPlaybackTime;
        }
        if (message.capabilities.seek) {
          if (explicitSeekZero) {
            iframeRef.current?.contentWindow?.postMessage(
              { type: 'nxsha:seek', version: 1, historyId, sessionId: message.sessionId, currentTime: 0 },
              NEXUS_EMBED_ORIGIN
            );
          } else {
            requestSeek(message.sessionId);
          }
        }
        armStartupTimer();
        return;
      }

      const playback: NexusPlayback | null = message.playback;
      if (!playback) return;
      started = true;
      bridgeRef.current.time = playback.currentTime;
      if (message.sessionId) bridgeRef.current.sessionId = message.sessionId;
      bridgeRef.current.canSeek = message.capabilities.seek;
      lastPlaybackTime = playback.currentTime;
      pendingSeek = null;
      clearStartupTimer();
      setStartedOnce(true);
      const snapshot: PlaybackSnapshot = {
        currentTime: playback.currentTime,
        duration: playback.duration,
        paused: playback.paused,
        ended: playback.ended,
      };
      setPlaybackView(snapshot);
      setPhase(playback.ended ? 'ended' : playback.paused ? 'paused' : 'playing');
      callbacksRef.current.onPlayback(snapshot);
    }

    engageRef.current = engage;
    if (autoplayStarted) armStartupTimer();
    readyTimer = window.setTimeout(() => fail('no-ready'), NEXUS_READY_TIMEOUT_MS);
    window.addEventListener('message', handleMessage);
    window.addEventListener('blur', handleBlur);

    return () => {
      active = false;
      window.clearTimeout(readyTimer);
      clearStartupTimer();
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('blur', handleBlur);
      if (engageRef.current === engage) engageRef.current = () => {};
    };
  }, [safeUrl, isNexus, historyId, autoPlay, initialSeekSeconds, explicitSeekZero]);

  useEffect(() => {
    if (!safeUrl || isNexus) return;
    let active = true;
    filixDoneRef.current = false;
    const timer = window.setTimeout(() => {
      if (!active || filixDoneRef.current) return;
      filixDoneRef.current = true;
      callbacksRef.current.onFailed('no-load', false);
    }, PLAYER_LOAD_TIMEOUT_MS);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [safeUrl, isNexus]);

  /**
   * Re-applies a resume/late-arriving seek once the bridge is ready. Nexus only
   * accepts seeks after `ready`, so a target that shows up later must be sent
   * here instead of being dropped.
   */
  useEffect(() => {
    if (!safeUrl || !isNexus || !historyId) return;
    const bridge = bridgeRef.current;
    if (!bridge.ready || !bridge.sessionId || !bridge.canSeek) return;
    const target = Math.floor(initialSeekSeconds);
    // Nexus remembers its own last position inside the embed, so "Start over"
    // has to send a literal 0 instead of relying on a fresh mount.
    if (!(target > 0.5) && !explicitSeekZero) return;
    if (!explicitSeekZero && Math.abs(bridge.time - target) < 3) return;
    iframeRef.current?.contentWindow?.postMessage(
      { type: 'nxsha:seek', version: 1, historyId, sessionId: bridge.sessionId, currentTime: target },
      NEXUS_EMBED_ORIGIN
    );
  }, [safeUrl, isNexus, historyId, initialSeekSeconds, explicitSeekZero]);


  if (!safeUrl) {
    return (
      <div className="watch-unavailable">
        <p>Could not validate this player URL.</p>
      </div>
    );
  }

  const busy = phase === 'loading' || phase === 'starting';
  /**
   * MovieDekho's own Play control starts Nexus with `autoplay=true`. Nexus's embed
   * injects a pop-under ad script whose click handler can swallow the first click
   * inside the iframe, so the start action must never be handled by the embed.
   */
  const showPlayOverlay = isNexus && !autoPlay && !startedOnce;
  let statusText: string;
  if (!isNexus) {
    statusText =
      phase === 'opened'
        ? `${provider.label} opened — press play inside the player if it does not start on its own.`
        : `Opening ${provider.label}…`;
  } else if (busy && contextHint && (!nexusReady || phase === 'starting')) {
    statusText = contextHint;
  } else if (phase === 'loading') {
    statusText = nexusReady ? 'Player ready — press Play to start.' : 'Opening Nexus…';
  } else if (phase === 'starting') {
    statusText = 'Starting your video… Nexus is finding a working source (this can take about 30 seconds).';
  } else if (phase === 'playing' && playbackView) {
    statusText = `Playing on ${provider.label} · ${formatPlayerTime(playbackView.currentTime)} / ${formatPlayerTime(playbackView.duration)}`;
  } else if (phase === 'paused' && playbackView) {
    statusText = `Paused at ${formatPlayerTime(playbackView.currentTime)}.`;
  } else if (phase === 'ended') {
    statusText = 'Playback finished. Use the player to replay.';
  } else {
    statusText = 'Video not starting?';
  }

  return (
    <>
      <div className="player-frame">
        <iframe
          ref={iframeRef}
          src={safeUrl}
          title={title}
          allow={IFRAME_ALLOW}
          allowFullScreen
          sandbox={IFRAME_SANDBOX}
          referrerPolicy="no-referrer"
          onLoad={() => {
            if (isNexus || filixDoneRef.current) return;
            filixDoneRef.current = true;
            setPhase('opened');
            callbacksRef.current.onOpened?.();
          }}
          onError={() => {
            if (isNexus || filixDoneRef.current) return;
            filixDoneRef.current = true;
            callbacksRef.current.onFailed('no-load', false);
          }}
          onFocus={() => {
            if (isNexus) engageRef.current();
          }}
        />
        {showPlayOverlay && (
          <button
            type="button"
            className="player-play-overlay"
            aria-label={`Play on ${provider.label}`}
            onClick={onStartPlayback}
          >
            <span className="player-play-badge" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
                <path d="M8 5.5v13l11-6.5z" />
              </svg>
              Play
            </span>
          </button>
        )}
      </div>
      <div className="player-controls">
        <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
          Open player in a new tab
        </a>
        <span className="player-status" role="status">{statusText}</span>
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

function PlaybackStage({
  provider,
  target,
  rules,
  audioLanguage,
  autoPlay,
  initialSeekSeconds,
  explicitSeekZero,
  contextHint,
  title,
  onPlayback,
  onFailed,
  onStartPlayback,
  onTryAnother,
  onReload,
  onEngaged,
  onOpened,
}: {
  provider: ProviderConfig;
  target: StreamTarget;
  rules: readonly BlockedStreamRule[];
  audioLanguage: AudioLanguageOptionId;
  autoPlay: boolean;
  initialSeekSeconds: number;
  explicitSeekZero?: boolean;
  contextHint: string | null;
  title: string;
  onPlayback: (playback: PlaybackSnapshot) => void;
  onFailed: (reason: PlayerFailureReason, canAutoResume: boolean) => void;
  onStartPlayback: () => void;
  onTryAnother: () => void;
  onReload: () => void;
  onEngaged?: () => void;
  onOpened?: () => void;
}) {
  // Remounted for every provider/reload/audio generation, so each mount gets its own bridge id.
  const [nexusHistoryId] = useState(() => (provider.id === 'nexus' ? createNexusHistoryId() : ''));
  const parentOrigin = typeof window === 'undefined' ? '' : window.location.origin;
  const url =
    buildAllowedProviderEmbedUrl(provider, target, rules, {
      audioLanguage: audioLanguage === 'auto' ? null : audioLanguage,
      autoplay: autoPlay,
      history: provider.id === 'nexus' ? { parentOrigin, historyId: nexusHistoryId } : null,
    }) ?? '';
  return (
    <PlayerStage
      provider={provider}
      url={url}
      title={title}
      historyId={provider.id === 'nexus' ? nexusHistoryId : null}
      autoPlay={autoPlay}
      initialSeekSeconds={initialSeekSeconds}
      explicitSeekZero={explicitSeekZero}
      contextHint={contextHint}
      onPlayback={onPlayback}
      onFailed={onFailed}
      onStartPlayback={onStartPlayback}
      onTryAnother={onTryAnother}
      onReload={onReload}
      onEngaged={onEngaged}
      onOpened={onOpened}
    />
  );
}

const PROVIDER_PREFERENCE_KEY = 'moviedekho:stream-provider:v1';
const AUTO_RECORD_INTERVAL_MS = 12_000;
const MIN_AUTO_RECORD_SECONDS = 5;
/**
 * A language switch that has not produced playable audio in this window is
 * treated as unavailable: the player rolls back instead of spinning forever.
 * Nexus normally reports within a few seconds, so a longer wait only freezes
 * the viewer in front of a stuck source.
 */
const AUDIO_SWITCH_TIMEOUT_MS = 10_000;
/**
 * Nexus can legitimately need 20-35 s to pick a source after a reload, so a
 * switch that has reported nothing at all gets this single extension; once the
 * embed has reported a frame, 10 s of no movement is a real failure.
 */
const AUDIO_SWITCH_EXTENDED_TIMEOUT_MS = 25_000;
const AUDIO_UNAVAILABLE_KEY_PREFIX = 'moviedekho:audio-unavailable:v1:';
/** A transient provider hiccup should not disable a language forever. */
const AUDIO_UNAVAILABLE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function audioUnavailableKey(type: string, id: number): string {
  return `${AUDIO_UNAVAILABLE_KEY_PREFIX}${type}:${id}`;
}

/** Language codes this browser has seen fail for this exact title. */
function readUnavailableAudio(type: string, id: number): AudioLanguageCode[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(audioUnavailableKey(type, id));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return [];
    const now = Date.now();
    const codes = Object.entries(parsed as Record<string, unknown>)
      .filter(([code, at]) => (code === 'en' || code === 'hi') && typeof at === 'number' && now - at < AUDIO_UNAVAILABLE_TTL_MS)
      .map(([code]) => code as AudioLanguageCode);
    return codes;
  } catch {
    return [];
  }
}

function writeUnavailableAudio(type: string, id: number, code: AudioLanguageCode, unavailable: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    const current = readUnavailableAudio(type, id);
    const next = unavailable
      ? [...new Set([...current, code])]
      : current.filter((entry) => entry !== code);
    const payload = Object.fromEntries(next.map((entry) => [entry, Date.now()]));
    if (next.length === 0) {
      window.localStorage.removeItem(audioUnavailableKey(type, id));
    } else {
      window.localStorage.setItem(audioUnavailableKey(type, id), JSON.stringify(payload));
    }
  } catch {
    // Storage disabled
  }
}

function clearSavedProviderPreference(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PROVIDER_PREFERENCE_KEY);
  } catch {
    // Storage disabled
  }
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

function WatchSession({
  detail,
  available,
  season,
  episode,
  initialProvider,
  blockedRules = BLOCKED_PROVIDER_STREAMS,
  profileReady,
}: WatchPlayerClientProps & { profileReady: boolean }) {
  const { setAmbientColor, activeProfile, isGuestAccount, authState, getProgressForTitle, recordProgress } =
    useProfile();

  const streamTarget = {
    type: detail.type,
    id: detail.id,
    season: detail.type === 'tv' ? season : undefined,
    episode: detail.type === 'tv' ? episode : undefined,
  };
  const allowedProviders = getAllowedProvidersForTitle(streamTarget, blockedRules);
  const [manualProviderId, setManualProviderId] = useState<StreamProviderId | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [audioLanguage, setAudioLanguage] = useState<AudioLanguageOptionId>(
    () => getSavedAudioLanguage() ?? resolveDefaultAudioLanguage(detail.originalLanguage)
  );
  const [unavailableAudio, setUnavailableAudio] = useState<AudioLanguageCode[]>(() =>
    readUnavailableAudio(detail.type, detail.id)
  );
  const [audioSwitch, setAudioSwitch] = useState<AudioSwitchState | null>(null);
  const [autoFallback, setAutoFallback] = useState<AutoFallbackState | null>(null);
  const [failure, setFailure] = useState<FailureState | null>(null);
  const [notice, setNotice] = useState<PlayerNotice | null>(null);
  const [contextHint, setContextHint] = useState<string | null>(null);
  const [stageAutoplay, setStageAutoplay] = useState(false);
  const [stageSeek, setStageSeek] = useState<number | null>(null);
  const [nexusEngaged, setNexusEngaged] = useState(false);
  const [filixOpened, setFilixOpened] = useState(false);
  const lastPlaybackRef = useRef<PlaybackSnapshot | null>(null);
  const lastNexusReportAtRef = useRef(0);
  const lastSavedAtRef = useRef(0);
  const lastSavedPositionRef = useRef(-1);
  const elapsedFallbackSecondsRef = useRef(0);
  const seededProgressRef = useRef(false);
  /** Non-null while an audio switch is in flight; guards progress writes. */
  const audioSwitchRef = useRef<AudioSwitchState | null>(null);
  /** Progress as it stood before the switch, so a failure can restore it. */
  const preSwitchProgressRef = useRef<{ positionSeconds: number; durationSeconds: number } | null>(null);
  const inProduction = /^in production$/i.test(detail.status?.trim() ?? '');
  const isUpcoming = isUpcomingItem(detail) || inProduction;
  const seasons = Array.isArray(detail.seasons) ? detail.seasons : [];
  const currentSeason =
    detail.type === 'tv'
      ? seasons.find((s) => s.seasonNumber === season) ?? seasons[0]
      : undefined;
  const currentEpisode = currentSeason?.episodes?.find((ep) => ep.episodeNumber === episode);

  const runtimeMinutes =
    (currentEpisode?.runtime && currentEpisode.runtime > 0
      ? currentEpisode.runtime
      : null) ?? detail.runtime;
  const effectiveDurationSeconds =
    runtimeMinutes && runtimeMinutes > 0
      ? Math.round(runtimeMinutes * 60)
      : detail.type === 'tv'
        ? 45 * 60
        : 120 * 60;

  useEffect(() => {
    if (detail.title) {
      rememberWatchTitleMeta(detail.type, detail.id, {
        title: detail.title,
        posterPath: detail.posterPath ?? null,
      });
    }
    if (detail.posterPath !== undefined && detail.originalLanguage !== undefined) return;
    let active = true;
    fetch(`/api/title/${detail.type}/${detail.id}?view=card`)
      .then((res) => (res.ok ? res.json() : null))
      .then((card: { posterPath?: string | null; originalLanguage?: string } | null) => {
        if (!active || !card) return;
        rememberWatchTitleMeta(detail.type, detail.id, {
          title: detail.title,
          posterPath: card.posterPath ?? null,
        });
        if (!getSavedAudioLanguage() && card.originalLanguage && !lastPlaybackRef.current) {
          const resolved = resolveDefaultAudioLanguage(card.originalLanguage);
          setAudioLanguage((prev) => (prev === resolved ? prev : resolved));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [detail.id, detail.type, detail.title, detail.posterPath, detail.originalLanguage]);

  const savedProgress = profileReady
    ? getProgressForTitle(
        detail.type,
        detail.id,
        detail.type === 'tv' ? season : undefined,
        detail.type === 'tv' ? episode : undefined
      )
    : null;
  const matchingSavedProgress =
    savedProgress &&
    (detail.type === 'movie' || (savedProgress.season === season && savedProgress.episode === episode))
      ? savedProgress
      : null;
  const resumeSeekSeconds =
    matchingSavedProgress &&
    matchingSavedProgress.positionSeconds > MIN_AUTO_RECORD_SECONDS &&
    matchingSavedProgress.progressRatio < 0.98
      ? matchingSavedProgress.positionSeconds
      : 0;

  useEffect(() => {
    if (!profileReady || seededProgressRef.current) return;
    seededProgressRef.current = true;
    if (resumeSeekSeconds > 0) {
      elapsedFallbackSecondsRef.current = resumeSeekSeconds;
      lastSavedPositionRef.current = resumeSeekSeconds;
    }
  }, [profileReady, resumeSeekSeconds]);

  useEffect(() => {
    if (!profileReady || isUpcoming || !available || isGuestAccount) return;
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
    manualProviderId ?? allowedProviders.find((provider) => provider.id === initialProvider)?.id,
    streamTarget,
    blockedRules
  );

  const saveProgressSnapshot = useCallback(
    (positionSeconds: number, durationSeconds: number, force = false) => {
      if (!profileReady || isUpcoming || !available || authState === 'signed-out') return;
      // Position reported while a language switch is still starting up describes
      // the stalled old source, not real viewing. Writing it would destroy the
      // saved resume point (the 5:14 -> 0:55 regression).
      if (audioSwitchRef.current) return;
      if (!Number.isFinite(positionSeconds) || positionSeconds < MIN_AUTO_RECORD_SECONDS) return;
      const safeDuration = Math.max(1, durationSeconds);
      if (!force && Math.abs(positionSeconds - lastSavedPositionRef.current) < 1) return;
      recordProgress({
        id: detail.id,
        type: detail.type,
        season: detail.type === 'tv' ? season : undefined,
        episode: detail.type === 'tv' ? episode : undefined,
        positionSeconds,
        durationSeconds: safeDuration,
      });
      lastSavedAtRef.current = Date.now();
      lastSavedPositionRef.current = positionSeconds;
    },
    [profileReady, isUpcoming, available, authState, recordProgress, detail.id, detail.type, season, episode]
  );

  /**
   * One rollback path for a language switch that never produced audio: mark the
   * language unavailable for this title, go back to the working source at the
   * same timestamp, and restore the progress snapshot the switch inherited.
   */
  const revertAudioSwitch = useCallback((reason: 'timeout' | 'failed', canAutoResume = true) => {
    const pending = audioSwitchRef.current;
    if (!pending) return;
    const { from, to, at } = pending;
    const failedLabel = audioOptionLabel(to);
    const restoredLabel = audioOptionLabel(from);
    audioSwitchRef.current = null;
    if (to !== 'auto') {
      setUnavailableAudio((prev) => (prev.includes(to) ? prev : [...prev, to]));
      writeUnavailableAudio(detail.type, detail.id, to, true);
    }
    setAudioSwitch(null);
    setAudioLanguage(from);
    if (getSavedAudioLanguage() === to) saveAudioLanguage(from);

    const restore = preSwitchProgressRef.current;
    preSwitchProgressRef.current = null;
    if (restore && restore.positionSeconds >= MIN_AUTO_RECORD_SECONDS && profileReady && !isUpcoming && available) {
      // Put the pre-switch resume point back even if a stale frame slipped a
      // write through, so a failed switch can never shorten saved progress.
      recordProgress({
        id: detail.id,
        type: detail.type,
        season: detail.type === 'tv' ? season : undefined,
        episode: detail.type === 'tv' ? episode : undefined,
        positionSeconds: restore.positionSeconds,
        durationSeconds: restore.durationSeconds,
      });
      lastSavedPositionRef.current = restore.positionSeconds;
      lastSavedAtRef.current = Date.now();
    }

    const resumeAt = Math.max(at, restore?.positionSeconds ?? 0, lastPlaybackRef.current?.currentTime ?? 0);
    const resumePlaying = at > 0.5 || canAutoResume;
    setStageAutoplay(resumePlaying);
    setStageSeek(resumeAt > 0.5 ? resumeAt : null);
    setContextHint(
      resumePlaying && resumeAt > 0.5
        ? `Restoring ${restoredLabel} audio at ${formatPlayerTime(resumeAt)}…`
        : `Restoring ${restoredLabel} audio…`
    );
    setNotice({
      tone: 'warning',
      text:
        to !== 'auto'
          ? `${failedLabel} audio is not available for this title${reason === 'timeout' ? ' (it did not start)' : ''}. Back on ${restoredLabel} at ${formatPlayerTime(resumeAt)} — your saved position is unchanged.`
          : `The audio switch did not start, so playback was restored on ${restoredLabel}.`,
    });
    setReloadNonce((prev) => prev + 1);
  }, [available, detail.id, detail.type, episode, isUpcoming, profileReady, recordProgress, season]);


  useEffect(() => {
    if (!profileReady || isUpcoming || !available || authState === 'signed-out') return;
    const providerId = selectedProvider?.id;
    const isNexusActive = providerId === 'nexus' && (stageAutoplay || nexusEngaged);
    const isFilixActive = providerId === 'filix' && filixOpened;
    if (!isNexusActive && !isFilixActive) return;

    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const recentNexusReport = Date.now() - lastNexusReportAtRef.current <= 15_000;
      const playback = lastPlaybackRef.current;
      if (recentNexusReport && playback) {
        if (!playback.paused && !playback.ended && Date.now() - lastSavedAtRef.current >= AUTO_RECORD_INTERVAL_MS) {
          saveProgressSnapshot(playback.currentTime, playback.duration, false);
        }
        return;
      }
      if (playback?.paused || playback?.ended) return;
      elapsedFallbackSecondsRef.current = Math.min(
        effectiveDurationSeconds,
        elapsedFallbackSecondsRef.current + 1
      );
      if (Date.now() - lastSavedAtRef.current >= AUTO_RECORD_INTERVAL_MS) {
        saveProgressSnapshot(elapsedFallbackSecondsRef.current, effectiveDurationSeconds, false);
      }
    }, 1000);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [
    profileReady,
    isUpcoming,
    available,
    authState,
    selectedProvider?.id,
    stageAutoplay,
    nexusEngaged,
    filixOpened,
    effectiveDurationSeconds,
    saveProgressSnapshot,
  ]);

  useEffect(() => {
    if (!profileReady || isUpcoming || !available || authState === 'signed-out') return;
    function flushProgress() {
      const playback = lastPlaybackRef.current;
      const position = playback ? playback.currentTime : elapsedFallbackSecondsRef.current;
      const duration = playback ? playback.duration : effectiveDurationSeconds;
      if (position >= MIN_AUTO_RECORD_SECONDS) {
        saveProgressSnapshot(position, duration, true);
      }
    }
    function handleVisibilityChange() {
      if (document.visibilityState === 'hidden') {
        flushProgress();
      }
    }
    window.addEventListener('pagehide', flushProgress);
    window.addEventListener('beforeunload', flushProgress);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushProgress);
      window.removeEventListener('beforeunload', flushProgress);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      flushProgress();
    };
  }, [profileReady, isUpcoming, available, authState, effectiveDurationSeconds, saveProgressSnapshot]);

  /**
   * A switch that produces no playable audio is rolled back after
   * AUDIO_SWITCH_TIMEOUT_MS even when the embed never reports a failure, so a
   * viewer can never be left on an endless spinner.
   */
  useEffect(() => {
    // Nothing can "fail to start" until playback is actually being attempted;
    // a language picked while paused must not be marked unavailable by a timer.
    if (!audioSwitch || !(audioSwitch.playing || stageAutoplay)) return;
    const startedAt = Date.now();
    let timer = 0;
    const check = () => {
      const pending = audioSwitchRef.current;
      if (!pending) return;
      const reportedSinceSwitch = lastNexusReportAtRef.current >= startedAt;
      const elapsed = Date.now() - startedAt;
      if (reportedSinceSwitch || elapsed >= AUDIO_SWITCH_EXTENDED_TIMEOUT_MS) {
        revertAudioSwitch('timeout');
        return;
      }
      setContextHint(`Starting ${audioOptionLabel(pending.to)} audio — the player is still picking a source…`);
      timer = window.setTimeout(check, AUDIO_SWITCH_EXTENDED_TIMEOUT_MS - elapsed);
    };
    timer = window.setTimeout(check, AUDIO_SWITCH_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [audioSwitch, stageAutoplay, revertAudioSwitch]);

  function resetPlaybackHints() {
    audioSwitchRef.current = null;
    preSwitchProgressRef.current = null;
    setAudioSwitch(null);
    setContextHint(null);
    setStageAutoplay(false);
    // null, not 0: the stage must fall back to the saved resume point instead
    // of silently starting every reload at the beginning.
    setStageSeek(null);
    setNexusEngaged(false);
    setFilixOpened(false);
    lastPlaybackRef.current = null;
  }

  // Provider selection applies to this watch session only so Nexus remains the global default.
  function chooseProvider(providerId: StreamProviderId) {
    setManualProviderId(providerId);
    if (providerId === 'nexus') clearSavedProviderPreference();
    setFailure(null);
    setAutoFallback(null);
    setNotice(null);
    resetPlaybackHints();
    setReloadNonce((prev) => prev + 1);
  }

  function tryAnotherProvider() {
    if (!selectedProvider) return;
    const next = getNextAllowedProvider(selectedProvider.id, streamTarget, blockedRules);
    if (next) chooseProvider(next.id);
  }

  function retryPlayback() {
    const retryProviderId = failure?.failedProviderId ?? selectedProvider?.id ?? 'nexus';
    setFailure(null);
    setAutoFallback(null);
    setNotice(null);
    resetPlaybackHints();
    setManualProviderId(retryProviderId);
    setReloadNonce((prev) => prev + 1);
  }

  function handleReload() {
    setFailure(null);
    setAudioSwitch(null);
    setNotice(null);
    setContextHint(null);
    const playback = selectedProvider?.id === 'nexus' ? lastPlaybackRef.current : null;
    if (playback && playback.currentTime > 1) {
      setStageAutoplay(!playback.paused && !playback.ended);
      setStageSeek(playback.currentTime);
      setContextHint(`Reloading Nexus at ${formatPlayerTime(playback.currentTime)}…`);
    } else {
      setStageAutoplay(false);
      setStageSeek(0);
    }
    setReloadNonce((prev) => prev + 1);
  }

  function handleAudioSelect(optionId: AudioLanguageOptionId) {
    // While a playing video is being reloaded at its timestamp, wait for that switch to settle first.
    if (audioSwitchRef.current?.playing) return;
    if (optionId === audioLanguage) return;
    const previous = audioLanguage;
    const playback = lastPlaybackRef.current;
    const at = playback ? Math.max(0, Math.round(playback.currentTime)) : 0;
    const resumePlaying = Boolean(playback && !playback.paused && !playback.ended);
    const label = audioOptionLabel(optionId);
    preSwitchProgressRef.current = {
      positionSeconds: matchingSavedProgress?.positionSeconds ?? Math.max(0, at),
      durationSeconds:
        matchingSavedProgress?.durationSeconds ?? playback?.duration ?? effectiveDurationSeconds,
    };
    const next: AudioSwitchState = { from: previous, to: optionId, at, playing: resumePlaying, firstFrame: null };
    audioSwitchRef.current = next;
    setAudioSwitch(next);
    setAudioLanguage(optionId);
    saveAudioLanguage(optionId);
    // Choosing a language again is also the retry path: clear the old verdict.
    if (optionId !== 'auto' && unavailableAudio.includes(optionId)) {
      setUnavailableAudio((prev) => prev.filter((code) => code !== optionId));
      writeUnavailableAudio(detail.type, detail.id, optionId, false);
    }
    setStageAutoplay(resumePlaying);
    setStageSeek(at > 0 ? at : null);
    setFailure(null);
    setAutoFallback(null);
    setNotice(null);
    setContextHint(
      resumePlaying
        ? `Switching audio to ${label} and keeping your place at ${formatPlayerTime(at)}…`
        : `Selected ${label} audio${at > 1 ? ` at ${formatPlayerTime(at)}` : ''} — press Play to start.`
    );
    setReloadNonce((prev) => prev + 1);
  }

  function handleStartOver() {
    // Explicit choice beats the saved resume point for this mount only; the
    // saved entry is replaced once real playback passes the save threshold.
    setFailure(null);
    setAutoFallback(null);
    setNotice({ tone: 'warning', text: 'Starting from the beginning.' });
    setContextHint(null);
    setStageSeek(0);
    setStageAutoplay(true);
    setReloadNonce((prev) => prev + 1);
  }

  function handleStartPlayback() {
    // The viewer pressed MovieDekho's Play control: remount Nexus with autoplay and the pending seek.
    if (!selectedProvider || selectedProvider.id !== 'nexus' || stageAutoplay) return;
    setFailure(null);
    setAutoFallback(null);
    setNotice(null);
    setContextHint(null);
    setStageAutoplay(true);
    setReloadNonce((prev) => prev + 1);
  }

  function handlePlayback(playback: PlaybackSnapshot) {
    lastPlaybackRef.current = playback;
    lastNexusReportAtRef.current = Date.now();
    elapsedFallbackSecondsRef.current = playback.currentTime;

    const pendingSwitch = audioSwitchRef.current;
    if (pendingSwitch) {
      /**
       * A switch is only successful once the new language's timeline advances.
       * Nexus reports a frozen timestamp while it cannot find the requested
       * track, and the previous code accepted the first frame as success —
       * which is how a stuck 0:54 replaced a real 5:14 resume point.
       */
      if (pendingSwitch.firstFrame === null) {
        pendingSwitch.firstFrame = playback.currentTime;
      }
      const advanced = playback.currentTime - pendingSwitch.firstFrame >= 1.2;
      // A viewer who paused mid-switch is settled at the position, not stuck.
      const pausedInPlace =
        playback.paused && Math.abs(playback.currentTime - pendingSwitch.at) <= 5;
      if (!advanced && !pausedInPlace) return;
      const label = audioOptionLabel(pendingSwitch.to);
      audioSwitchRef.current = null;
      preSwitchProgressRef.current = null;
      setAudioSwitch(null);
      setContextHint(null);
      setNotice({
        tone: 'success',
        text: `Audio switched to ${label} · playback at ${formatPlayerTime(playback.currentTime)}.`,
      });
    } else if (contextHint) {
      setContextHint(null);
    }

    if (playback.paused || playback.ended) {
      saveProgressSnapshot(playback.currentTime, playback.duration, true);
    } else if (Date.now() - lastSavedAtRef.current >= AUTO_RECORD_INTERVAL_MS) {
      saveProgressSnapshot(playback.currentTime, playback.duration, false);
    }
  }

  function handlePlayerFailed(reason: PlayerFailureReason, canAutoResume: boolean) {
    if (!selectedProvider) return;

    // A language switch that fails rolls back to the previous language at the same timestamp.
    if (selectedProvider.id === 'nexus' && audioSwitchRef.current) {
      revertAudioSwitch(reason === 'timeout' ? 'timeout' : 'failed', canAutoResume);
      return;
    }

    const resume = lastPlaybackRef.current;
    const hadPlayback = Boolean(resume && resume.currentTime > 0.5);
    const canFallBackToFilix =
      selectedProvider.id === 'nexus' && !autoFallback && allowedProviders.some((p) => p.id === 'filix');
    if (canFallBackToFilix) {
      setAutoFallback({ from: 'nexus', to: 'filix' });
      setManualProviderId('filix');
      setAudioSwitch(null);
      setStageAutoplay(canAutoResume);
      // Filix has no seek bridge, so it starts from its own beginning; tell the viewer where they were.
      setStageSeek(0);
      setContextHint('Opening Filix (backup)…');
      setNotice({
        tone: 'warning',
        text:
          reason === 'unsupported'
            ? 'Nexus handed this title to an external player it cannot control, so MovieDekho switched to Filix (backup).'
            : reason === 'timeout'
              ? hadPlayback && resume
                ? `Nexus stopped playing, so MovieDekho switched to Filix (backup). Your last position was ${formatPlayerTime(resume.currentTime)}.`
                : 'Nexus did not start playback, so MovieDekho switched to Filix (backup).'
              : 'Nexus did not load, so MovieDekho switched to Filix (backup).',
      });
      setReloadNonce((prev) => prev + 1);
      return;
    }

    setFailure({
      failedProviderId: autoFallback ? autoFallback.from : selectedProvider.id,
      reason,
      afterFallback: Boolean(autoFallback && autoFallback.to === selectedProvider.id),
    });
    setContextHint(null);
    setAudioSwitch(null);
    setNotice(null);
  }

  function resolveFailureText(): string {
    if (!failure) return '';
    if (failure.afterFallback) {
      return 'Playback did not start on Nexus or Filix (backup). Check your connection, then try again.';
    }
    if (failure.failedProviderId === 'nexus') {
      return 'Nexus could not start this title. Try again, or choose another player above.';
    }
    const label = STREAM_PROVIDERS.find((provider) => provider.id === failure.failedProviderId)?.label ?? 'This player';
    return `${label} did not load. Try again, or choose another player above.`;
  }

  const externalEmbedUrl = selectedProvider
    ? buildAllowedProviderEmbedUrl(selectedProvider, streamTarget, blockedRules)
    : null;
  const hasUsableSource = available && Boolean(selectedProvider && externalEmbedUrl);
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

              {profileReady && selectedProvider.id === 'nexus' && (
                <div className="audio-controls">
                  <span className="audio-controls-label">Audio</span>
                  <div className="audio-options" role="group" aria-label="Audio language">
                    {AUDIO_LANGUAGE_OPTIONS.map((option) => {
                      const unavailable = option.code !== null && unavailableAudio.includes(option.code);
                      // Only a switch in flight blocks input. A language known to
                      // fail stays marked but is still selectable, so "unavailable"
                      // can never become a dead end the viewer cannot retry.
                      const disabled = audioSwitch?.playing === true;
                      return (
                        <button
                          key={option.id}
                          type="button"
                          className="provider-option audio-option"
                          aria-pressed={audioLanguage === option.id}
                          disabled={disabled}
                          data-unavailable={unavailable ? 'true' : undefined}
                          title={unavailable ? `${option.label} audio is not available for this title — select it to try again.` : undefined}
                          onClick={() => handleAudioSelect(option.id)}
                        >
                          {unavailable ? `${option.label} (unavailable)` : option.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {profileReady &&
                selectedProvider.id === 'nexus' &&
                resumeSeekSeconds > 0 &&
                !stageAutoplay &&
                !nexusEngaged && (
                  <p className="player-resume" role="status">
                    <span>Resuming from {formatPlayerTime(resumeSeekSeconds)}.</span>
                    <button type="button" className="btn btn-ghost" onClick={handleStartOver}>
                      Start over
                    </button>
                  </p>
                )}

              {profileReady && notice && (
                <p className="player-notice" data-tone={notice.tone} role="status">
                  {notice.text}
                </p>
              )}

              {profileReady && selectedProvider.id === 'vidsrc' ? (
                <div className="player-controls">
                  <a href={externalEmbedUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost">
                    Open VidSrc in a new tab
                  </a>
                  {allowedProviders.some((p) => p.id === 'nexus') && (
                    <button type="button" className="btn btn-ghost" onClick={() => chooseProvider('nexus')}>
                      Switch back to Nexus
                    </button>
                  )}
                </div>
              ) : !profileReady ? (
                <div className="player-frame player-placeholder" aria-label="Loading profile" aria-busy="true" />
              ) : failure ? (
                <div className="watch-unavailable player-failure" role="alert">
                  <p>{resolveFailureText()}</p>
                  <div className="player-controls">
                    <button type="button" className="btn btn-ghost" onClick={retryPlayback}>
                      Try again
                    </button>
                  </div>
                </div>
              ) : (
                <PlaybackStage
                  key={`${selectedProvider.id}:${detail.type}:${detail.id}:${season}:${episode}:${reloadNonce}:${audioLanguage}`}
                  provider={selectedProvider}
                  target={streamTarget}
                  rules={blockedRules}
                  audioLanguage={audioLanguage}
                  autoPlay={stageAutoplay}
                  initialSeekSeconds={stageSeek ?? resumeSeekSeconds}
                  explicitSeekZero={stageSeek === 0}
                  contextHint={contextHint}
                  title={`${detail.title} · ${selectedProvider.label}`}
                  onPlayback={handlePlayback}
                  onFailed={handlePlayerFailed}
                  onStartPlayback={handleStartPlayback}
                  onTryAnother={tryAnotherProvider}
                  onReload={handleReload}
                  onEngaged={() => setNexusEngaged(true)}
                  onOpened={() => setFilixOpened(true)}
                />
              )}
              {selectedProvider.id === 'vidsrc' && detail.streamQuality ? (
                <p className="watch-disclosure quality-note">
                  Provider reports this title in up to {detail.streamQuality}.
                </p>
              ) : null}
              <p className="watch-disclosure">
                {selectedProvider.id === 'vidsrc'
                  ? 'VidSrc opens in its own tab for this watch session. Nexus remains your default player on other titles.'
                  : selectedProvider.id === 'nexus'
                    ? 'Play starts Nexus on its default source. Your audio choice is remembered across titles and reloads Nexus at your timestamp. Progress is saved automatically while watching. If Nexus cannot start or its selected source stops playing, MovieDekho switches to Filix (backup).'
                    : 'Use the player’s controls for playback and audio. Elapsed watch time is saved automatically while this tab is open.'}
              </p>
              {selectedProvider.id === 'filix' && (
                <p className="watch-disclosure">Filix is a backup player. If it stays on “Connecting” or “Buffering”, use Try another player.</p>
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
