import {
  ALL_MEDIA_ITEMS,
  getLibrarySummary,
  getMediaItem,
  getTitleDetail,
  searchCatalogue,
} from '../src/data/catalog.ts';

const fmt = (it) => it ? {
  key: `${it.type}:${it.id}`,
  title: it.title,
  year: it.year,
  releaseDate: it.releaseDate,
  rating: it.rating,
  voteCount: it.voteCount,
  runtime: it.runtime,
  country: it.country,
  originalLanguage: it.originalLanguage,
  poster: it.posterPath,
  overview: (it.overview || '').slice(0, 80),
  genres: it.genres,
} : null;

console.log('summary', getLibrarySummary());
console.log('count', ALL_MEDIA_ITEMS.length);

for (const [type, id] of [['movie', 1860352], ['movie', 1860468], ['movie', 1841173], ['tv', 337058], ['tv', 4057], ['tv', 1396], ['tv', 101352], ['tv', 47], ['tv', 101352]]) {
  console.log('ITEM', JSON.stringify(fmt(getMediaItem(type, id))));
}

for (const q of ['Alan Jackson', 'Marcos', 'Chefs Ahoy', 'Jagun Jagun 2', 'Criminal Minds', 'Criminal Minds Evolution', 'Sketch 2024']) {
  const res = searchCatalogue(q, { limit: 6 });
  console.log('SEARCH', q, '=>', res.items.map((r) => `${r.type}:${r.id} ${r.title} ${r.year}`).join(' | '));
}

const cm = ALL_MEDIA_ITEMS.filter((i) => /criminal minds/i.test(i.title));
console.log('CRIMINAL', cm.map(fmt));

const bb = getTitleDetail('tv', 1396);
console.log('BB seasons', bb?.seasons.map((s) => ({ n: s.seasonNumber, eps: s.episodes.length, runtimes: [...new Set(s.episodes.map((e) => e.runtime))] })));
const pan = getTitleDetail('tv', 101352);
console.log('PANCHAYAT seasons', pan?.seasons.map((s) => ({ n: s.seasonNumber, eps: s.episodes.length, runtimes: [...new Set(s.episodes.map((e) => e.runtime))] })));
const chavo = getTitleDetail('tv', 47);
console.log('CHAVO seasons', chavo?.seasons.map((s) => ({ n: s.seasonNumber, name: s.name, eps: s.episodeCount })));

const noVotes = ALL_MEDIA_ITEMS.filter((i) => !(i.voteCount > 0));
console.log('noVotes', noVotes.length, noVotes.slice(0, 12).map((i) => `${i.title}=${i.rating}`));
const round = ALL_MEDIA_ITEMS.filter((i) => i.voteCount > 0 && (i.voteCount % 1000 === 0 || [100, 1000, 10000, 100000, 1000000].includes(i.voteCount)));
console.log('roundVotes', round.length, round.slice(0, 20).map((i) => `${i.title}=${i.voteCount}`));
