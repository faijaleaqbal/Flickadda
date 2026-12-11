import { readFile, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { TMDB_IDENTITIES } from '../src/data/tmdbIdentities.generated.ts';

const OUTPUT = 'src/data/catalogExtra.generated.ts';
const EPISODES_OUTPUT = 'src/data/breakingBadEpisodes.generated.ts';
const INDIAN_SNAPSHOT = 'scripts/data/indian-films.wikidata.json';
const WIKI_API = 'https://en.wikipedia.org/w/api.php';
const WIKI_SUMMARY = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
const TVMAZE = 'https://api.tvmaze.com';
const WIKI_CACHE_PATH = path.join(os.tmpdir(), 'flickadda-wiki-cache.json');
const WIKI_DELAY_MS = 450;
const CONCURRENCY = 1;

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
];

const ANIME_MOVIES = [
  { id: 129, title: 'Spirited Away', year: 2001 },
  { id: 372058, title: 'Your Name', year: 2016 },
  { id: 149, title: 'Akira', year: 1988 },
  { id: 128, title: 'Princess Mononoke', year: 1997 },
  { id: 4935, title: 'Howl\u2019s Moving Castle', year: 2004 },
  { id: 8392, title: 'My Neighbor Totoro', year: 1988 },
  { id: 12477, title: 'Grave of the Fireflies', year: 1988 },
  { id: 635302, title: 'Demon Slayer: Mugen Train', year: 2020 },
  { id: 508883, title: 'The Boy and the Heron', year: 2023 },
  { id: 916224, title: 'Suzume', year: 2022 },
  { id: 568160, title: 'Weathering with You', year: 2019 },
  { id: 9323, title: 'Ghost in the Shell', year: 1995 },
  { id: 10494, title: 'Perfect Blue', year: 1997 },
  { id: 4977, title: 'Paprika', year: 2006 },
  { id: 110420, title: 'Wolf Children', year: 2012 },
  { id: 14069, title: 'The Girl Who Leapt Through Time', year: 2006 },
  { id: 81, title: 'Nausica\u00e4 of the Valley of the Wind', year: 1984 },
  { id: 10515, title: 'Castle in the Sky', year: 1986 },
  { id: 16859, title: 'Kiki\u2019s Delivery Service', year: 1989 },
  { id: 12429, title: 'Ponyo', year: 2008 },
  { id: 149870, title: 'The Wind Rises', year: 2013 },
  { id: 37797, title: 'Whisper of the Heart', year: 1995 },
  { id: 149871, title: 'The Tale of the Princess Kaguya', year: 2013 },
  { id: 33320, title: 'Millennium Actress', year: 2001 },
  { id: 13398, title: 'Tokyo Godfathers', year: 2003 },
  { id: 71883, title: 'Redline', year: 2009 },
  { id: 378064, title: 'A Silent Voice', year: 2016 },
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
  { id: 456, title: 'The Simpsons' },
  { id: 1434, title: 'Family Guy' },
  { id: 2190, title: 'South Park' },
  { id: 60625, title: 'Rick and Morty' },
  { id: 48891, title: 'Brooklyn Nine-Nine' },
  { id: 8592, title: 'Parks and Recreation' },
  { id: 1100, title: 'How I Met Your Mother' },
  { id: 1418, title: 'The Big Bang Theory' },
  { id: 1421, title: 'Modern Family' },
  { id: 1416, title: 'Grey\u2019s Anatomy' },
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
];

const ANIME_SHOWS = [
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

let wikiCache = {};
try {
  wikiCache = JSON.parse(await readFile(WIKI_CACHE_PATH, 'utf8'));
} catch {
  wikiCache = {};
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function saveWikiCache() {
  await writeFile(WIKI_CACHE_PATH, JSON.stringify(wikiCache, null, 2));
}

function normalizeTitle(value) {
  return String(value)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[’']/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function similarity(a, b) {
  const left = normalizeTitle(a);
  const right = normalizeTitle(b);
  if (!left || !right) return 0;
  if (left === right) return 1;
  const longest = Math.max(left.length, right.length);
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= right.length; j += 1) {
      current[j] = Math.min(
        current[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1)
      );
    }
    previous = current;
  }
  return Math.max(0, 1 - previous[right.length] / longest);
}

function stripHtml(value) {
  if (!value) return '';
  return String(value)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanGenre(label) {
  return String(label)
    .replace(/\s+film$/i, '')
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

async function fetchJson(url, timeout = 20_000) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': 'FlickAdda catalogue ingestion (metadata only)',
      },
      signal: AbortSignal.timeout(timeout),
    });
    if (response.status === 429 || response.status === 503) {
      await sleep(4_000 + attempt * 4_000);
      continue;
    }
    if (!response.ok) return null;
    return response.json().catch(() => null);
  }
  return null;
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

async function summaryFor(title) {
  await sleep(WIKI_DELAY_MS);
  const data = await fetchJson(WIKI_SUMMARY + encodeURIComponent(title.replace(/\s+/g, '_')));
  if (!data) return null;
  if (data.type === 'disambiguation' || !data.extract || data.extract.length < 60) return null;
  return data;
}

async function searchWikipedia(title, year) {
  await sleep(WIKI_DELAY_MS);
  const term = `${title} ${year ?? ''} film`.trim();
  const url = `${WIKI_API}?action=query&list=search&format=json&srlimit=5&srsearch=${encodeURIComponent(term)}`;
  const data = await fetchJson(url);
  const results = data?.query?.search ?? [];
  let best = null;
  for (const result of results) {
    const score = similarity(result.title.replace(/\s*\(.*?\)\s*/g, ''), title);
    if (score >= 0.45 && (!best || score > best.score)) best = { title: result.title, score };
  }
  return best?.title ?? null;
}

async function wikiMetadata(title, year) {
  const cacheKey = `${normalizeTitle(title)}|${year ?? ''}`;
  if (wikiCache[cacheKey]) return wikiCache[cacheKey];

  let summary = await summaryFor(title);
  if (!summary) {
    const page = await searchWikipedia(title, year);
    if (page) summary = await summaryFor(page);
  }
  if (!summary) return { overview: '', poster: null };
  const result = {
    overview: stripHtml(summary.extract ?? '').slice(0, 1200),
    poster: summary.originalimage?.source ?? summary.thumbnail?.source ?? null,
  };
  if (result.overview || result.poster) {
    wikiCache[cacheKey] = result;
    await saveWikiCache();
  }
  return result;
}

async function tvmazeShow(config) {
  const official = TMDB_IDENTITIES[`tv:${config.id}`];
  if (!official || !official.titles.some(title => normalizeTitle(title) === normalizeTitle(config.title))) return null;
  const imdbId = config.imdbId ?? official.imdbId;
  if (imdbId) {
    const show = await fetchJson(`${TVMAZE}/lookup/shows?imdb=${imdbId}`);
    return show?.externals?.imdb === imdbId ? show : null;
  }
  const year = config.year ?? official.year;
  if (!year) return null;
  const data = await fetchJson(`${TVMAZE}/search/shows?q=${encodeURIComponent(config.title)}`);
  if (!Array.isArray(data)) return null;
  const matches = data.map(entry => entry?.show).filter(show => show &&
    Number(show.premiered?.slice(0, 4)) === year &&
    official.titles.some(title => normalizeTitle(title) === normalizeTitle(show.name)));
  return matches.length === 1 ? matches[0] : null;
}

function showEntry(show, config) {
  const year = Number(String(show.premiered ?? '').slice(0, 4)) || 0;
  return {
    id: config.id,
    type: 'tv',
    title: config.title,
    imdbId: show.externals?.imdb ?? undefined,
    overview: stripHtml(show.summary ?? '').slice(0, 1200),
    year,
    releaseDate: show.premiered ? String(show.premiered).slice(0, 10) : '',
    rating: Number(show.rating?.average) > 0 ? Number(show.rating.average) : null,
    voteCount: 0,
    certification: '',
    runtime: Number(show.runtime) > 0 ? Number(show.runtime) : null,
    genres: Array.isArray(show.genres) ? show.genres.slice(0, 5) : [],
    status: show.status ?? '',
    originalLanguage: LANGUAGE_CODES.get(show.language) ?? (config.isAnime ? 'ja' : ''),
    poster: show.image?.original ?? show.image?.medium ?? null,
    backdrop: null,
    logo: null,
    ambientColor: '#7c3aed',
    isAnime: Boolean(config.isAnime || show.genres?.includes('Anime')),
    trailerKey: null,
    shelves: [],
    popularity: config.popularity,
    numberOfSeasons: undefined,
    numberOfEpisodes: undefined,
  };
}

function movieEntry(metadata, config) {
  return {
    id: config.id,
    type: 'movie',
    title: config.title,
    overview: metadata.overview,
    year: config.year,
    releaseDate: config.releaseDate ?? '',
    rating: null,
    voteCount: 0,
    certification: '',
    runtime: config.runtime ?? null,
    genres: config.genres ?? (config.isAnime ? ['Animation'] : []),
    status: '',
    originalLanguage: config.originalLanguage ?? (config.isAnime ? 'ja' : 'en'),
    poster: metadata.poster,
    backdrop: null,
    logo: null,
    ambientColor: '#7c3aed',
    isAnime: Boolean(config.isAnime),
    trailerKey: null,
    shelves: [],
    popularity: config.popularity,
    numberOfSeasons: undefined,
    numberOfEpisodes: undefined,
  };
}

async function buildIndianEntries() {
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

  let done = 0;
  const entries = await mapLimit(rows, CONCURRENCY, async (row) => {
    const metadata = await wikiMetadata(row.title, String(row.release ?? '').slice(0, 4));
    done += 1;
    if (done % 20 === 0) console.log(`Wikipedia Indian films ${done}/${rows.length}`);
    return movieEntry(metadata, {
      id: row.tmdb,
      title: row.title,
      year: Number(String(row.release ?? '').slice(0, 4)) || 0,
      releaseDate: row.release || '',
      runtime: null,
      genres: row.genres
        ? [...new Set(row.genres.split('|').filter(Boolean).map(cleanGenre))].slice(0, 4)
        : [],
      originalLanguage: row.originalLanguage,
      popularity: 500 + row.sitelinks,
    });
  });
  return entries;
}

async function buildMovieEntries() {
  const configs = [
    ...EXTRA_MOVIES.map((row) => ({ ...row, popularity: 760 })),
    ...ANIME_MOVIES.map((row) => ({ ...row, isAnime: true, originalLanguage: 'ja', popularity: 830 })),
  ];
  let done = 0;
  const entries = await mapLimit(configs, CONCURRENCY, async (config) => {
    const metadata = await wikiMetadata(config.title, config.year);
    done += 1;
    if (done % 10 === 0) console.log(`Wikipedia movies ${done}/${configs.length}`);
    return movieEntry(metadata, config);
  });
  return entries;
}

async function buildShowEntries() {
  const configs = [
    ...GENERAL_SHOWS.map((row) => ({ ...row, popularity: 800 })),
    ...ANIME_SHOWS.map((row) => ({ ...row, isAnime: true, popularity: 830 })),
  ];
  let done = 0;
  const entries = await mapLimit(configs, 1, async (config) => {
    const show = await tvmazeShow(config);
    done += 1;
    if (done % 10 === 0) console.log(`TVmaze shows ${done}/${configs.length}`);
    await new Promise((resolve) => setTimeout(resolve, 350));
    if (!show) return null;
    return showEntry(show, config);
  });
  return entries.filter(Boolean);
}

async function buildBreakingBadEpisodes() {
  const show = await tvmazeShow({ id: 1396, title: 'Breaking Bad' });
  if (!show) throw new Error('TVmaze did not return Breaking Bad');
  const episodes = await fetchJson(`${TVMAZE}/shows/${show.id}/episodes`);
  if (!Array.isArray(episodes)) throw new Error('TVmaze episodes unavailable');

  const seasons = new Map();
  for (const episode of episodes) {
    if (!Number.isInteger(episode.season) || !Number.isInteger(episode.number)) continue;
    if (!seasons.has(episode.season)) seasons.set(episode.season, []);
    seasons.get(episode.season).push({
      id: episode.id,
      seasonNumber: episode.season,
      episodeNumber: episode.number,
      name: episode.name || '',
      overview: stripHtml(episode.summary ?? ''),
      airDate: episode.airdate ?? '',
      runtime: Number.isFinite(Number(episode.runtime)) ? Number(episode.runtime) : null,
      stillPath: episode.image?.original ?? episode.image?.medium ?? null,
    });
  }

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
export const BREAKING_BAD_SEASONS: SeasonData[] = ${JSON.stringify(seasonData, null, 2)};
`;
  await writeFile(EPISODES_OUTPUT, source, 'utf8');
  console.log(`Wrote ${episodes.length} real Breaking Bad episodes`);
}

async function main() {
  await buildBreakingBadEpisodes();
  const [indian, movies, shows] = await Promise.all([
    buildIndianEntries(),
    buildMovieEntries(),
    buildShowEntries(),
  ]);

  const byKey = new Map();
  for (const entry of [...indian, ...movies, ...shows]) {
    if (!entry || !entry.id) continue;
    const key = `${entry.type}:${entry.id}`;
    if (!byKey.has(key)) byKey.set(key, entry);
  }
  const unique = [...byKey.values()].sort((a, b) => {
    if (a.type !== b.type) return a.type.localeCompare(b.type);
    const byLanguage = a.originalLanguage.localeCompare(b.originalLanguage);
    if (byLanguage !== 0) return byLanguage;
    return a.title.localeCompare(b.title);
  });

  const source = `import type { RawSeedItem } from './catalog';

// Generated by scripts/ingest-catalog.mjs from Wikidata, Wikipedia and TVmaze
// metadata. Missing fields stay empty on purpose; no playback source is added.
export const EXTRA_CATALOG: RawSeedItem[] = ${JSON.stringify(unique, null, 2)};
`;
  await writeFile(OUTPUT, source, 'utf8');
  console.log(`Wrote ${unique.length} catalogue entries to ${OUTPUT}`);
  const counts = unique.reduce((acc, entry) => {
    const key = `${entry.type}:${entry.originalLanguage || 'unknown'}`;
    acc[key] = (acc[key] ?? 0) + 1;
    return acc;
  }, {});
  console.log(counts);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
