/**
 * Helpers for the optional parent bridge that the Nexus embed exposes when its
 * iframe URL carries `history=1&parent_origin=<origin>&history_id=<id>`.
 *
 * Nexus posts `nxsha:history` messages to the parent with real playback state
 * (ready / play / pause / progress / seeked / ended / unsupported) and accepts
 * `nxsha:subscribe` and `nxsha:seek` commands. MovieDekho uses that to detect
 * whether an embedded Nexus player actually started, to keep the viewer's
 * timestamp across an audio-language switch, and to resume backups/reloads.
 */

export const NEXUS_EMBED_ORIGIN = 'https://nxsha.space';
export const NEXUS_MESSAGE_VERSION = 1;
export const NEXUS_HISTORY_ID_PATTERN = /^[\w:.-]{1,128}$/;

export type AudioLanguageCode = 'en' | 'hi';
export type AudioLanguageOptionId = 'auto' | AudioLanguageCode;

export interface AudioLanguageOption {
  id: AudioLanguageOptionId;
  label: string;
  code: AudioLanguageCode | null;
}

export const AUDIO_LANGUAGE_OPTIONS: readonly AudioLanguageOption[] = [
  { id: 'auto', label: 'Auto', code: null },
  { id: 'en', label: 'English', code: 'en' },
  { id: 'hi', label: 'Hindi', code: 'hi' },
];

export function audioOptionLabel(id: AudioLanguageOptionId): string {
  return AUDIO_LANGUAGE_OPTIONS.find((option) => option.id === id)?.label ?? 'Auto';
}

export function isAudioLanguageOptionId(value: unknown): value is AudioLanguageOptionId {
  return value === 'auto' || value === 'en' || value === 'hi';
}

/** Maps a title's original language code to the matching Nexus audio option, or 'auto'. */
export function resolveDefaultAudioLanguage(originalLanguage?: string | null): AudioLanguageOptionId {
  const normalized = typeof originalLanguage === 'string' ? originalLanguage.trim().toLowerCase() : '';
  if (normalized === 'en' || normalized.startsWith('en-')) return 'en';
  if (normalized === 'hi' || normalized.startsWith('hi-')) return 'hi';
  return 'auto';
}

/**
 * Audio option a watch session starts with. A Hindi original always opens on
 * its Hindi track, even when the viewer once saved a preference for English:
 * a global preference must not replace the original language of Hindi films
 * and shows. Other titles honour the saved preference, and English originals
 * default to English.
 */
export function resolveInitialAudioPreference(
  originalLanguage: string | null | undefined,
  savedPreference: AudioLanguageOptionId | null | undefined
): AudioLanguageOptionId {
  const original = resolveDefaultAudioLanguage(originalLanguage);
  if (original === 'hi') return 'hi';
  if (savedPreference === 'en' || savedPreference === 'hi') return savedPreference;
  if (original === 'en') return 'en';
  return 'auto';
}

export function createNexusHistoryId(): string {
  const cryptoApi = globalThis.crypto;
  if (cryptoApi && typeof cryptoApi.randomUUID === 'function') return cryptoApi.randomUUID();
  return `h-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export type NexusHistoryEvent =
  | 'ready'
  | 'unsupported'
  | 'play'
  | 'pause'
  | 'seeked'
  | 'ended'
  | 'progress'
  | 'loadedmetadata'
  | 'loadeddata'
  | 'canplay';

const HISTORY_EVENTS: ReadonlySet<string> = new Set<NexusHistoryEvent>([
  'ready',
  'unsupported',
  'play',
  'pause',
  'seeked',
  'ended',
  'progress',
  'loadedmetadata',
  'loadeddata',
  'canplay',
]);

export interface NexusPlayback {
  currentTime: number;
  duration: number;
  percent: number;
  paused: boolean;
  ended: boolean;
}

export interface NexusHistoryMessage {
  event: NexusHistoryEvent;
  sessionId: string;
  sequence: number;
  historyId: string;
  playback: NexusPlayback | null;
  capabilities: { progress: boolean; seek: boolean };
  reason: string | null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Validates a message event's data before the player trusts it. The caller
 * must separately check `event.origin` (passed here), that `event.source` is
 * the embedded iframe's contentWindow, and that `historyId` belongs to the
 * iframe that is currently mounted.
 */
export function parseNexusHistoryMessage(
  data: unknown,
  origin: string,
  expectedHistoryId: string
): NexusHistoryMessage | null {
  if (origin !== NEXUS_EMBED_ORIGIN) return null;
  if (!NEXUS_HISTORY_ID_PATTERN.test(expectedHistoryId)) return null;
  if (typeof data !== 'object' || data === null) return null;

  const record = data as Record<string, unknown>;
  if (record.type !== 'nxsha:history' || record.version !== NEXUS_MESSAGE_VERSION) return null;
  if (record.historyId !== expectedHistoryId) return null;
  if (typeof record.event !== 'string' || !HISTORY_EVENTS.has(record.event)) return null;
  if (typeof record.sessionId !== 'string' || record.sessionId.length === 0 || record.sessionId.length > 128) {
    return null;
  }

  let playback: NexusPlayback | null = null;
  if (record.playback !== null && record.playback !== undefined) {
    if (typeof record.playback !== 'object') return null;
    const candidate = record.playback as Record<string, unknown>;
    if (!isFiniteNumber(candidate.currentTime) || candidate.currentTime < 0) return null;
    if (!isFiniteNumber(candidate.duration) || candidate.duration <= 0) return null;
    if (!isFiniteNumber(candidate.percent)) return null;
    if (typeof candidate.paused !== 'boolean' || typeof candidate.ended !== 'boolean') return null;
    playback = {
      currentTime: candidate.currentTime,
      duration: candidate.duration,
      percent: candidate.percent,
      paused: candidate.paused,
      ended: candidate.ended,
    };
  }

  const rawCapabilities =
    typeof record.capabilities === 'object' && record.capabilities !== null
      ? (record.capabilities as Record<string, unknown>)
      : {};

  return {
    event: record.event as NexusHistoryEvent,
    sessionId: record.sessionId,
    sequence: isFiniteNumber(record.sequence) ? record.sequence : 0,
    historyId: expectedHistoryId,
    playback,
    capabilities: {
      progress: rawCapabilities.progress !== false,
      seek: rawCapabilities.seek !== false,
    },
    reason: typeof record.reason === 'string' ? record.reason : null,
  };
}

export function formatPlayerTime(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds < 0) return '0:00';
  const whole = Math.floor(totalSeconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const seconds = whole % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function isNexusRuntimeMismatch(durationSeconds: number, runtimeMinutes?: number | null): boolean {
  if (!runtimeMinutes || !Number.isFinite(runtimeMinutes) || runtimeMinutes <= 0) return false;
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) return false;

  const expectedSeconds = runtimeMinutes * 60;
  // Allow ordinary differences in cuts, credits, and rounded catalogue runtimes.
  return Math.abs(durationSeconds - expectedSeconds) > Math.max(5 * 60, expectedSeconds * 0.2);
}
