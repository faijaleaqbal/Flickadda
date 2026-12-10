# FlickAdda indexing

The canonical origin is https://flickadda.duckdns.org. Guests use the existing browser-local default profile. A selected Kids profile uses its mode cookie for the first render and its stored profile after hydration.

| Route | Indexing and discovery |
| --- | --- |
| / | Indexable, self-canonical. The sitemap includes the homepage. |
| /movies, /shows, /anime, /kids | Indexable, self-canonical. The server renders listings and ordinary title and pagination links. Movies uses the live catalogue when available and the saved catalogue during outages. |
| Default pagination | Each valid page after the first has its own canonical. Page one canonicalizes to the clean landing URL. The sitemap includes saved category pages for Movies, Shows, Anime and Kids. |
| Sort queries | Equivalent first-page views point to the clean category. Curated movie sorts use a different pool from Latest Added, and sorted later pages can contain different titles. These variants use noindex, follow. All sort queries are omitted from the sitemap. |
| /movie/{id}-{slug}, /tv/{id}-{slug} | Canonical detail URLs. The slug is derived from the title and the ID keeps it stable. Metadata includes a canonical URL, description and Open Graph tags. The sitemap enumerates saved catalogue IDs. |
| /movie/{id}, /tv/{id}, /title/movie/{id}, /title/tv/{id} | Permanent redirects to the readable canonical detail URL. |
| /contact | Indexable, self-canonical contact route for catalogue, privacy and DMCA notices. The destination email or form endpoint comes from environment configuration; if unset, the page shows a clean unavailable message with no internal details. |
| /credits, /privacy, /terms, /dmca | Indexable, self-canonical information pages included in the sitemap. Privacy and DMCA link to /contact. |
| /profiles, /search | Crawlable with noindex, follow, including query variants. |
| /watchlist | Permanent redirect to /my-list. |
| Unknown routes | Styled not-found page with primary navigation. |
| /watch/{type}/{id} | Crawlable with noindex, follow, including season and episode URLs. Title detail pages are the search landing pages. |
| /api/* | Application data endpoints. Excluded from robots and the sitemap. |

`/robots.txt` allows crawling, disallows application/player/profile/search routes and advertises `/sitemap.xml`. Sitemap entries include `<lastmod>` dates. Profile state and sort choices never generate sitemap entries. Sitemap detail URLs are generated from the bundled catalogue; live-only titles remain discoverable through category listings until they are added to the saved catalogue.
