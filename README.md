# FlickAdda

A streaming catalog and watch interface for movies, TV shows, anime, and kids programming, built with Next.js App Router, React, TypeScript, and Tailwind CSS.

## Features

- **Home & Category Browsing** — Hero spotlight carousel, curated horizontal shelves, and dedicated browse pages for Movies, Shows, Anime, and Kids.
- **Live Movie Feed** — The Movies catalog fetches paginated latest-added releases via `/api/movies/latest` with local catalog fallback when offline or unavailable.
- **Profiles & Kids Mode** — A curated Kids allowlist combined with certification and genre checks; unknown or unrated titles are denied by default.
- **Title Details & Search** — Readable detail URLs (`/movie/27205-inception`, `/tv/1396-breaking-bad`), ID-only redirects, fuzzy search with autocomplete and did-you-mean suggestions, and quick-view modals.
- **Metadata & Discovery** — Weighted Top Rated ranking, deterministic rails, real episode records where available, dynamic `robots.txt` and `sitemap.xml`, canonical/OG metadata, and a configurable contact route.
- **Multi-Provider Player** — Watch route (`/watch/[type]/[id]`) with four embed providers (`Nexus`, `Filix`, `VidSrc`, `Videasy`), season/episode selection for series, and intro-skip markers (`/api/intros`). No new playback provider is added.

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

Copy `.env.example` to `.env.local` to customize contact delivery and display settings:

| Variable | Purpose |
| --- | --- |
| `CONTACT_EMAIL` | Runtime public contact address shown on `/contact`, `/dmca`, and `/privacy` (defaults to `contact@flickadda.duckdns.org`). |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Optional fallback for `CONTACT_EMAIL` when `CONTACT_EMAIL` is unset. |
| `CONTACT_FORM_ENDPOINT` | Optional server-side webhook URL that receives `POST /api/contact` JSON payloads. |
| `CONTACT_LOG_PATH` | Optional JSONL file path for persisted submissions (defaults to `temp/contact-notices.jsonl`). |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS` | Optional SMTP server settings for email delivery from `POST /api/contact`. |
| `SMTP_FROM`, `CONTACT_TO_EMAIL` | Optional sender and recipient overrides for SMTP delivery (default to `CONTACT_EMAIL`). |

When `CONTACT_FORM_ENDPOINT` and `SMTP_HOST` are unset, `/contact` and `POST /api/contact` remain active using the built-in handler with local JSONL persistence.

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
    anime/                    # Anime catalog
    kids/                     # Kids-filtered catalog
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

Create a Google OAuth client of type **Web application** and add the exact public HTTPS origin to its authorized JavaScript origins. For local development add `http://localhost:3000`. Set `GOOGLE_CLIENT_ID` and `FLICKADDA_ORIGIN` in the runtime environment (see .env.example) and restart the app. The sign-in button uses a popup and verifies the Google ID token on the server.

The Node server uses SQLite under `.account-data` or `FLICKADDA_DATA_DIR`. Docker Compose mounts a persistent volume there. Back up this directory when moving the installation. The default profile counts toward the three-profile limit. Existing anonymous browser data stays on its original device.

The login endpoint limits verification attempts per minute. By default the budget is shared. Set `FLICKADDA_TRUST_REAL_IP=1` only when the origin is reachable exclusively through a reverse proxy that overwrites `X-Real-IP` with the client address. Authenticated API requests also have a per-account limit.
