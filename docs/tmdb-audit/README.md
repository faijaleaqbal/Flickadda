# MovieDekho TMDB identity audit

Audited on 11 December 2026 IST against `origin/main` at `6303ab6a9c5a60c15a078756373f16b6a2955c76`. The branch fixes 83 distinct typed mappings. The correction count includes the 1990 Chibi Maruko-chan, whose metadata is confirmed and whose VidSrc info endpoint returned unavailable.

- [Full row-by-row inventory and evidence (CSV gzip)](inventory.csv.gz)
- [Unresolved rows with titles (CSV)](unresolved-titled.csv)
- [Raw and unique coverage by source (JSON)](coverage.json)
- [Manual identity decisions and evidence (JSON)](reviewed.json)

## Coverage

Raw counts include repeated appearances and references. Unique counts use the media type and numeric TMDB ID together. Verified unique counts use the destination key after a correction. The grouped rows overlap with their source breakdown and must be read independently. A verified title includes `matched`, `corrected` and `source unavailable` statuses.

| Source | Raw rows | Unique input keys | Verified rows | Verified unique keys |
| --- | ---: | ---: | ---: | ---: |
| **Bundled catalogue and static references** | **760** | **428** | **737 (96.97%)** | **413** |
| `catalog.ts` base and explicit Home references | 276 | 156 | 257 | 145 |
| `catalogExtra.generated.ts` | 275 | 275 | 272 | 272 |
| Hero slides | 6 | 6 | 6 | 6 |
| Kids allowlist and blocklist | 22 | 22 | 21 | 21 |
| Detail and SVU episode references | 119 | 84 | 119 | 84 |
| Breaking Bad episode references | 62 | 1 | 62 | 1 |
| **Catalogue generation inputs** | **233** | **228** | **230 (98.71%)** | **225** |
| Curated Wiki and TVmaze seed inputs | 105 | 105 | 105 | 105 |
| Checked-in Wikidata film snapshot | 128 | 123 | 125 | 120 |
| **Saved provider indexes** | **118,022** | **118,022** | **0** | **0** |
| Movie ID snapshot | 97,003 | 97,003 | 0 | 0 |
| TV ID snapshot | 21,019 | 21,019 | 0 | 0 |
| **Live provider indexes** | **118,091** | **118,091** | **0** | **0** |
| VidSrc movie ID export | 97,050 | 97,050 | 0 | 0 |
| VidSrc TV ID export | 21,041 | 21,041 | 0 | 0 |
| **All pages of the live Latest feeds** | **500** | **481** | **477 (95.40%)** | **477** |
| Movies Latest, 5 pages | 250 | 243 | 241 | 241 |
| TV Latest, 5 pages | 250 | 238 | 236 | 236 |
| **Live search capture, 9 queries** | **113** | **36** | **36 (31.86%)** | **36** |
| **Total** | **237,719** | **118,220** | **1,480** | **916** |

All 236,113 saved and live index rows were checked against the TMDB movie and TV exports, including the adult partitions. The files provide no provider title, year or IMDb pair, so their identity coverage is zero. All 118,022 saved rows and 118,090 of 118,091 live rows were present in the correct typed export. The remaining movie ID, 1874449, had an official detail page but was absent from the dated export. VidSrc documents individual info endpoints and separate IMDb and TMDB ID lists. Verifying the title each index item resolves to requires a paired upstream metadata snapshot or individual lookups across the index. The Latest snapshot covered all pages returned by both endpoints. The search surface is query-driven, so the CSV records the nine named queries and all candidates consumed by the search adapter for those queries. [VidSrc API documentation](https://vidsrc.sh/vidsrc/docs)

## Evidence and unresolved records

The audit used TMDB's 10 December 2026 daily exports, cached official TMDB detail and search records, IMDb title basics and reviewed aliases. A typed ID in an export confirms membership. Title identity required authoritative title and year evidence or an IMDb cross-reference. The CSV keeps the official metadata at the old ID and the verified destination in separate columns. The per-title runtime guard uses the same cached official identity snapshot and approved aliases. [TMDB daily ID exports](https://developer.themoviedb.org/docs/daily-id-exports) · [TMDB external ID lookup](https://developer.themoviedb.org/docs/finding-data) · [IMDb dataset fields](https://developer.imdb.com/non-commercial-datasets/)

There are 126 unresolved title-bearing rows, including 23 static references, 3 generation-input rows, 23 Latest rows and 77 Cinemeta candidates without a usable typed VidSrc ID. The full inventory also contains 236,113 title-less index rows. Repeat appearances can contribute multiple rows. The Latest capture includes seven incompatible movie rows at 846779, the official ID for The Sacred Spirit. The guard rejects those conflicts. The CSV records their distinct source IMDb IDs and no replacement. [The Sacred Spirit on TMDB](https://www.themoviedb.org/movie/846779)

The Hansel & Gretel's Halloween listing remains unresolved. The same-name candidate describes a different horror premise, so the listing was removed from the Kids allowlist. Chibi Maruko-chan stays in the Kids catalogue under 57775 and shows Source unavailable when metadata cannot establish a stream source. [Hansel & Gretel's Halloween candidate on TMDB](https://www.themoviedb.org/movie/1741617) · [Chibi Maruko-chan on TMDB](https://www.themoviedb.org/tv/57775) · [VidSrc info for 57775](https://vidsrc.sh/info/tv/57775.json)

Historical URL compatibility uses the old slug or a recorded title where it establishes identity. The two One Piece editions require a year to disambiguate a saved title. ID-only resume records that collide with a correction stay saved with the resume link disabled. Both the legacy and corrected typed IDs remain independently addressable for their genuine titles. The app checks provider metadata again on a Watch request, so a temporary failure can recover on retry.

## Checks

- `npm run check` on Node 24 passed lint, TypeScript, 117 unit tests and the Next.js build. Four existing ESLint warnings remain. The regression suite exercises each of the 83 mappings across catalogue lookup, search, title paths and provider URLs.
- `node scripts/run-catalogue-browser-smoke.mjs` passed against a loopback server and an isolated account database. Browser coverage includes five viewports, all four player choices, Search → Details → Watch, Suzume's verified alias, Loki season and episode links, Chibi source unavailable, a conflicting provider response, old-slug compatibility, the real Migration numeric URL and Kids blocking.
- Browser frames are intercepted with local fixtures. Metadata verification and player routing were tested. Actual video playback was not tested and the audit made no bulk playback requests.

## Reproducing the report

Generate the stored baseline with `node scripts/tmdb-audit-inventory.mjs 6303ab6` as `static.json` in a temporary snapshot directory. Save the bundled index files there as `movie.txt` and `tv.txt`, and save the complete provider ID lists as `live-movie.txt` and `live-tv.txt`. Add the four TMDB ID exports for the audit date and the IMDb `title.basics.tsv.gz` dataset to that directory.

Run `python scripts/tmdb-audit-fetch.py SNAPSHOT latest` followed by `python scripts/tmdb-audit-fetch.py SNAPSHOT live-search Suzume Loki "Chibi Maruko-chan" Migration "What If" "One Piece" Redline "Bad Monkey" "Pokémon Horizons"`. Run the fetch script with `tmdb` and the reviewed replacement keys to cache official details. Run `python scripts/tmdb-audit-report.py SNAPSHOT OUTPUT 12_10_2026` to join the snapshot. The fetcher caches successful detail records and limits individual requests. A fresh run will reflect upstream changes.
