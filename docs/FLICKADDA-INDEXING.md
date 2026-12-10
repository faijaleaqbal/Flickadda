# FlickAdda indexing

The canonical origin is https://flickadda.duckdns.org. Guests use the existing browser-local default profile. A selected Kids profile uses its mode cookie for the first render and its stored profile after hydration.

| Route | Indexing and discovery |
| --- | --- |
| / | Indexable, self-canonical. The sitemap includes the homepage. |
| /movies, /shows, /anime, /kids | Indexable, self-canonical. The server renders listings and ordinary title and pagination links. Movies uses the live catalogue when available and the saved catalogue during outages. |
| Default pagination | Each valid page after the first has its own canonical. Page one canonicalizes to the clean landing URL. The sitemap includes stable saved category pages. Live movie pagination is discoverable through links. |
| Sort queries | Equivalent first-page views point to the clean category. Curated movie sorts use a different pool from Latest Added, and sorted later pages can contain different titles. These variants use noindex, follow. All sort queries are omitted from the sitemap. |
| /title/movie/{id}, /title/tv/{id} | Resolved details are indexable and self-canonical. The sitemap enumerates saved catalogue IDs. Live-only details can be discovered from movie listings. Unresolved titles use the existing not-found flow. |
| /credits, /privacy, /terms, /dmca | Indexable, self-canonical information pages included in the sitemap. |
| /profiles, /search | Crawlable with noindex, follow, including query variants. |
| /watch/{type}/{id} | Crawlable with noindex, follow, including season and episode URLs. Title detail pages are the search landing pages. |
| /api/* | Application data endpoints. Excluded from the sitemap. |

The robots file allows crawling, including pages carrying noindex, and advertises the sitemap. Profile state and sort choices never generate sitemap entries.
