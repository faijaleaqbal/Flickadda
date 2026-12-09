# FlickAdda

FlickAdda is a movie and series catalogue built with Next.js, React, and TypeScript. Search by title, browse recently added movies, and save titles to a watchlist on this browser.

## Run locally

**Requirements:** Node.js 24 or newer and npm.

```bash
git clone https://github.com/faijaleaqbal/Flickadda.git
cd Flickadda
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Choose **Continue as guest** to browse without creating an account. No API key or database is required for the default setup.

## Browse and watch

- **Home and Search:** Search for movies or shows. Movie search checks the saved catalogue and the newest page of the live feed; it does not search the whole provider library.
- **Movies → Latest Added:** The [VidSrc catalogue feed](https://vidsrc.sh/vidsrc/docs/) supplies recent additions. An open, visible listing checks for changes every five minutes. If the feed fails, FlickAdda keeps the last successful page or falls back to saved movies. Popular, Trending, and Top Rated use saved data.
- **Profiles and watchlists:** Profiles and saved lists stay in the current browser. Kids profiles browse the saved, age-filtered catalogue and do not load external players.
- **Watch:** Nexus loads by default. Switch providers without leaving the page, or use **Try another player** or **Reload player** if playback does not start.

| Player | Embed host |
| --- | --- |
| Nexus (default) | `nxsha.space` |
| Filix | `nhdapi.com` |
| VidSrc | `vidsrc.sh` |
| Videasy | `videasy.xyz` |

“Latest Added” describes a change in the catalogue, not a new theatrical release or verified playback. Playback differs by title, provider, and region. If VidSrc rejects the protected iframe, select another player.

## Build and test

```bash
npm run check
```

This runs ESLint, TypeScript checks, unit tests, and a production build. You can run them separately with `npm run lint`, `npm run typecheck`, `npm test`, and `npm run build`.

### Browser smoke tests

Start FlickAdda on port **3118**:

```bash
npm run dev -- --port 3118
```

In a second terminal, set the base URL for all three scripts. For PowerShell:

```powershell
$env:FLICKADDA_URL = 'http://127.0.0.1:3118'
```

For Bash or Zsh, use `export FLICKADDA_URL=http://127.0.0.1:3118`. Then run:

```bash
npm install --no-save --package-lock=false playwright
npx playwright install chromium
node scripts/goldmine-browser-smoke.mjs
node scripts/player-browser-smoke.mjs
node scripts/movie-library-browser-smoke.mjs
```

The browser tests cover search, filters, player switching, catalogue pagination and fallback, and Kids restrictions. Player tests use fixtures; they do not verify that third-party videos play. The live-library test requires network access to the catalogue feed.

### Run with Docker

With Docker Compose installed:

```bash
docker compose up --build app
```

The production service uses Next.js standalone output and publishes on port **3000** by default. Override the host port with `PORT` in your environment. The optional development service runs separately with `docker compose up --build dev` on port **3001** by default.

## Project notes

- `src/app/` contains routes and API handlers.
- `src/components/sites/nextmax/` contains the FlickAdda interface.
- `src/data/providers.ts` defines the four player integrations.
- `src/lib/movieCatalogue.server.ts` fetches and validates live movie listings and details.
- [Live audit](docs/FLICKADDA-LIVE-AUDIT.md) and [player audit](docs/FLICKADDA-PLAYER-AUDIT.md) document earlier findings and test scope.

FlickAdda does not host or proxy video. Catalogue data and artwork come from external sources; credits are available at `/credits`. The software is distributed under the [MIT license](LICENSE), which does not grant rights to third-party video, artwork, or branding. Embed only content you are authorized to distribute or embed.
