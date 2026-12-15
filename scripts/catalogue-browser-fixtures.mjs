// Preloaded into the local Next.js process for catalogue browser smoke tests.
const request = globalThis.fetch;
const season = (number, count) => ({ season: number, episodes: count, first_episode: 1, last_episode: count });
const movie = (id, title, year, imdb) => ({
  status_code: 200, type: 'movie', tmdb_id: id, title, year, imdb_id: imdb,
});
const series = (id, title, year, imdb, seasons) => ({
  ...movie(id, title, year, imdb), type: 'tv', seasons,
});

const dune = movie(693134, 'Dune: Part Two', 2024, 'tt15239678');
const dune2021 = movie(438631, 'Dune', 2021, 'tt1160419');
const duneSameIdTv = series(438631, 'Dune TV Fixture', 2021, 'tt9999999', [season(1, 2)]);
const migration = movie(940551, 'Migration', 2023, 'tt6495056');
const suzume = movie(916224, 'Suzume no Tojimari', 2022, 'tt16428256');
const loki = series(84958, 'Loki', 2021, 'tt9140554', [season(1, 6), season(2, 6)]);
const svu = series(2734, 'Law & Order: Special Victims Unit', 1999, 'tt0203259', [season(1, 22), season(2, 21)]);
const byMediaId = new Map([dune, dune2021, duneSameIdTv, migration, suzume, loki, svu,
  movie(1007757, 'A different story', 2026, 'tt1234567'),
  movie(157336, 'Interstellar', 2014, 'tt0816692'),
  movie(1233413, 'Sinners', 2025, 'tt31193180'),
  movie(20453, '3 Idiots', 2009, 'tt1187043'),
  series(1396, 'Breaking Bad', 2008, 'tt0903747', [season(1, 7), season(5, 16)]),
  series(37854, 'One Piece', 1999, 'tt0388629', [season(1, 61)])]
  .map(item => [`${item.type}:${item.tmdb_id}`, item]));
const byImdb = new Map([dune, migration, suzume, loki, svu]
  .map(item => [`${item.type}:${item.imdb_id}`, item]));
let watchLookupFailed = false;

globalThis.fetch = (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (url.hostname === 'vidsrc.sh') {
    const info = /^\/info\/(movie|tv)\/(\w+)\.json$/.exec(url.pathname);
    if (info) {
      const key = `${info[1]}:${info[2]}`;
      if (key === 'movie:98765003') {
        if (!watchLookupFailed) {
          watchLookupFailed = true;
          return Promise.resolve(new Response(null, { status: 503 }));
        }
        return Promise.resolve(Response.json(movie(98765003, 'Recovering Title', 2025, 'tt98765003')));
      }
      const item = byMediaId.get(key) ?? byImdb.get(key);
      return Promise.resolve(item ? Response.json(item) : Response.json({ status_code: 404 }, { status: 404 }));
    }
    if (/^\/movies\/latest\/page-\d+\.json$/.test(url.pathname)) {
      return Promise.resolve(Response.json({ pages: 2, result: [
        { ...suzume, title: 'Migration' }, suzume, migration, dune,
      ] }));
    }
    if (/^\/tvshows\/latest\/page-\d+\.json$/.test(url.pathname)) {
      return Promise.resolve(Response.json({ pages: 1, result: [loki, svu] }));
    }
    if (url.pathname === '/ids/movie_tmdb.txt') return Promise.resolve(new Response('693134\n916224\n940551\n'));
    if (url.pathname === '/ids/tv_tmdb.txt') return Promise.resolve(new Response('84958\n2734\n'));
  }
  if (url.hostname === 'v3-cinemeta.strem.io') {
    const query = /\/search=(.+)\.json$/.exec(url.pathname);
    const name = query ? decodeURIComponent(query[1]).toLowerCase() : '';
    if (!query) return Promise.resolve(Response.json({}));
    const kind = url.pathname.includes('/series/') ? 'series' : 'movie';
    const metas = [
      { id: suzume.imdb_id, type: 'movie', name: 'Suzume', releaseInfo: '2022', moviedb_id: 916224 },
      { id: loki.imdb_id, type: 'series', name: 'Loki', releaseInfo: '2021', moviedb_id: 84958 },
    ].filter(meta => meta.type === kind && meta.name.toLowerCase().includes(name));
    return Promise.resolve(Response.json({ metas }));
  }
  if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return request(input, init);
  return Promise.resolve(new Response(null, { status: 404 }));
};
