import assert from 'node:assert/strict';
import test from 'node:test';
import {
  STREAM_PROVIDERS,
  buildAllowedProviderEmbedUrl,
} from '../src/data/providers.ts';
import {
  AUDIO_LANGUAGE_OPTIONS,
  NEXUS_EMBED_ORIGIN,
  NEXUS_HISTORY_ID_PATTERN,
  audioOptionLabel,
  createNexusHistoryId,
  formatPlayerTime,
  isAudioLanguageOptionId,
  isNexusRuntimeMismatch,
  parseNexusHistoryMessage,
  resolveDefaultAudioLanguage,
  resolveInitialAudioPreference,
} from '../src/lib/nexusBridge.ts';

const nexus = STREAM_PROVIDERS.find((provider) => provider.id === 'nexus');
const filix = STREAM_PROVIDERS.find((provider) => provider.id === 'filix');
const vidsrc = STREAM_PROVIDERS.find((provider) => provider.id === 'vidsrc');

test('runtime guard rejects a 40:36 Severance source against 57 minutes', () => {
  assert.equal(isNexusRuntimeMismatch(40 * 60 + 36, 57), true);
  assert.equal(isNexusRuntimeMismatch(74 * 60, 57), true);
  assert.equal(isNexusRuntimeMismatch(37 * 60 + 21, 39), false);
  assert.equal(isNexusRuntimeMismatch(47 * 60 + 32, 49), false);
  assert.equal(isNexusRuntimeMismatch(10272, 171), false);
  assert.equal(isNexusRuntimeMismatch(11390, 190), false);
  assert.equal(isNexusRuntimeMismatch(10871, 181), false);
  assert.equal(isNexusRuntimeMismatch(2436, null), false);
  assert.equal(isNexusRuntimeMismatch(Infinity, 57), false);
});

test('default Nexus URL keeps autoplay off and no language while hiding download/app prompts', () => {
  const raw = buildAllowedProviderEmbedUrl(nexus, { type: 'movie', id: 157336 });
  const url = new URL(raw);
  assert.equal(url.origin, NEXUS_EMBED_ORIGIN);
  assert.equal(url.pathname, '/embed/movie/157336');
  assert.equal(url.searchParams.get('autoplay'), 'false');
  assert.equal(url.searchParams.has('lang'), false);
  assert.equal(url.searchParams.get('disable_dl_button'), 'true');
  assert.equal(url.searchParams.get('disable_app_ad'), 'true');
  assert.equal(url.searchParams.has('history'), false);
  assert.equal(url.searchParams.has('history_id'), false);

  const tv = new URL(buildAllowedProviderEmbedUrl(nexus, { type: 'tv', id: 1396, season: 1, episode: 1 }));
  assert.equal(tv.pathname, '/embed/tv/1396/1/1');
});

test('Nexus options add language, autoplay, and a validated history bridge', () => {
  const raw = buildAllowedProviderEmbedUrl(
    nexus,
      { type: 'tv', id: 1396, season: 1, episode: 1 },
    undefined,
    {
      audioLanguage: 'EN',
      autoplay: true,
      history: { parentOrigin: 'https://flickadda.duckdns.org', historyId: 'history-123' },
    }
  );
  const url = new URL(raw);
  assert.equal(url.pathname, '/embed/tv/1396/1/1');
  assert.equal(url.searchParams.get('lang'), 'en');
  assert.equal(url.searchParams.get('autoplay'), 'true');
  assert.equal(url.searchParams.get('history'), '1');
  assert.equal(url.searchParams.get('parent_origin'), 'https://flickadda.duckdns.org');
  assert.equal(url.searchParams.get('history_id'), 'history-123');
});

test('Nexus options drop invalid languages, origins, and history ids', () => {
  for (const audioLanguage of ['english', 'en;evil=1', 'auto', 'AUTO', '', null]) {
    const url = new URL(buildAllowedProviderEmbedUrl(
      nexus,
      { type: 'movie', id: 157336 },
      undefined,
      { audioLanguage }
    ));
    assert.equal(url.searchParams.has('lang'), false, String(audioLanguage));
  }
  for (const parentOrigin of ['https://flickadda.duckdns.org/path', 'https://flickadda.duckdns.org/', 'javascript:alert(1)', '', 'null']) {
    const url = new URL(buildAllowedProviderEmbedUrl(
      nexus,
      { type: 'movie', id: 157336 },
      undefined,
      { history: { parentOrigin, historyId: 'history-1' } }
    ));
    assert.equal(url.searchParams.has('history'), false, parentOrigin);
    assert.equal(url.searchParams.has('parent_origin'), false, parentOrigin);
  }
  for (const historyId of ['', 'has space', 'x'.repeat(129), 'bad/id']) {
    assert.equal(NEXUS_HISTORY_ID_PATTERN.test(historyId), false, historyId);
    const url = new URL(buildAllowedProviderEmbedUrl(
      nexus,
      { type: 'movie', id: 157336 },
      undefined,
      { history: { parentOrigin: 'https://flickadda.duckdns.org', historyId } }
    ));
    assert.equal(url.searchParams.has('history_id'), false, historyId);
  }
});

test('Filix accepts its own autoplay, language and start parameters without Nexus bridge flags', () => {
  const off = new URL(buildAllowedProviderEmbedUrl(filix, { type: 'movie', id: 20453 }));
  assert.equal(off.searchParams.get('autoplay'), '0');
  assert.equal(off.searchParams.has('history'), false);
  const on = new URL(buildAllowedProviderEmbedUrl(filix, { type: 'movie', id: 20453 }, undefined, {
    autoplay: true,
    audioLanguage: 'hi',
    startAt: 42.9,
    history: { parentOrigin: 'https://flickadda.duckdns.org', historyId: 'history-1' },
  }));
  assert.equal(on.searchParams.get('autoplay'), '1');
  assert.equal(on.searchParams.get('lang'), 'hindi');
  assert.equal(on.searchParams.get('start'), '42');
  assert.equal(on.searchParams.has('history'), false);

  const external = new URL(buildAllowedProviderEmbedUrl(vidsrc, { type: 'movie', id: 20453 }, undefined, { autoplay: true }));
  assert.equal(external.searchParams.get('autoplay'), '0');
});

test('Nexus history messages are only accepted from the embed origin for the mounted history id', () => {
  const historyId = 'history-1';
  const ready = {
    type: 'nxsha:history', version: 1, event: 'ready', sessionId: 'session-1', sequence: 1,
    historyId, media: { type: 'movie', id: '157336' }, playback: null,
    capabilities: { progress: true, seek: true }, timestamp: Date.now(),
  };
  const parsedReady = parseNexusHistoryMessage(ready, NEXUS_EMBED_ORIGIN, historyId);
  assert.equal(parsedReady?.event, 'ready');
  assert.equal(parsedReady?.playback, null);
  assert.deepEqual(parsedReady?.capabilities, { progress: true, seek: true });

  const progress = {
    ...ready, event: 'progress', sequence: 2,
    playback: { currentTime: 42.5, duration: 5400, percent: 0.78, paused: false, ended: false },
  };
  const parsedProgress = parseNexusHistoryMessage(progress, NEXUS_EMBED_ORIGIN, historyId);
  assert.equal(parsedProgress?.event, 'progress');
  assert.equal(parsedProgress?.playback?.currentTime, 42.5);

  const unsupported = parseNexusHistoryMessage(
    { ...ready, event: 'unsupported', reason: 'external-player', capabilities: { progress: false, seek: false } },
    NEXUS_EMBED_ORIGIN,
    historyId
  );
  assert.equal(unsupported?.event, 'unsupported');
  assert.equal(unsupported?.reason, 'external-player');
  assert.equal(unsupported?.capabilities.seek, false);

  assert.equal(parseNexusHistoryMessage(ready, 'https://evil.example', historyId), null);
  assert.equal(parseNexusHistoryMessage(ready, NEXUS_EMBED_ORIGIN, 'other-history'), null);
  assert.equal(parseNexusHistoryMessage(ready, NEXUS_EMBED_ORIGIN, 'bad id'), null);
  assert.equal(parseNexusHistoryMessage({ ...ready, type: 'nxsha:subscribe' }, NEXUS_EMBED_ORIGIN, historyId), null);
  assert.equal(parseNexusHistoryMessage({ ...ready, version: 2 }, NEXUS_EMBED_ORIGIN, historyId), null);
  assert.equal(parseNexusHistoryMessage({ ...ready, event: 'open' }, NEXUS_EMBED_ORIGIN, historyId), null);
  assert.equal(parseNexusHistoryMessage({ ...ready, sessionId: '' }, NEXUS_EMBED_ORIGIN, historyId), null);
  for (const playback of [
    { ...progress.playback, currentTime: -1 },
    { ...progress.playback, duration: 0 },
    { ...progress.playback, duration: '5400' },
    { ...progress.playback, paused: 'false' },
  ]) {
    assert.equal(parseNexusHistoryMessage({ ...progress, playback }, NEXUS_EMBED_ORIGIN, historyId), null);
  }
});

test('history ids, audio labels, and clock formatting are stable', () => {
  const first = createNexusHistoryId();
  const second = createNexusHistoryId();
  assert.match(first, /^[\w:.-]{1,128}$/);
  assert.notEqual(first, second);
  assert.deepEqual(AUDIO_LANGUAGE_OPTIONS.map((option) => option.id), ['auto', 'en', 'hi']);
  assert.equal(audioOptionLabel('auto'), 'Auto');
  assert.equal(audioOptionLabel('en'), 'English');
  assert.equal(audioOptionLabel('hi'), 'Hindi');
  assert.equal(formatPlayerTime(0), '0:00');
  assert.equal(formatPlayerTime(95.9), '1:35');
  assert.equal(formatPlayerTime(3600), '1:00:00');
  assert.equal(formatPlayerTime(10142), '2:49:02');
  assert.equal(formatPlayerTime(-5), '0:00');
  assert.equal(formatPlayerTime(Number.NaN), '0:00');
  assert.equal(resolveDefaultAudioLanguage('en'), 'en');
  assert.equal(resolveDefaultAudioLanguage('en-US'), 'en');
  assert.equal(resolveDefaultAudioLanguage('hi'), 'hi');
  assert.equal(resolveDefaultAudioLanguage('ja'), 'auto');
  assert.equal(resolveDefaultAudioLanguage(null), 'auto');
  // A saved preference must never replace a Hindi original's own track.
  assert.equal(resolveInitialAudioPreference('hi', 'en'), 'hi');
  assert.equal(resolveInitialAudioPreference('hi-IN', null), 'hi');
  assert.equal(resolveInitialAudioPreference('en', null), 'en');
  assert.equal(resolveInitialAudioPreference('en', 'hi'), 'hi');
  assert.equal(resolveInitialAudioPreference('ja', null), 'auto');
  assert.equal(resolveInitialAudioPreference('ja', 'en'), 'en');
  assert.equal(resolveInitialAudioPreference(null, null), 'auto');
  assert.equal(isAudioLanguageOptionId('en'), true);
  assert.equal(isAudioLanguageOptionId('hi'), true);
  assert.equal(isAudioLanguageOptionId('auto'), true);
  assert.equal(isAudioLanguageOptionId('fr'), false);
});
