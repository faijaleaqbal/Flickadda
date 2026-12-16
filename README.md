# MovieDekho

**MovieDekho — film, series, sab yahin.** A streaming catalog and watch interface for movies and TV shows, built with Next.js App Router, React, TypeScript, and Tailwind CSS.

The canonical origin is `https://moviedekho.me`. `MOVIDEKHO_ORIGIN` overrides it for previews and local builds; canonical links, Open Graph tags, `robots.txt` and `sitemap.xml` follow that origin. The previous DuckDNS hostname answers with a permanent 301 to the same path and query on `https://moviedekho.me`, handled at the edge in Caddy and as a fallback in `next.config.ts`.

## Features

- **Home & Category Browsing** — Hero spotlight carousel, curated horizontal shelves, and dedicated browse pages for Movies and Shows.
- **Live Movie Feed** — The Movies catalog fetches paginated latest-added releases via `/api/movies/latest` with local catalog fallback when offline or unavailable.
- **Profiles** — Guest and account profiles with independent watchlists, likes, and playback progress.
- **Title Details & Search** — Readable detail URLs (`/movie/27205-inception`, `/tv/1396-breaking-bad`), ID-only redirects, fuzzy search with autocomplete and did-you-mean suggestions, and quick-view modals.
- **Metadata & Discovery** — Weighted Top Rated ranking, deterministic rails, real episode records where available, dynamic `robots.txt` and `sitemap.xml`, canonical/OG metadata, and a configurable contact route.
- **Multi-Provider Player** — Watch route (`/watch/[type]/[id]`) with Nexus as the default, Filix as a backup, and VidSrc as a labelled external link. Series include season and episode selection.

## Tech Stack

- **Next.js 16** (App Router, standalone output)
- **React 19** & **TypeScript**
- **Tailwind CSS v4** & **shadcn/ui** (`@base-ui/react`, `lucide-react`)

## Getting Started

### Prerequisites

- Node.js 24+

### Install & Run

```bash
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Scripts

```bash
npm run dev        # Start development server
npm run build      # Create production build
npm run start      # Start production server
npm run lint       # Run ESLint
npm run typecheck  # Generate Next types and run TypeScript check
npm test           # Run Node test suite
npm run check      # Run lint, typecheck, test, and build
```

### Configuration

Copy `.env.example` to `.env.local` for development. Replace the `CONTACT_EMAIL` placeholder with a monitored mailbox. MovieDekho displays it as a mail link on Contact, Privacy, DMCA, and Terms.

For production, set `CONTACT_EMAIL` in `/etc/moviedekho/app.env` and restart `moviedekho.service`. Open the Privacy and DMCA pages to confirm the displayed address, then send a test message and confirm it arrives in the mailbox.

### Docker

```bash
docker compose up app --build   # Production container on port 3000
docker compose up dev --build   # Development container on port 3001
```

## Project Structure

```text
src/
  app/
    page.tsx                  # Home page
    movies/                   # Movies catalog (live + saved lists)
    shows/                    # TV shows catalog
    search/                   # Search page
    profiles/                 # Profile management
    movie/[slug]/             # Movie detail page (readable slug)
    tv/[slug]/                # TV detail page (readable slug)
    title/[type]/[id]/        # Legacy ID-only detail redirect
    watch/[type]/[id]/        # Watch player page
    contact/                  # Contact, privacy and DMCA notice route
    robots.txt, sitemap.xml   # Generated discovery routes
    api/                      # Route handlers (movies/latest, title, intros, avatar, contact)
  components/
    sites/nextmax/            # Header, footer, carousel, shelves, player, and profile UI
    ui/                       # Reusable UI primitives
  data/                       # Catalog, hero slides, avatars, providers, legal pages
  lib/                        # Live movie feed, server catalog loader, profile storage
  types/                      # TypeScript definitions
scripts/                      # Provider and live-movies tests
public/                       # Brand assets, local fonts, posters, and backdrops
```

## License

[MIT](LICENSE)

## Google sign-in and account storage

Create a Google OAuth client of type **Web application** and add the exact public HTTPS origin to its authorized JavaScript origins. For local development add `http://localhost:3000`. Set `GOOGLE_CLIENT_ID` and `MOVIDEKHO_ORIGIN` in the runtime environment (see .env.example) and restart the app. The sign-in button uses a popup and verifies the Google ID token on the server.

The Node server uses SQLite under `.account-data` or `MOVIDEKHO_DATA_DIR`. Docker Compose mounts a persistent volume there. Back up this directory when moving the installation. The default profile counts toward the three-profile limit. Existing anonymous browser data stays on its original device.

The login endpoint limits verification attempts per minute. By default the budget is shared. Set `MOVIDEKHO_TRUST_REAL_IP=1` only when the origin is reachable exclusively through a reverse proxy that overwrites `X-Real-IP` with the client address. Authenticated API requests also have a per-account limit.
