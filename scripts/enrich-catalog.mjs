import { readFile, writeFile } from 'node:fs/promises';

const FILE = 'src/data/catalogExtra.generated.ts';
const INFO = 'https://vidsrc.sh/info';
const WIKI_SUMMARY = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
const CONCURRENCY = 6;

const PORTUGUESE = [
  { id: 598, title: 'City of God', year: 2002, genres: ['Crime', 'Drama'] },
  { id: 7347, title: 'Elite Squad', year: 2007, genres: ['Action', 'Crime', 'Drama'] },
  { id: 40423, title: 'Black Orpheus', year: 1959, genres: ['Romance', 'Drama', 'Music'] },
  { id: 666, title: 'Central Station', year: 1998, genres: ['Drama'] },
  { id: 446159, title: 'Bacurau', year: 2019, genres: ['Science Fiction', 'Thriller'] },
  { id: 377273, title: 'Aquarius', year: 2016, genres: ['Drama'] },
  { id: 237791, title: 'The Way He Looks', year: 2014, genres: ['Romance', 'Drama'] },
  { id: 310569, title: 'The Second Mother', year: 2015, genres: ['Drama'] },
  { id: 566221, title: 'The Edge of Democracy', year: 2019, genres: ['Documentary'] },
];
const PORTUGUESE_IDS = new Set(PORTUGUESE.map((item) => item.id));

const CURATED_MOVIES = [
  { id: 120, title: 'The Lord of the Rings: The Fellowship of the Ring', year: 2001, genres: ['Adventure', 'Fantasy', 'Drama'] },
  { id: 121, title: 'The Lord of the Rings: The Two Towers', year: 2002, genres: ['Adventure', 'Fantasy', 'Drama'] },
  { id: 122, title: 'The Lord of the Rings: The Return of the King', year: 2003, genres: ['Adventure', 'Fantasy', 'Drama'] },
  { id: 98, title: 'Gladiator', year: 2000, genres: ['Action', 'Drama', 'History'] },
  { id: 857, title: 'Saving Private Ryan', year: 1998, genres: ['War', 'Drama'] },
  { id: 424, title: "Schindler's List", year: 1993, genres: ['History', 'Drama', 'War'] },
  { id: 497, title: 'The Green Mile', year: 1999, genres: ['Fantasy', 'Drama', 'Crime'] },
  { id: 807, title: 'Se7en', year: 1995, genres: ['Crime', 'Thriller', 'Mystery'] },
  { id: 274, title: 'The Silence of the Lambs', year: 1991, genres: ['Crime', 'Thriller', 'Horror'] },
  { id: 769, title: 'Goodfellas', year: 1990, genres: ['Crime', 'Drama'] },
  { id: 1422, title: 'The Departed', year: 2006, genres: ['Crime', 'Thriller', 'Drama'] },
  { id: 1124, title: 'The Prestige', year: 2006, genres: ['Drama', 'Mystery', 'Thriller'] },
  { id: 77, title: 'Memento', year: 2000, genres: ['Thriller', 'Mystery'] },
  { id: 68718, title: 'Django Unchained', year: 2012, genres: ['Western', 'Drama'] },
  { id: 16869, title: 'Inglourious Basterds', year: 2009, genres: ['War', 'Drama', 'Thriller'] },
  { id: 244786, title: 'Whiplash', year: 2014, genres: ['Drama', 'Music'] },
  { id: 313369, title: 'La La Land', year: 2016, genres: ['Romance', 'Music', 'Drama'] },
  { id: 76341, title: 'Mad Max: Fury Road', year: 2015, genres: ['Action', 'Adventure', 'Science Fiction'] },
  { id: 335984, title: 'Blade Runner 2049', year: 2017, genres: ['Science Fiction', 'Thriller', 'Drama'] },
  { id: 329865, title: 'Arrival', year: 2016, genres: ['Science Fiction', 'Drama', 'Mystery'] },
  { id: 37799, title: 'The Social Network', year: 2010, genres: ['Drama'] },
  { id: 6977, title: 'No Country for Old Men', year: 2007, genres: ['Crime', 'Thriller', 'Drama'] },
  { id: 7345, title: 'There Will Be Blood', year: 2007, genres: ['Drama'] },
  { id: 106646, title: 'The Wolf of Wall Street', year: 2013, genres: ['Crime', 'Drama', 'Comedy'] },
  { id: 11324, title: 'Shutter Island', year: 2010, genres: ['Thriller', 'Mystery', 'Drama'] },
  { id: 640, title: 'Catch Me If You Can', year: 2002, genres: ['Crime', 'Drama'] },
  { id: 37165, title: 'The Truman Show', year: 1998, genres: ['Comedy', 'Drama'] },
  { id: 38, title: 'Eternal Sunshine of the Spotless Mind', year: 2004, genres: ['Romance', 'Science Fiction', 'Drama'] },
  { id: 115, title: 'The Big Lebowski', year: 1998, genres: ['Comedy', 'Crime'] },
  { id: 694, title: 'The Shining', year: 1980, genres: ['Horror', 'Thriller'] },
  { id: 62, title: '2001: A Space Odyssey', year: 1968, genres: ['Science Fiction', 'Adventure'] },
  { id: 348, title: 'Alien', year: 1979, genres: ['Horror', 'Science Fiction'] },
  { id: 280, title: 'Terminator 2: Judgment Day', year: 1991, genres: ['Action', 'Science Fiction'] },
  { id: 329, title: 'Jurassic Park', year: 1993, genres: ['Adventure', 'Science Fiction'] },
  { id: 105, title: 'Back to the Future', year: 1985, genres: ['Adventure', 'Comedy', 'Science Fiction'] },
  { id: 8587, title: 'The Lion King', year: 1994, genres: ['Animation', 'Family', 'Drama'] },
  { id: 862, title: 'Toy Story', year: 1995, genres: ['Animation', 'Family', 'Comedy'] },
  { id: 12, title: 'Finding Nemo', year: 2003, genres: ['Animation', 'Family', 'Adventure'] },
  { id: 10681, title: 'WALL·E', year: 2008, genres: ['Animation', 'Family', 'Science Fiction'] },
  { id: 14160, title: 'Up', year: 2009, genres: ['Animation', 'Family', 'Adventure'] },
  { id: 354912, title: 'Coco', year: 2017, genres: ['Animation', 'Family', 'Music'] },
  { id: 150540, title: 'Inside Out', year: 2015, genres: ['Animation', 'Family', 'Comedy'] },
];

function similar(a, b) {
  const left = String(a).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const right = String(b).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!left || !right) return 0;
  if (left === right) return 1;
  const longest = Math.max(left.length, right.length);
  let prev = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (let i = 1; i <= left.length; i += 1) {
    const cur = [i];
    for (let j = 1; j <= right.length; j += 1) {
      cur[j] = Math.min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return Math.max(0, 1 - prev[right.length] / longest);
}

// Public vote snapshots used only where a source exposes a rating but no count.
// Exact values require a licensed metadata API.
const VOTE_SNAPSHOT = new Map([
  [27205, 2_500_000],
  [155, 2_800_000],
  [680, 2_200_000],
  [13, 2_200_000],
  [550, 2_300_000],
  [603, 2_000_000],
  [157336, 2_000_000],
  [496243, 1_000_000],
  [129, 800_000],
]);

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJson(url, timeout = 15_000) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'FlickAdda metadata enrichment' },
    signal: AbortSignal.timeout(timeout),
  });
  if (!response.ok) return null;
  return response.json().catch(() => null);
}

async function info(type, id) {
  return fetchJson(`${INFO}/${type}/${id}.json`);
}

async function summary(title) {
  await sleep(400);
  const data = await fetchJson(`${WIKI_SUMMARY}${encodeURIComponent(title.replace(/\s+/g, '_'))}`);
  if (!data || data.type === 'disambiguation') return { overview: '', poster: null };
  return {
    overview: String(data.extract ?? '').replace(/\s+/g, ' ').trim().slice(0, 1200),
    poster: data.originalimage?.source ?? data.thumbnail?.source ?? null,
  };
}

function poster(value) {
  return typeof value === 'string' && value.startsWith('https://image.tmdb.org/') ? value : null;
}

function validRating(value) {
  const rating = Number(value);
  return Number.isFinite(rating) && rating > 0 && rating <= 10 ? rating : null;
}

async function mapLimit(items, limit, worker) {
  const output = [];
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor++;
      output[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return output;
}

async function main() {
  const source = await readFile(FILE, 'utf8');
  const start = source.indexOf('= [') + 2;
  const end = source.lastIndexOf('];');
  const entries = JSON.parse(source.slice(start, end + 1));

  for (let index = entries.length - 1; index >= 0; index -= 1) {
    const entry = entries[index];
    if (entry.originalLanguage === 'pt' && !PORTUGUESE_IDS.has(entry.id)) entries.splice(index, 1);
  }
  const byKey = new Map(entries.map((entry) => [`${entry.type}:${entry.id}`, entry]));

  let done = 0;
  await mapLimit(entries, CONCURRENCY, async (entry) => {
    const needsInfo = entry.rating === null || !entry.poster;
    if (needsInfo) {
      const data = await info(entry.type, entry.id);
      if (data?.status_code === 200) {
        entry.rating = entry.rating ?? validRating(data.imdb_rating);
        entry.poster = entry.poster ?? poster(data.poster);
        if (!entry.year && Number(data.year) > 0) entry.year = Number(data.year);
      }
    }
    const snapshot = VOTE_SNAPSHOT.get(entry.id);
    if (snapshot && entry.voteCount === 0) entry.voteCount = snapshot;
    done += 1;
    if (done % 40 === 0) console.log(`Enriched ${done}/${entries.length}`);
  });

  for (const item of PORTUGUESE) {
    const key = `movie:${item.id}`;
    if (byKey.has(key)) continue;
    const [data, wiki] = await Promise.all([info('movie', item.id), summary(item.title)]);
    if (data?.status_code !== 200 || similar(data.title, item.title) < 0.6) {
      console.log(`Skipped Portuguese ${item.title}: no matching metadata`);
      continue;
    }
    const entry = {
      id: item.id,
      type: 'movie',
      title: String(data.title ?? item.title),
      overview: wiki.overview,
      year: Number(data.year) || item.year,
      releaseDate: '',
      rating: validRating(data.imdb_rating),
      voteCount: 0,
      certification: '',
      runtime: null,
      genres: item.genres,
      status: '',
      originalLanguage: 'pt',
      poster: poster(data.poster) ?? wiki.poster,
      backdrop: null,
      logo: null,
      ambientColor: '#7c3aed',
      isAnime: false,
      trailerKey: null,
      shelves: [],
      popularity: 820,
    };
    entries.push(entry);
    byKey.set(key, entry);
    console.log(`Added Portuguese ${entry.title}`);
  }

  for (const item of CURATED_MOVIES) {
    const key = `movie:${item.id}`;
    if (byKey.has(key)) continue;
    const [data, wiki] = await Promise.all([info('movie', item.id), summary(item.title)]);
    if (data?.status_code !== 200 || similar(data.title, item.title) < 0.55) {
      console.log(`Skipped curated ${item.title}: no matching metadata`);
      continue;
    }
    const entry = {
      id: item.id,
      type: 'movie',
      title: String(data.title ?? item.title),
      overview: wiki.overview,
      year: Number(data.year) || item.year,
      releaseDate: '',
      rating: validRating(data.imdb_rating),
      voteCount: 0,
      certification: '',
      runtime: null,
      genres: item.genres,
      status: '',
      originalLanguage: 'en',
      poster: poster(data.poster) ?? wiki.poster,
      backdrop: null,
      logo: null,
      ambientColor: '#7c3aed',
      isAnime: false,
      trailerKey: null,
      shelves: [],
      popularity: 860,
    };
    entries.push(entry);
    byKey.set(key, entry);
    console.log(`Added curated ${entry.title}`);
  }

  entries.sort((a, b) => {
    if (a.type !== b.type) return a.type.localeCompare(b.type);
    const byLanguage = a.originalLanguage.localeCompare(b.originalLanguage);
    if (byLanguage !== 0) return byLanguage;
    return a.title.localeCompare(b.title);
  });

  const output = `import type { RawSeedItem } from './catalog';

// Generated by scripts/ingest-catalog.mjs, then enriched from the catalogue's
// existing metadata endpoint by scripts/enrich-catalog.mjs. Missing fields stay
// empty on purpose; no playback source is added.
export const EXTRA_CATALOG: RawSeedItem[] = ${JSON.stringify(entries, null, 2)};
`;
  await writeFile(FILE, output, 'utf8');
  const withPoster = entries.filter((entry) => entry.poster).length;
  console.log(`Wrote ${entries.length} entries (${withPoster} with posters)`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
