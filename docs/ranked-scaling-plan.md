# Ranked indexes — design anchors

Status: implementation in progress. This file records the decisions the code
relies on so they are not re-litigated in later sessions.

## Why indexes

The catalogue has 118,177 provider IDs (97,124 movies + 21,053 shows) but only
391 curated records. Lists must never ship the full catalogue to the browser,
and the app must not sort/filter 118k rows per request. Ranked lists are built
offline into compact JSON indexes, then served 20 per page with server-side
filters.

## Data flow

```
provider IDs (movie.txt/tv.txt) ─┐
curated catalogue (391) ─────────┼─> scripts/build-ranked-indexes.mjs
provider latest feeds ───────────┤        │ TMDB detail per ID (vote_count,
TMDB popular/top-rated/day lists ┘        │ popularity, rating, poster, genres,
                                          │ language, country, runtime)
                                          v
                     src/data/ranked/{popular,top-rated,trending,latest}-{movie,tv}.json
                                          │
                    src/lib/rankedIndexes.server.ts (TTL + mtime cache)
                                          │
                    /api/list (20/page, ETag) + CategoryPage + home rails
```

## Scan modes

- Default: bounded. Curated 391 + provider "latest" feeds (movies/tvshows,
  3 pages each) + TMDB popular / top_rated / trending day lists (5 pages each).
  At most a few thousand TMDB detail calls. Safe for a sandbox.
- `--full-scan`: every provider index ID. Production cron only; never run in a
  sandbox (≈118k detail calls).
- `--limit N`: hard cap for a smoke run.
- Resumable JSONL cache at `temp/ranked/tmdb-cache.jsonl`; each resolved title is
  a line, so an interrupted run resumes instead of re-fetching.
- Dead IDs: excluded when a local provider cache row says the ID is unavailable
  (`http !== 200` or `unavailable === true`).

## Quality gate (all lists)

Card must have: poster, rating > 0, vote_count >= 1, title, year, at least one
genre, language, country, and (movie) runtime or (show) season/episode data.
Rejected: `adult === true`, anime-classified (Japanese original language +
Animation genre), dead IDs, and records with no usable metadata.

## Ranking

- Popular: `popularity * log10(10 + voteCount)`.
- Top Rated: Bayesian weighted rating
  `(v/(v+m))*R + (m/(v+m))*C`, with `C = 7.0`, `m = 500` movies and `200` shows.
  Eligibility: movies `vote_count >= 500`, shows `vote_count >= 200`.
- Trending: today's popularity minus the previous daily snapshot, normalised;
  until two snapshots exist the index records `basis: "popularity"` and the UI
  labels the rail "Today's popularity" rather than claiming a trend.
- Latest: release/first-air date descending.

Each list keeps the top 1,000 eligible titles.

## Card shape (compact, no overview)

`id, type, title, year, rating, voteCount, posterPath, genres, language,
country, runtime, releaseDate, popularity, rankScore`.

Curated records win on `type:id` when the titles agree: the card is replaced by
the curated `MediaItem` fields (never a different title), so the grid card and
the detail page show identical rating/votes/poster/year. A curated title with a
mismatched name does not override the index card.

## API

`GET /api/list?type=movie|tv&sort=popular|top-rated|trending|latest&page=N&genre=&language=&country=&decade=&rating=`

- 20 per page, server-side filters; unknown params are ignored, invalid values
  are dropped rather than 500ing.
- 1930s and every other catalogue decade are supported (year range check).
- `ETag` + `If-None-Match` -> 304; `Cache-Control: public, s-maxage=300,
  stale-while-revalidate=600`.
- Missing index file -> 503 JSON, never a silent empty list.
- Response carries precomputed facet counts, never the full list.

## Loader

`src/lib/rankedIndexes.server.ts` reads once per file, caches by mtime with a
5-minute TTL, and is server-only. `RANKED_INDEX_DIR` may point at a fixture
directory for tests; production always uses `src/data/ranked`.

`next.config.ts` includes the ranked JSON in `outputFileTracingIncludes` so the
standalone build ships the data.

## Scope

Movies and Web Series only. No Anime/Kids section, rail, label or copy; anime
titles are excluded from general rails by the quality gate.

## Candidates must be provider-backed

Every card links to a detail page, and that page only renders when the provider
has a record for the ID. Bounded mode therefore intersects the TMDB discovery
lists and the provider "latest" feeds with the local ID index
(`src/data/provider-index/*.txt`, a local file read). Curated records are
provider-backed already and are always kept. Known-dead IDs from the local
provider caches are dropped before any TMDB call.

## Current state (2026-12-13)

- Builder, loader, `/api/list`, catalogue wiring and home rails are implemented.
- `src/data/ranked/*.json` is **not** generated in this workspace:
  `TMDB_API_KEY` is absent from the environment and `.env.local` (only
  `GOOGLE_CLIENT_ID` is set), and TMDB answers 401 without it. The builder
  aborts with a one-line message rather than emitting fake vote counts.
- Until the indexes exist: home rails fall back to the curated shelves,
  `?sort=popular|trending|top` falls back to the curated pool, and
  `/api/list` returns 503. Nothing renders an empty or mislabelled list.
- Local verification used `temp/ranked-fixture/` (1,000 synthetic-vote cards
  built from provider-verified titles) via `RANKED_INDEX_DIR`; that fixture is
  gitignored and never shipped.

### Production cron

```
node scripts/build-ranked-indexes.mjs --full-scan   # or npm run ranked:build:full
```

Runs nightly. Writes `src/data/ranked/*.json` and appends one popularity
snapshot per day to `temp/ranked/trending-snapshots.json` (7 kept). The second
run onward produces real trending deltas; the first run's trending rail is
labelled as current popularity.

