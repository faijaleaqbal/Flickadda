import { readFile, writeFile } from 'node:fs/promises';
import { TMDB_IDENTITIES } from '../src/data/tmdbIdentities.generated.ts';
import { canonicalGenreList } from '../src/lib/genres.ts';
import {
  cleanProviderTitle,
  isCleanEnglishOverview,
  isValidProviderPoster,
  normalizeMediaStatus,
} from '../src/lib/metadataSanitize.ts';
import {
  CURATED_MOVIES,
  PORTUGUESE,
  catalogKey,
  enrichExtraEntry,
  fetchJson,
  fillMissingMetadata,
  getIngestionGateFailures,
  isEncyclopedicOverview,
  isMain,
  parseExtraCatalog,
  serializeExtraCatalog,
  stripHtml,
  validRating,
  writeHeldUnenrichedReport,
  writeIfChanged,
} from './enrich-catalog.mjs';

const OUTPUT = new URL('../src/data/catalogExtra.generated.ts', import.meta.url);
const EPISODES_OUTPUT = new URL('../src/data/breakingBadEpisodes.generated.ts', import.meta.url);
const INDIAN_SNAPSHOT = new URL('./data/indian-films.wikidata.json', import.meta.url);
const TVMAZE = 'https://api.tvmaze.com';
const CONCURRENCY = 6;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const LANGUAGE_PRIORITY = ['hi', 'te', 'ta', 'ml', 'kn', 'bn', 'mr', 'pa'];
const LANGUAGE_OVERRIDES = new Map([
  [256040, 'te'],
  [350312, 'te'],
  [148265, 'te'],
  [579974, 'te'],
  [205022, 'hi'],
  [24049, 'ta'],
  [7913, 'hi'],
  [598826, 'hi'],
  [22609, 'hi'],
  [198727, 'hi'],
]);

const EXTRA_MOVIES = [
  { id: 27205, title: 'Inception', year: 2010, releaseDate: '2010-07-16', runtime: 148, genres: ['Science Fiction', 'Action', 'Thriller'], originalLanguage: 'en' },
  { id: 155, title: 'The Dark Knight', year: 2008, genres: ['Action', 'Crime', 'Drama'], originalLanguage: 'en' },
  { id: 680, title: 'Pulp Fiction', year: 1994, genres: ['Crime', 'Drama'], originalLanguage: 'en' },
  { id: 13, title: 'Forrest Gump', year: 1994, genres: ['Drama', 'Romance'], originalLanguage: 'en' },
  { id: 550, title: 'Fight Club', year: 1999, genres: ['Drama'], originalLanguage: 'en' },
  { id: 603, title: 'The Matrix', year: 1999, genres: ['Science Fiction', 'Action'], originalLanguage: 'en' },
  { id: 157336, title: 'Interstellar', year: 2014, genres: ['Science Fiction', 'Adventure', 'Drama'], originalLanguage: 'en' },
  { id: 496243, title: 'Parasite', year: 2019, genres: ['Thriller', 'Drama'], originalLanguage: 'ko' },
  { id: 19, title: 'Metropolis', year: 1927, releaseDate: '1927-02-06', runtime: 148, genres: ['Drama', 'Science Fiction'], originalLanguage: 'de', country: 'DE' },
  { id: 402431, title: 'Wicked', year: 2024, releaseDate: '2024-11-20', runtime: 162, genres: ['Drama', 'Musical', 'Fantasy', 'Romance'], originalLanguage: 'en', country: 'US' },
  { id: 1860352, title: 'Jagun Jagun 2 (War of Warriors)', year: 2026, releaseDate: '2026-12-04', runtime: 162, genres: ['Action', 'Drama', 'History'], originalLanguage: 'yo', country: 'NG' },
  { id: 129, title: 'Spirited Away', year: 2001, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 372058, title: 'Your Name', year: 2016, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 149, title: 'Akira', year: 1988, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 128, title: 'Princess Mononoke', year: 1997, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 4935, title: 'Howl\u2019s Moving Castle', year: 2004, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 8392, title: 'My Neighbor Totoro', year: 1988, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 12477, title: 'Grave of the Fireflies', year: 1988, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 635302, title: 'Demon Slayer: Mugen Train', year: 2020, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 508883, title: 'The Boy and the Heron', year: 2023, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 916224, title: 'Suzume', year: 2022, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 568160, title: 'Weathering with You', year: 2019, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 9323, title: 'Ghost in the Shell', year: 1995, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 10494, title: 'Perfect Blue', year: 1997, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 4977, title: 'Paprika', year: 2006, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 110420, title: 'Wolf Children', year: 2012, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 14069, title: 'The Girl Who Leapt Through Time', year: 2006, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 81, title: 'Nausica\u00e4 of the Valley of the Wind', year: 1984, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 10515, title: 'Castle in the Sky', year: 1986, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 16859, title: 'Kiki\u2019s Delivery Service', year: 1989, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 12429, title: 'Ponyo', year: 2008, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 149870, title: 'The Wind Rises', year: 2013, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 37797, title: 'Whisper of the Heart', year: 1995, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 149871, title: 'The Tale of the Princess Kaguya', year: 2013, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 33320, title: 'Millennium Actress', year: 2001, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 13398, title: 'Tokyo Godfathers', year: 2003, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 71883, title: 'Redline', year: 2009, genres: ['Animation'], originalLanguage: 'ja' },
  { id: 378064, title: 'A Silent Voice', year: 2016, genres: ['Animation'], originalLanguage: 'ja' },
];

const GENERAL_SHOWS = [
  { id: 1399, title: 'Game of Thrones' },
  { id: 1398, title: 'The Sopranos' },
  { id: 1438, title: 'The Wire' },
  { id: 1668, title: 'Friends' },
  { id: 66732, title: 'Stranger Things' },
  { id: 65494, title: 'The Crown' },
  { id: 87108, title: 'Chernobyl' },
  { id: 76331, title: 'Succession' },
  { id: 100088, title: 'The Last of Us' },
  { id: 95396, title: 'Severance' },
  { id: 70523, title: 'Dark' },
  { id: 71446, title: 'Money Heist' },
  { id: 93405, title: 'Squid Game' },
  { id: 119051, title: 'Wednesday' },
  { id: 76479, title: 'The Boys' },
  { id: 60059, title: 'Better Call Saul' },
  { id: 60574, title: 'Peaky Blinders' },
  { id: 19885, title: 'Sherlock' },
  { id: 1434, title: 'Family Guy' },
  { id: 2190, title: 'South Park' },
  { id: 60625, title: 'Rick and Morty' },
  { id: 48891, title: 'Brooklyn Nine-Nine' },
  { id: 8592, title: 'Parks and Recreation' },
  { id: 1100, title: 'How I Met Your Mother' },
  { id: 1418, title: 'The Big Bang Theory' },
  { id: 1421, title: 'Modern Family' },
  { id: 1408, title: 'House' },
  { id: 4607, title: 'Lost' },
  { id: 2288, title: 'Prison Break' },
  { id: 1405, title: 'Dexter' },
  { id: 46648, title: 'True Detective' },
  { id: 60622, title: 'Fargo' },
  { id: 63247, title: 'Westworld' },
  { id: 1104, title: 'Mad Men' },
  { id: 33907, title: 'Downton Abbey' },
  { id: 42009, title: 'Black Mirror' },
  { id: 97546, title: 'Ted Lasso' },
  { id: 136315, title: 'The Bear' },
  { id: 107113, title: 'Only Murders in the Building' },
  { id: 82856, title: 'The Mandalorian' },
  { id: 83867, title: 'Andor' },
  { id: 84958, title: 'Loki' },
  { id: 71912, title: 'The Witcher' },
  { id: 94997, title: 'House of the Dragon' },
  { id: 345210, title: 'Overkill: What Happened to Todd Stermer?', year: 2026, imdbId: 'tt52829160', genres: ['Documentary', 'Crime'] },
  { id: 1429, title: 'Attack on Titan' },
  { id: 13916, title: 'Death Note' },
  { id: 31911, title: 'Fullmetal Alchemist: Brotherhood' },
  { id: 37854, title: 'One Piece', year: 1999, imdbId: 'tt0388629' },
  { id: 65930, title: 'My Hero Academia' },
  { id: 85937, title: 'Demon Slayer: Kimetsu no Yaiba' },
  { id: 114410, title: 'Chainsaw Man' },
  { id: 120089, title: 'Spy x Family' },
  { id: 105009, title: 'Tokyo Revengers' },
  { id: 88803, title: 'Vinland Saga' },
  { id: 42509, title: 'Steins;Gate' },
  { id: 30991, title: 'Cowboy Bebop' },
  { id: 890, title: 'Neon Genesis Evangelion' },
  { id: 31724, title: 'Code Geass' },
  { id: 45782, title: 'Sword Art Online' },
  { id: 73223, title: 'Black Clover' },
  { id: 67075, title: 'Mob Psycho 100' },
  { id: 63926, title: 'One Punch Man' },
  { id: 70881, title: 'Boruto: Naruto Next Generations' },
  { id: 60863, title: 'Haikyu!!' },
  { id: 45783, title: 'Kuroko\u2019s Basketball' },
  { id: 131041, title: 'Blue Lock' },
  { id: 203737, title: 'Oshi no Ko' },
  { id: 127532, title: 'Solo Leveling' },
];

const LANGUAGE_CODES = new Map([
  ['English', 'en'],
  ['Japanese', 'ja'],
  ['Korean', 'ko'],
  ['Spanish', 'es'],
  ['German', 'de'],
  ['French', 'fr'],
  ['Hindi', 'hi'],
  ['Tamil', 'ta'],
  ['Telugu', 'te'],
  ['Malayalam', 'ml'],
  ['Kannada', 'kn'],
  ['Bengali', 'bn'],
  ['Marathi', 'mr'],
  ['Punjabi', 'pa'],
]);

function normalizeTitle(value) {
  return String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function cleanGenre(label) {
  return String(label)
    .replace(/\s+film$/i, '')
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

async function mapLimit(items, limit, worker) {
  const results = [];
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

async function tvmazeShow(config) {
  const official = TMDB_IDENTITIES[`tv:${config.id}`];
  if (!official || !official.titles.some((title) => normalizeTitle(title) === normalizeTitle(config.title))) return null;
  const imdbId = config.imdbId ?? official.imdbId;
  if (imdbId) {
    const show = await fetchJson(`${TVMAZE}/lookup/shows?imdb=${imdbId}`);
    return show?.externals?.imdb === imdbId ? show : null;
  }
  const year = config.year ?? official.year;
  if (!year) return null;
  const data = await fetchJson(`${TVMAZE}/search/shows?q=${encodeURIComponent(config.title)}`);
  if (!Array.isArray(data)) return null;
  const matches = data.map((entry) => entry?.show).filter((show) => show &&
    Number(show.premiered?.slice(0, 4)) === year &&
    official.titles.some((title) => normalizeTitle(title) === normalizeTitle(show.name)));
  return matches.length === 1 ? matches[0] : null;
}

function showEntry(show, config) {
  const year = Number(String(show.premiered ?? '').slice(0, 4)) || 0;
  const rawSummary = stripHtml(show.summary ?? '').slice(0, 1200);
  const overview = isCleanEnglishOverview(rawSummary) && !isEncyclopedicOverview(rawSummary) ? rawSummary : '';
  return {
    id: config.id,
    type: 'tv',
    title: cleanProviderTitle(config.title, year).title || config.title,
    imdbId: show.externals?.imdb ?? undefined,
    overview,
    year,
    releaseDate: show.premiered ? String(show.premiered).slice(0, 10) : '',
    rating: validRating(show.rating?.average),
    voteCount: 0,
    certification: '',
    runtime: Number(show.averageRuntime ?? show.runtime) > 0 ? Number(show.averageRuntime ?? show.runtime) : null,
    genres: canonicalGenreList(Array.isArray(show.genres) ? show.genres.slice(0, 5) : []),
    status: normalizeMediaStatus(show.status === 'To Be Determined' ? 'Returning' : show.status, 'tv', false),
    originalLanguage: LANGUAGE_CODES.get(show.language) ?? '',
    poster: null,
    backdrop: null,
    logo: null,
    ambientColor: '#7c3aed',
    trailerKey: null,
    shelves: [],
    popularity: config.popularity,
    numberOfSeasons: undefined,
    numberOfEpisodes: undefined,
  };
}

function movieEntry(config) {
  return {
    id: config.id,
    type: 'movie',
    title: cleanProviderTitle(config.title, config.year).title || config.title,
    overview: '',
    year: config.year,
    releaseDate: config.releaseDate ?? '',
    rating: null,
    voteCount: 0,
    certification: config.certification ?? '',
    runtime: config.runtime ?? null,
    genres: canonicalGenreList(config.genres ?? []),
    status: '',
    originalLanguage: config.originalLanguage ?? 'en',
    ...(config.country ? { country: config.country } : {}),
    poster: null,
    backdrop: null,
    logo: null,
    ambientColor: '#7c3aed',
    trailerKey: null,
    shelves: [],
    popularity: config.popularity,
    numberOfSeasons: undefined,
    numberOfEpisodes: undefined,
  };
}

async function buildIndianEntries(existingByKey) {
  const snapshot = JSON.parse(await readFile(INDIAN_SNAPSHOT, 'utf8'));
  const rows = [];
  const seen = new Set();
  for (const code of LANGUAGE_PRIORITY) {
    const language = snapshot[code];
    if (!language) continue;
    for (const row of language.rows) {
      if (seen.has(row.tmdb)) continue;
      seen.add(row.tmdb);
      rows.push({
        ...row,
        originalLanguage: LANGUAGE_OVERRIDES.get(row.tmdb) ?? code,
      });
    }
  }

  return mapLimit(rows, CONCURRENCY, async (row) => {
    const cleanTitle = String(row.title ?? '').replace(/\s*\(film\)\s*$/i, '').trim();
    const base = movieEntry({
      id: row.tmdb,
      title: cleanTitle,
      year: Number(String(row.release ?? '').slice(0, 4)) || 0,
      releaseDate: row.release || '',
      runtime: null,
      genres: row.genres
        ? [...new Set(row.genres.split('|').filter(Boolean).map(cleanGenre))].slice(0, 4)
        : [],
      originalLanguage: row.originalLanguage,
      popularity: 500 + row.sitelinks,
    });
    const prev = existingByKey.get(catalogKey(base));
    const seed = prev ? fillMissingMetadata(prev, base) : base;
    seed.title = cleanTitle;
    return enrichExtraEntry(seed);
  });
}

async function buildMovieEntries(existingByKey) {
  const configs = [
    ...EXTRA_MOVIES.map((row) => ({ ...row, popularity: 760 })),
    ...PORTUGUESE.map((row) => ({ ...row, originalLanguage: 'pt', popularity: 820 })),
    ...CURATED_MOVIES.map((row) => ({ ...row, originalLanguage: row.originalLanguage ?? 'en', popularity: 860 })),
  ];
  return mapLimit(configs, CONCURRENCY, async (config) => {
    const base = movieEntry(config);
    const prev = existingByKey.get(catalogKey(base));
    const seed = prev ? fillMissingMetadata(prev, base) : base;
    if (config.certification && !seed.certification) seed.certification = config.certification;
    return enrichExtraEntry(seed);
  });
}

async function buildShowEntries(existingByKey) {
  const configs = [
    ...GENERAL_SHOWS.map((row) => ({ ...row, popularity: 800 })),
  ];
  const entries = await mapLimit(configs, 2, async (config) => {
    await sleep(200);
    const prev = existingByKey.get(`tv:${config.id}`);
    const show = await tvmazeShow(config);
    if (!show) return prev ? enrichExtraEntry(prev) : null;
    const incoming = showEntry(show, config);
    const merged = prev ? fillMissingMetadata(prev, incoming) : incoming;
    return enrichExtraEntry(merged);
  });
  return entries.filter(Boolean);
}

/**
 * Only keeps episode runtimes when TVmaze provides genuine per-episode runtimes
 * rather than repeating a uniform broadcast timeslot across all episodes.
 */
export function resolveProviderEpisodeRuntimes(episodes) {
  const runtimes = episodes
    .map((ep) => (Number.isFinite(Number(ep.runtime)) && Number(ep.runtime) > 0 ? Number(ep.runtime) : null))
    .filter((value) => value !== null);
  const distinct = new Set(runtimes);
  const hasRealPerEpisodeRuntime = episodes.length < 3 || distinct.size > 1;
  return episodes.map((ep) => {
    const rt = Number.isFinite(Number(ep.runtime)) && Number(ep.runtime) > 0 ? Number(ep.runtime) : null;
    return hasRealPerEpisodeRuntime ? rt : null;
  });
}

async function buildBreakingBadEpisodes() {
  const show = await tvmazeShow({ id: 1396, title: 'Breaking Bad' });
  if (!show) throw new Error('TVmaze did not return Breaking Bad');
  const episodes = await fetchJson(`${TVMAZE}/shows/${show.id}/episodes`);
  if (!Array.isArray(episodes)) throw new Error('TVmaze episodes unavailable');

  const resolvedRuntimes = resolveProviderEpisodeRuntimes(episodes);
  const seasons = new Map();
  episodes.forEach((episode, idx) => {
    if (!Number.isInteger(episode.season) || !Number.isInteger(episode.number)) return;
    if (!seasons.has(episode.season)) seasons.set(episode.season, []);
    seasons.get(episode.season).push({
      id: episode.id,
      seasonNumber: episode.season,
      episodeNumber: episode.number,
      name: episode.name || '',
      overview: stripHtml(episode.summary ?? ''),
      airDate: episode.airdate ?? '',
      runtime: resolvedRuntimes[idx],
      stillPath: episode.image?.original ?? episode.image?.medium ?? null,
    });
  });

  const seasonData = [...seasons.entries()]
    .sort(([a], [b]) => a - b)
    .map(([seasonNumber, list]) => ({
      seasonNumber,
      name: `Season ${seasonNumber}`,
      episodeCount: list.length,
      airDate: list[0]?.airDate ?? '',
      episodes: list.sort((a, b) => a.episodeNumber - b.episodeNumber),
    }));

  const source = `import type { SeasonData } from '../types/nextmax';

// Generated from TVmaze episode records by scripts/ingest-catalog.mjs.
// Uniform broadcast timeslot runtimes are omitted (null) so series runtime is never repeated per episode.
export const BREAKING_BAD_SEASONS: SeasonData[] = ${JSON.stringify(seasonData, null, 2)};
`;
  await writeFile(EPISODES_OUTPUT, source, 'utf8');
  console.log(`Wrote ${episodes.length} real Breaking Bad episodes`);
}

async function main() {
  await buildBreakingBadEpisodes();

  let previousSource = '';
  let existing = [];
  try {
    previousSource = await readFile(OUTPUT, 'utf8');
    existing = parseExtraCatalog(previousSource);
  } catch {
    existing = [];
  }
  const existingByKey = new Map(existing.map((entry) => [catalogKey(entry), entry]));

  const [indian, movies, shows] = await Promise.all([
    buildIndianEntries(existingByKey),
    buildMovieEntries(existingByKey),
    buildShowEntries(existingByKey),
  ]);

  const catalogSrc = await readFile(new URL('../src/data/catalog.ts', import.meta.url), 'utf8');
  const baseStart = catalogSrc.indexOf('export const BASE_CATALOG');
  const baseEnd = catalogSrc.indexOf('const BASE_KEYS =', baseStart);
  const baseKeys = new Set();
  if (baseStart >= 0 && baseEnd > baseStart) {
    for (const m of catalogSrc.slice(baseStart, baseEnd).matchAll(/id:\s*(\d+),\s*\r?\n\s*type:\s*'(movie|tv)'/g)) {
      baseKeys.add(`${m[2]}:${m[1]}`);
    }
  }
  baseKeys.add('tv:57911');

  const byKey = new Map();
  for (const entry of [...indian, ...movies, ...shows, ...existing]) {
    if (!entry || !entry.id) continue;
    const key = catalogKey(entry);
    if (baseKeys.has(key)) continue;
    if (!byKey.has(key)) {
      byKey.set(key, entry);
    } else {
      byKey.set(key, fillMissingMetadata(byKey.get(key), entry));
    }
  }

  const published = [];
  const held = [];
  for (const entry of byKey.values()) {
    const cleanEntry = {
      ...entry,
      poster: isValidProviderPoster(entry.poster) ? entry.poster : null,
      overview: entry.overview && isCleanEnglishOverview(entry.overview) && !isEncyclopedicOverview(entry.overview)
        ? entry.overview
        : '',
    };
    const failures = getIngestionGateFailures(cleanEntry);
    if (failures.length === 0) {
      published.push(cleanEntry);
    } else {
      held.push({ key: catalogKey(cleanEntry), title: cleanEntry.title, year: cleanEntry.year, type: cleanEntry.type, reasons: failures });
    }
  }

  published.sort((a, b) => {
    if (a.type !== b.type) return a.type.localeCompare(b.type);
    const byLanguage = (a.originalLanguage ?? '').localeCompare(b.originalLanguage ?? '');
    if (byLanguage !== 0) return byLanguage;
    return a.title.localeCompare(b.title);
  });

  await writeHeldUnenrichedReport(held);
  const nextSource = serializeExtraCatalog(published);
  await writeIfChanged(OUTPUT, nextSource, previousSource);
  console.log(`Wrote ${published.length} enriched catalogue entries (${held.length} held out in reports/unenriched-titles.json)`);
}

if (isMain(import.meta.url)) main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
