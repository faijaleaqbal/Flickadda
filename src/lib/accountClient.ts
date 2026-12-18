import type { UserProfile, WatchProgress, Watchlist } from '@/types/nextmax';

let account = '';
let guest = false;
const listeners = new Set<() => void>();
export function subscribeAccount(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
export function currentAccount() { return account; }
export function isGuestAccount() { return guest; }
let values: Record<string, string> = {};
let serverValues: Record<string, string> = {};
let generation = 0;
let writes = Promise.resolve();
let failed = false;

const PROFILES_KEY = 'moviedekho:profiles:v1';
const WATCHLISTS_PREFIX = 'moviedekho:watchlists:v1:';
const PROGRESS_PREFIX = 'moviedekho:progress:v1:';
const LIKES_PREFIX = 'moviedekho:likes:v1:';
const GUEST_WATCHLISTS_KEY = 'moviedekho:guest:watchlists:v1';
const GUEST_PROGRESS_KEY = 'moviedekho:guest:progress:v1';
const GUEST_LIKES_KEY = 'moviedekho:guest:likes:v1';

const FALLBACK_DEFAULT_PROFILE: UserProfile = {
  id: 'default',
  name: 'You',
  avatarSeed: 'moviedekho-default',
  avatarStyle: 'lorelei',
  preferences: { locale: 'en-US' },
};

export function initializeAccount(id: string, initial: Record<string, string>, isGuest = false) {
  generation += 1;
  account = id;
  guest = isGuest;
  values = isGuest ? {} : { ...initial };
  serverValues = { ...values };
  failed = false;
  for (const listener of listeners) listener();
}
export function accountRead(key: string) {
  if (!account || guest) return null;
  return values[key] ?? null;
}
export function selectionKey() { return 'moviedekho:selection:' + account; }
function enqueue(body: { key: string; value?: string; profile?: string; item?: string; title?: string }) {
  if (guest) return;
  const owner = account;
  const version = generation;
  writes = writes.then(async () => {
    if (failed || !owner || account !== owner || guest || version !== generation) return;
    const payload = JSON.stringify(body.value === undefined ? body : { ...body, previous: serverValues[body.key] ?? null });
    const result = await fetch('/api/account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Account': owner },
      body: payload,
      keepalive: payload.length < 32000,
    });
    if (!result.ok) throw Error();
    if (version !== generation || body.value === undefined) return;
    const canonical = result.status === 200 ? (await result.json()).value : body.value;
    if (version !== generation || typeof canonical !== 'string') return;
    serverValues[body.key] = canonical;
    if (values[body.key] === body.value) values[body.key] = canonical;
  }).catch(() => {
    if (version !== generation) return;
    failed = true;
    window.dispatchEvent(new Event('account-save-failed'));
  });
}
export function accountWrite(key: string, value: string) {
  if (!account || guest) return;
  const previous = values[key] ?? null;
  if (previous === value) return;
  values[key] = value;
  enqueue({ key, value });
}
export function recordOpening(profile: string, item: string, title: string) {
  if (!account || guest) return;
  enqueue({ key: 'history', profile, item, title });
}
export function pendingWrites() { return writes; }


export async function accountWritesSucceeded(owner: string) {
  await pendingWrites();
  return account === owner && !guest && !failed;
}

// ============================================================================
// MOCK CONTRACT: Profile deletion, Account deletion, and Data Export contracts
// ============================================================================
// Currently only GET /api/account?profile=<id> and POST /api/account exist,
// and POST /api/account explicitly forbids removing profiles.
// These typed client adapters attempt the expected backend contract endpoints
// by default (mode: 'live') and support configurable mock modes for testing
// until the lead agent implements the server routes.

export const ACCOUNT_DELETE_CONFIRMATION_PHRASE = 'DELETE';

// MOCK CONTRACT: DELETE /api/account/profiles/:profileId
// Headers: { 'X-Account': account, Accept: 'application/json' }
// 200 JSON: { ok: true, deletedProfileId: string, profiles: UserProfile[] }
export function profileDeleteEndpoint(profileId: string): string {
  return `/api/account/profiles/${encodeURIComponent(profileId)}`;
}

// MOCK CONTRACT: DELETE /api/account
// Headers: { 'Content-Type': 'application/json', 'X-Account': account, Accept: 'application/json' }
// Body: { confirmation: 'DELETE' }
// 200/204 JSON: { ok: true, deleted: true }
export const ACCOUNT_DELETE_ENDPOINT = '/api/account';

// MOCK CONTRACT: GET /api/account/export
// Headers: { Accept: 'application/json' }
// 200 JSON: AccountExportBundle
export const ACCOUNT_EXPORT_ENDPOINT = '/api/account/export';

export type AccountContractMode = 'live' | 'mock-success' | 'mock-error';

export interface AccountContractConfig {
  mode: AccountContractMode;
  fetcher?: typeof fetch;
  mockDelayMs?: number;
  mockErrorMessage?: string;
}

export type AccountMutationErrorCode =
  | 'NOT_IMPLEMENTED'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'INVALID_INPUT'
  | 'CONFLICT'
  | 'NETWORK_ERROR'
  | 'SERVER_ERROR';

export interface AccountMutationError {
  ok: false;
  status: number;
  code: AccountMutationErrorCode;
  error: string;
  missingEndpoint?: string;
}

export type AccountMutationResult<T> =
  | { ok: true; data: T }
  | AccountMutationError;

export interface DeleteProfileResponse {
  ok: true;
  deletedProfileId: string;
  profiles: UserProfile[];
  mock?: boolean;
}

export interface DeleteAccountResponse {
  ok: true;
  deleted: true;
  mock?: boolean;
}

export interface AccountExportProfileData {
  profile: UserProfile;
  watchlists: Watchlist[];
  likes: string[];
  watchProgress: Record<string, WatchProgress>;
  watchHistory: Array<{ item: string; title: string; opened: number }>;
}

export interface AccountExportBundle {
  schemaVersion: 1;
  exportedAt: string;
  accountType: 'signed-in' | 'guest';
  source: 'server' | 'mock-contract' | 'browser-guest-storage';
  locale: string;
  notice?: string;
  profiles: AccountExportProfileData[];
}

const DEFAULT_CONTRACT_CONFIG: AccountContractConfig = {
  mode: 'live',
};

let contractConfig: AccountContractConfig = { ...DEFAULT_CONTRACT_CONFIG };

export function configureAccountContract(next: Partial<AccountContractConfig>): void {
  contractConfig = { ...contractConfig, ...next };
}

export function resetAccountContractConfig(): void {
  contractConfig = { ...DEFAULT_CONTRACT_CONFIG };
}

export function getAccountContractConfig(): AccountContractConfig {
  const globalOverride = (
    globalThis as { __MOVIEDEKHO_ACCOUNT_MOCK__?: Partial<AccountContractConfig> }
  ).__MOVIEDEKHO_ACCOUNT_MOCK__;
  if (globalOverride && typeof globalOverride === 'object') {
    return { ...contractConfig, ...globalOverride };
  }
  return { ...contractConfig };
}

async function waitMockDelay(ms?: number): Promise<void> {
  if (ms && ms > 0) {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }
}

function readStoredProfilesSnapshot(): UserProfile[] {
  const raw = values[PROFILES_KEY];
  if (!raw) return [FALLBACK_DEFAULT_PROFILE];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [FALLBACK_DEFAULT_PROFILE];
    return parsed as UserProfile[];
  } catch {
    return [FALLBACK_DEFAULT_PROFILE];
  }
}

function applyLocalProfileDeletion(profileId: string, serverProfiles?: UserProfile[]): UserProfile[] {
  const current = readStoredProfilesSnapshot();
  const nextProfiles =
    serverProfiles && serverProfiles.length > 0
      ? serverProfiles
      : current.filter((profile) => profile.id !== profileId);
  const normalized = nextProfiles.length > 0 ? nextProfiles : [FALLBACK_DEFAULT_PROFILE];
  // Mutate local cache directly without calling accountWrite/enqueue because
  // POST /api/account currently forbids profile deletion and would trigger account-save-failed.
  values[PROFILES_KEY] = JSON.stringify(normalized);
  delete values[`${WATCHLISTS_PREFIX}${profileId}`];
  delete values[`${PROGRESS_PREFIX}${profileId}`];
  delete values[`${LIKES_PREFIX}${profileId}`];
  for (const listener of listeners) listener();
  return normalized;
}

function clearLocalAccountSession(): void {
  const prevSelectionKey = selectionKey();
  account = '';
  guest = false;
  values = {};
  failed = false;
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage.removeItem(prevSelectionKey);
    } catch {
      // Ignore storage failures
    }
  }
  for (const listener of listeners) listener();
}

async function parseJsonSafe(response: Response): Promise<unknown> {
  try {
    const text = await response.text();
    if (!text) return null;
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function extractServerErrorMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const candidate = (payload as Record<string, unknown>).error;
  return typeof candidate === 'string' && candidate.trim() ? candidate.trim() : null;
}

function mapHttpMutationError(
  status: number,
  serverMessage: string | null,
  endpointContract: string,
  actionLabel: string
): AccountMutationError {
  if (status === 404 || status === 405 || status === 501) {
    return {
      ok: false,
      status,
      code: 'NOT_IMPLEMENTED',
      missingEndpoint: endpointContract,
      error:
        serverMessage ??
        `${actionLabel} is unavailable because the backend endpoint (${endpointContract}) is not implemented yet (HTTP ${status}).`,
    };
  }
  if (status === 401) {
    return {
      ok: false,
      status,
      code: 'UNAUTHORIZED',
      error: serverMessage ?? 'Your session has expired. Sign in again and retry.',
    };
  }
  if (status === 403) {
    return {
      ok: false,
      status,
      code: 'FORBIDDEN',
      error: serverMessage ?? 'You do not have permission to perform this action.',
    };
  }
  if (status === 400 || status === 422) {
    return {
      ok: false,
      status,
      code: 'INVALID_INPUT',
      error: serverMessage ?? 'Invalid request. Check your input and try again.',
    };
  }
  if (status === 409) {
    return {
      ok: false,
      status,
      code: 'CONFLICT',
      error: serverMessage ?? 'Your account changed in another tab. Reload and try again.',
    };
  }
  return {
    ok: false,
    status,
    code: 'SERVER_ERROR',
    error: serverMessage ?? `Could not complete ${actionLabel.toLowerCase()} (HTTP ${status}). Please try again.`,
  };
}

function parseJsonOrFallback<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readGuestEnvelope<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as { expiresAt?: unknown; data?: T };
    if (typeof parsed?.expiresAt !== 'number' || Date.now() > parsed.expiresAt) {
      return fallback;
    }
    return parsed.data ?? fallback;
  } catch {
    return fallback;
  }
}

function readCookieLocale(): string {
  if (typeof document === 'undefined') return 'en-US';
  try {
    for (const entry of document.cookie.split('; ')) {
      if (entry.startsWith('moviedekho_locale=')) {
        return decodeURIComponent(entry.slice('moviedekho_locale='.length)) || 'en-US';
      }
    }
  } catch {
    // Ignore cookie access errors
  }
  return 'en-US';
}

export function buildGuestExportBundle(): AccountExportBundle {
  const watchlists = readGuestEnvelope<Watchlist[]>(GUEST_WATCHLISTS_KEY, []);
  const likes = readGuestEnvelope<string[]>(GUEST_LIKES_KEY, []);
  const watchProgress = readGuestEnvelope<Record<string, WatchProgress>>(GUEST_PROGRESS_KEY, {});
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    accountType: 'guest',
    source: 'browser-guest-storage',
    locale: readCookieLocale(),
    notice: 'Guest mode data is stored only in this browser for up to 30 days and is not synced to a MovieDekho account.',
    profiles: [
      {
        profile: {
          id: 'guest',
          name: 'Guest',
          avatarSeed: 'moviedekho-guest',
          avatarStyle: 'lorelei',
          preferences: { locale: readCookieLocale() },
        },
        watchlists,
        likes,
        watchProgress,
        watchHistory: [],
      },
    ],
  };
}

export function buildClientAccountExportBundle(
  source: 'mock-contract' | 'server' = 'mock-contract'
): AccountExportBundle {
  const storedProfiles = readStoredProfilesSnapshot();
  return {
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    accountType: 'signed-in',
    source,
    locale: readCookieLocale(),
    profiles: storedProfiles.map((profile) => ({
      profile,
      watchlists: parseJsonOrFallback<Watchlist[]>(values[`${WATCHLISTS_PREFIX}${profile.id}`], []),
      likes: parseJsonOrFallback<string[]>(values[`${LIKES_PREFIX}${profile.id}`], []),
      watchProgress: parseJsonOrFallback<Record<string, WatchProgress>>(
        values[`${PROGRESS_PREFIX}${profile.id}`],
        {}
      ),
      watchHistory: [],
    })),
  };
}

// MOCK CONTRACT: Attempts DELETE /api/account/profiles/:profileId in live mode,
// or executes configurable mock behavior for UI testing.
export async function deleteAccountProfile(
  profileId: string
): Promise<AccountMutationResult<DeleteProfileResponse>> {
  if (!account) {
    return { ok: false, status: 401, code: 'UNAUTHORIZED', error: 'Sign in to delete a profile.' };
  }
  if (guest) {
    return { ok: false, status: 403, code: 'FORBIDDEN', error: 'Guest sessions cannot delete profiles.' };
  }
  if (!profileId || profileId === 'default') {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      error: 'The primary default profile cannot be deleted.',
    };
  }
  const existing = readStoredProfilesSnapshot();
  if (!existing.some((p) => p.id === profileId)) {
    return {
      ok: false,
      status: 404,
      code: 'INVALID_INPUT',
      error: 'That profile no longer exists.',
    };
  }

  await pendingWrites();
  const cfg = getAccountContractConfig();
  if (cfg.mode === 'mock-error') {
    await waitMockDelay(cfg.mockDelayMs);
    return {
      ok: false,
      status: 500,
      code: 'SERVER_ERROR',
      error: cfg.mockErrorMessage || 'Could not delete profile (simulated mock error).',
    };
  }
  if (cfg.mode === 'mock-success') {
    await waitMockDelay(cfg.mockDelayMs);
    const updated = applyLocalProfileDeletion(profileId);
    return {
      ok: true,
      data: {
        ok: true,
        deletedProfileId: profileId,
        profiles: updated,
        mock: true,
      },
    };
  }

  const fetcher = cfg.fetcher ?? globalThis.fetch;
  if (typeof fetcher !== 'function') {
    return { ok: false, status: 0, code: 'NETWORK_ERROR', error: 'Network client is unavailable.' };
  }

  try {
    const response = await fetcher(profileDeleteEndpoint(profileId), {
      method: 'DELETE',
      headers: {
        'X-Account': account,
        Accept: 'application/json',
      },
    });
    const payload = await parseJsonSafe(response);
    if (!response.ok) {
      return mapHttpMutationError(
        response.status,
        extractServerErrorMessage(payload),
        'DELETE /api/account/profiles/:profileId',
        'Profile deletion'
      );
    }
    const serverProfiles =
      payload &&
      typeof payload === 'object' &&
      !Array.isArray(payload) &&
      Array.isArray((payload as { profiles?: unknown }).profiles)
        ? ((payload as { profiles: UserProfile[] }).profiles)
        : undefined;
    const updated = applyLocalProfileDeletion(profileId, serverProfiles);
    return {
      ok: true,
      data: {
        ok: true,
        deletedProfileId: profileId,
        profiles: updated,
      },
    };
  } catch {
    return {
      ok: false,
      status: 0,
      code: 'NETWORK_ERROR',
      error: 'Network error while deleting profile. Check your connection and try again.',
    };
  }
}

// MOCK CONTRACT: Attempts DELETE /api/account in live mode,
// or executes configurable mock behavior for UI testing.
export async function deleteAccount(
  confirmation: string
): Promise<AccountMutationResult<DeleteAccountResponse>> {
  if (!account) {
    return { ok: false, status: 401, code: 'UNAUTHORIZED', error: 'Sign in to delete your account.' };
  }
  if (guest) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN',
      error: 'Guest sessions do not have a permanent account to delete.',
    };
  }
  if (confirmation.trim() !== ACCOUNT_DELETE_CONFIRMATION_PHRASE) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_INPUT',
      error: `Type "${ACCOUNT_DELETE_CONFIRMATION_PHRASE}" to confirm permanent account deletion.`,
    };
  }

  await pendingWrites();
  const cfg = getAccountContractConfig();
  if (cfg.mode === 'mock-error') {
    await waitMockDelay(cfg.mockDelayMs);
    return {
      ok: false,
      status: 500,
      code: 'SERVER_ERROR',
      error: cfg.mockErrorMessage || 'Could not delete account (simulated mock error).',
    };
  }
  if (cfg.mode === 'mock-success') {
    await waitMockDelay(cfg.mockDelayMs);
    clearLocalAccountSession();
    return { ok: true, data: { ok: true, deleted: true, mock: true } };
  }

  const fetcher = cfg.fetcher ?? globalThis.fetch;
  if (typeof fetcher !== 'function') {
    return { ok: false, status: 0, code: 'NETWORK_ERROR', error: 'Network client is unavailable.' };
  }

  try {
    const response = await fetcher(ACCOUNT_DELETE_ENDPOINT, {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        'X-Account': account,
        Accept: 'application/json',
      },
      body: JSON.stringify({ confirmation: confirmation.trim() }),
    });
    const payload = await parseJsonSafe(response);
    if (!response.ok) {
      return mapHttpMutationError(
        response.status,
        extractServerErrorMessage(payload),
        'DELETE /api/account',
        'Account deletion'
      );
    }
    clearLocalAccountSession();
    return { ok: true, data: { ok: true, deleted: true } };
  } catch {
    return {
      ok: false,
      status: 0,
      code: 'NETWORK_ERROR',
      error: 'Network error while deleting account. Check your connection and try again.',
    };
  }
}

// MOCK CONTRACT: Attempts GET /api/account/export for signed-in accounts in live mode,
// exports local browser guest storage when signed in as guest,
// and supports configurable mock modes for UI testing.
export async function exportAccountData(): Promise<AccountMutationResult<AccountExportBundle>> {
  if (!account && !guest) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHORIZED',
      error: 'Sign in or continue as a guest to export your data.',
    };
  }

  const cfg = getAccountContractConfig();
  if (cfg.mode === 'mock-error') {
    await waitMockDelay(cfg.mockDelayMs);
    return {
      ok: false,
      status: 500,
      code: 'SERVER_ERROR',
      error: cfg.mockErrorMessage || 'Could not export account data (simulated mock error).',
    };
  }

  if (guest) {
    await waitMockDelay(cfg.mockDelayMs);
    return { ok: true, data: buildGuestExportBundle() };
  }

  if (cfg.mode === 'mock-success') {
    await waitMockDelay(cfg.mockDelayMs);
    return { ok: true, data: buildClientAccountExportBundle('mock-contract') };
  }

  await pendingWrites();
  const fetcher = cfg.fetcher ?? globalThis.fetch;
  if (typeof fetcher !== 'function') {
    return { ok: false, status: 0, code: 'NETWORK_ERROR', error: 'Network client is unavailable.' };
  }

  try {
    const response = await fetcher(ACCOUNT_EXPORT_ENDPOINT, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    const payload = await parseJsonSafe(response);
    if (!response.ok) {
      return mapHttpMutationError(
        response.status,
        extractServerErrorMessage(payload),
        'GET /api/account/export',
        'Account data export'
      );
    }
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return {
        ok: false,
        status: 502,
        code: 'SERVER_ERROR',
        error: 'Received an invalid export payload from the server.',
      };
    }
    return { ok: true, data: payload as AccountExportBundle };
  } catch {
    return {
      ok: false,
      status: 0,
      code: 'NETWORK_ERROR',
      error: 'Network error while exporting your data. Check your connection and try again.',
    };
  }
}

export function buildExportFilename(bundle: Pick<AccountExportBundle, 'accountType' | 'exportedAt'>): string {
  const datePart = bundle.exportedAt.slice(0, 10) || 'export';
  const prefix = bundle.accountType === 'guest' ? 'moviedekho-guest-export' : 'moviedekho-account-export';
  return `${prefix}-${datePart}.json`;
}

export function triggerAccountExportDownload(bundle: AccountExportBundle): string | null {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') {
    return null;
  }
  const filename = buildExportFilename(bundle);
  const json = JSON.stringify(bundle, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  return filename;
}
