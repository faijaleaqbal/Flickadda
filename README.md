# FlickAdda

A streaming catalog and watch interface for movies, TV shows, anime, and kids programming, built with Next.js App Router, React, TypeScript, and Tailwind CSS.

## Features

- **Home & Category Browsing** — Hero spotlight carousel, curated horizontal shelves, and dedicated browse pages for Movies, Shows, Anime, and Kids.
- **Live Movie Feed** — The Movies catalog fetches paginated latest-added releases via `/api/movies/latest` with local catalog fallback when offline or unavailable.
- **Profiles & Kids Mode** — Multi-profile switcher with customizable avatars and Kids mode filtering across hero slides and catalog shelves.
- **Title Details & Search** — Catalog search, title detail pages (`/title/[type]/[id]`), and quick-view modals.
- **Multi-Provider Player** — Watch route (`/watch/[type]/[id]`) with four embed providers (`Nexus`, `Filix`, `VidSrc`, `Videasy`), season/episode selection for series, and intro-skip markers (`/api/intros`).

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
    title/[type]/[id]/        # Title detail page
    watch/[type]/[id]/        # Watch player page
    api/                      # Route handlers (movies/latest, title, intros, avatar)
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
