# NextMax (`https://www.nextmax.me/`) — Comprehensive Inspection & Clone Blueprint

**Inspected:** 2026-12-09 (Live site at Desktop `1440×900` and Mobile `390×844`)  
**Target Project:** `D:\MovieDekho\MovieDekho` (Next.js 16 App Router, React 19, TypeScript strict, Tailwind CSS v4)  
**Asset Manifest:** [asset-manifest.json](./asset-manifest.json)

---

## 1. Site Architecture & Profile Gate Flow

NextMax is a dark-mode cinema/TV/anime streaming catalogue built on Next.js App Router (RSC).

- **Entry Gate (`/profiles?next=%2F`):** Visiting `/` (or deep links on a fresh session) presents a full-viewport `"Who's watching?"` profile picker card.
  - Clicking **CONTINUE** sets:
    - `sessionStorage["nextmax:profile-session:v1"] = "1"`
    - `localStorage["nextmax:profiles:v1"] = [{"id":"default","name":"You","avatarSeed":"nextmax-default","avatarStyle":"lorelei","preferences":{"locale":"en-US"}}]`
    - `localStorage["nextmax:active-profile:v1"] = "default"`
    - Cookies: `nextmax_profile_mode=regular` (or `kids`), `nextmax_locale=en-US`
  - Then navigates to the `next` URL (`/`).
- **Primary Routes Discovered:**
  - `/profiles` — Profile selector, avatar gallery (69 DiceBear styles), profile creator (with Kids mode toggle), 16-language selector
  - `/` — Home (6-slide Hero Carousel + 9 horizontal media shelves + closing CTA + Footer)
  - `/movies` (`?sort=popular|trending|top`) — Paginated movie catalogue grid (20 titles/page)
  - `/shows` (`?sort=popular|trending|top`) — Paginated TV series catalogue grid (20 titles/page)
  - `/anime` (`?sort=popular|top`) — Paginated anime catalogue grid (20 titles/page)
  - `/kids` — Age-rated (`G/PG`, `TV-Y` through `TV-PG`) filtered Movies & Shows sections
  - `/search` (`?q=...&type=movie|tv`) — Search bar + `All` / `Movies` / `Shows` filter tabs + results grid
  - `/title/[type]/[id]` (`movie` or `tv`) — Full-page title detail view (Overview, Episodes for TV, Details)
  - `/watch/[type]/[id]` (`?season=1&episode=1`) — 16:9 embedded player with 11 stream source pills (`STREAM 01`–`STREAM 11`), `RELOAD PLAYER`, and TV season/episode selector
  - `/credits`, `/privacy`, `/terms`, `/dmca` — Legal & attribution pages

---

## 2. Design Tokens & Typography

### Color & Surface Tokens (`:root`)
```css
:root {
  --ground: #000000;
  --surface: #0b0b0d;
  --surface-2: #121216;
  --surface-3: #17171c;
  --ink: #f7f7f8;
  --ink-soft: #a7a7b2;
  --ink-faint: #6f6f7a;
  --accent: #ff1900;
  --accent-soft: #ff5a45;
  --ambient-poster-color: #ff1900;
  --line: #ffffff17;        /* rgba(255,255,255,0.09) */
  --line-strong: #ffffff2e; /* rgba(255,255,255,0.18) */
  --type-display: clamp(44px, 6vw, 78px);
  --type-heading: clamp(28px, 3.2vw, 38px);
  --type-lead: 20px;
  --type-body: 16px;
  --type-small: 13px;
  --measure: 52ch;
  --gutter: clamp(20px, 4vw, 40px);
  --radius: 20px;
  --radius-sm: 12px;
  --ease: cubic-bezier(.25, 1, .5, 1);
}
```

### Body Background & Grain Texture
- `background-color: #000`
- `background-image:`
  1. `radial-gradient(ellipse 88% 42% at 50% 0%, color-mix(in srgb, var(--ambient-poster-color) 13%, transparent), transparent 100%)`
  2. `url("data:image/svg+xml,%3Csvg viewBox='0 0 180 180' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.82' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.12'/%3E%3C/svg%3E")`
- `background-size: auto, 180px 180px`, `background-attachment: fixed`.
- Scrollbars are globally hidden (`scrollbar-width: none` and `::-webkit-scrollbar { width: 0; height: 0; display: none; }`).

### Typography (3 Google Font Families)
1. **Display (`--font-display`):** `Syne` (weights `600`, `700`, `800`)
   - Profile Gate H1 (`#profile-entry-title`): `48px` desktop / `30px` mobile, weight `800`, line-height `1.1` (`52.8px` desktop / `33px` mobile)
   - Nav links (`.nav-links a`): `15px` (`12px` at `<=1100px`, `clamp(8px, 2.25vw, 10px)` at `<=640px`), weight `700`, uppercase, `letter-spacing: 0.12em` (`1.8px`), `padding: 10px 14px`
   - Page H1 (`.page-head h1`): `clamp(42px, 6vw, 78px)`, weight `800`, uppercase, `letter-spacing: -0.035em`, line-height `0.95`
   - Shelf heading (`.watch-shelf-head h2`): `clamp(26px, 2.8vw, 36px)`, weight `700`, `color: rgb(234, 240, 246)`, `letter-spacing: -0.01em`, line-height `1.1`
   - Card title (`.watch-name`): `16px` (`15px` mobile), weight `600`, line-height `1.35`, `color: rgb(242, 242, 242)`, 2-line clamp
   - Top 10 rank numeral (`.watch-rank`): `clamp(108px, 12vw, 172px)`, weight `800`, `color: transparent`, `-webkit-text-stroke: 1.5px rgba(255, 255, 255, 0.27)`
2. **Body (`--font-body`):** `Encode Sans` (weights `400`, `500`, `600`, `700`)
   - Base `body`: `16px`, weight `400`, line-height `1.6` (`25.6px`), `color: #f7f7f8`
   - Hero Lead (`.home-hero-lead`): `17px` (`15px` mobile), `color: #a7a7b2`, line-height `1.55`, 3-line clamp
   - Hero Action Pills (`.hero-play`, `.hero-more-info`): `14px`, weight `700`, `padding: 14px 26px`, `border-radius: 999px`
   - Card Meta (`.watch-meta`): `13px` (`12px` mobile), `color: rgba(255, 255, 255, 0.52)`
3. **Accent Button (`--font-button`):** `Yeseva One` (weight `400`)
   - Used on `.watch-button` / `.watch-button-large` (`"SEARCH ALL TITLES"`): `18px` / `21px`, weight `400`, `background: #ff1900`, `border-radius: 14px`, `padding: 13px 34px`.

---

## 3. Section-by-Section Blueprint

### A. Profile Entry Gate (`/profiles`)
- **Viewport:** `min-height: 100svh`, `background: radial-gradient(at 50% 0px, rgba(174, 25, 18, 0.18), transparent 54%), rgb(9, 9, 12)`, centered flex container with fixed dot-grid overlay (`.profile-entry-texture`, `5px×5px`, `opacity: 0.14`).
- **Glass Panel (`.profile-entry-panel`):** `max-width: 1040px`, `padding: clamp(20px, 4vw, 42px)` (`42px` on 1440px), `border-radius: 28px`, `border: 1px solid rgba(255,255,255,0.12)`, `background: linear-gradient(140deg, rgba(31,31,37,0.86), rgba(15,15,19,0.78))`, `backdrop-filter: blur(24px)`, `box-shadow: 0 30px 100px rgba(0,0,0,0.4)`.
- **Top Bar:**
  - Left: Brand logo `/nextmax-mark.svg` (`42×42` rendered).
  - Right: `Language` label + `<select aria-label="Select language">` with 16 options:
    `English (US)`, `English (UK)`, `Español`, `Français`, `Deutsch`, `Italiano`, `Português (BR)`, `हिन्दी`, `日本語`, `한국어`, `中文`, `العربية`, `Türkçe`, `Русский`, `বাংলা`, `اردو`.
- **Heading:** `Who's watching?` (`h1#profile-entry-title`, `48px` Syne 800, centered).
- **Profile Grid (`.profile-entry-grid`):** `grid-template-columns: repeat(auto-fill, minmax(112px, 1fr))`, `gap: 12px` (`repeat(3, 1fr)` on mobile `<=640px`).
  - Default card: `You` (`126×144` desktop), `92×92` circular avatar (`72×72` mobile), red check badge (`.profile-entry-selected`) on bottom-right when `aria-pressed="true"`.
  - `Add profile` dashed card (`border: 1px dashed rgba(255,255,255,0.2)`): clicking expands `.profile-entry-create` inline bar containing:
    - Label `Profile name` + `<input placeholder="Enter a name">`
    - Checkbox + smiley icon `Kids profile` with subtext `"Only certified G/PG films and TV-Y through TV-PG titles are shown."`
    - Red pill CTA `CREATE PROFILE` (`.btn.btn-primary`).
- **Primary Actions (`.profile-entry-actions`):**
  - `Choose an avatar` (`.profile-entry-avatar-action`, `214×48`, `border-radius: 14px`, `background: rgba(255,255,255,0.06)`) with mini `30×30` avatar + chevron. Clicking expands `.avatar-gallery`:
    - Search input `"Search 69 styles"`
    - Category filter tabs: `All 69`, `Minimalist 20`, `Characters 45` (default active), `Scenes 4`
    - Scrollable style grid (e.g., `Adventurer`, `Adventurer Neutral`, `Avataaars`, `Avataaars Neutral`, `Bears`, `Big Ears`, `Big Ears Neutral`, `Big Smile`, `Bottts`, `Bottts Neutral`, `Cameo`, `Cats`, `Clay`, `Critters`, `Croodles`, `Croodles Neutral`, etc. — each credited `DiceBear · style license`).
  - `CONTINUE` (`.btn.btn-primary.profile-entry-continue`, `178×50`, `#ff1900`, `border-radius: 999px`, `box-shadow: 0 14px 34px -16px rgba(255,25,0,0.9)`) + right arrow SVG.
- **Footnote:** `"Kids mode filters using TMDB’s listed ratings; ratings are not a guarantee of suitability. "` + `<a href="https://www.themoviedb.org/" target="_blank">TMDB</a>.` (`12px`, link color `rgb(255, 130, 114)`).

---

### B. Global Header (`.site-header`)
- **Position:** `position: fixed; inset: 0 0 auto; z-index: 90;`
- **Background states:**
  - Top (`data-solid="false"`): `rgba(0, 0, 0, 0.76)`, transparent bottom border.
  - Scrolled (`data-solid="true"`): `rgba(0, 0, 0, 0.94)`, `border-bottom: 1px solid #ffffff17`. Transition `0.24s cubic-bezier(.25, 1, .5, 1)`.
- **Desktop Layout (`1440px`):** `.header-inner` (`max-width: 1280px`, `padding: 16px 40px`, `height: 91px`, `gap: 28px`):
  - Left: `<a href="/" class="brand brand-logo-only" aria-label="Home">` containing `nextmax-mark.svg` (`40×40` inside `58×58` `.brand-mark`).
  - Center-Right (`margin-left: auto`): `<nav class="nav-links">` with 6 links:
    `HOME` (`/`), `MOVIES` (`/movies`), `SHOWS` (`/shows`), `ANIME` (`/anime`), `KIDS` (`/kids`), `SEARCH` (`/search`).
    - Active link (`aria-current="page"`): `color: #ff1900`, `box-shadow: 0 4px 10px rgba(255, 25, 0, 0.5)`, `border-radius: 10px`.
    - Hover: `color: #ff1900`, `box-shadow: 0 4px 10px rgba(255, 25, 0, 0.85)`.
  - Far Right: `<details class="profile-picker">`
    - `<summary>`: pill button (`rgba(12,12,15,0.76)`, `border: 1px solid #ffffff2e`, `border-radius: 999px`) showing `30×30` avatar + `"You"` + chevron icon.
    - Open Panel (`.profile-menu-panel`, `width: min(420px, calc(100vw - 32px))`, `backdrop-filter: blur(22px)`, `background: rgba(12,12,15,0.98)`, `border-radius: 22px`):
      - Heading `"Who's watching?"`
      - Link `"Manage profiles, language and Kids mode"` -> `/profiles`
      - 3-column `.profile-card-grid` (`68×68` avatar, name, active red check badge)
      - `"Change avatar"` button (expands 3-column `.profile-avatar-choices` DiceBear grid)
      - `"+ Add profile"` button (expands inline `.profile-add-form`)
- **Mobile Layout (`<=640px`, `390px`):**
  - `.header-inner` wraps to 2 rows (`padding-block: 8px`, `gap: 6px`):
    - Row 1: Brand mark (`36×36` left) + Profile pill (`You v` right).
    - Row 2 (`order: 4; flex: 0 0 100%`): All 6 nav links evenly spaced (`justify-content: space-between`, `font-size: clamp(8px, 2.25vw, 10px)`, `padding: 8px 4px`). No hamburger menu.

---

### C. Home Hero Carousel (`.home-hero`, `/`)
- **Dimensions:** `height: clamp(560px, 88svh, 900px)` (`792px` at `1440×900`; `auto` on `<=640px`).
- **Track & Transitions:**
  - `.hero-viewport` (`overflow: hidden`) -> `.hero-track` (`display: flex; transition: transform 0.85s cubic-bezier(0.65, 0, 0.35, 1)`).
  - Active slide (`aria-hidden="false"`) runs `@keyframes hero-backdrop-zoom-out` (`scale(1.16) -> scale(1.04)` over `5s linear`).
  - Multi-layer dark gradient vignette on `.hero-slide::after` + bottom fade `.home-hero::after` (`height: clamp(220px, 30vh, 320px)`).
  - Updates `--ambient-poster-color` on root/hero per slide (e.g. `#354932` on Avengers: Doomsday, `#ff1900` on others).
- **6 Featured Slides (Observed Live Copy):**
  1. **Avengers: Doomsday** (`/watch/movie/1003596`) — `NOW STREAMING` | `PG-13` · `2026` · `2h 32m` · `Film` | `"Beloved heroes from three distinct universes are set on a deadly collision course and face an existential threat unlike anything they've ever encountered."`
  2. **Clayface** (`/watch/movie/1400940`) — `NOW STREAMING` | `★ 7.7` · `R` · `2026` · `1h 49m` · `Film` | `"Matt Hagen's meteoric rise from Gotham street kid to Hollywood leading man is tragically cut short..."`
  3. **Dune: Part Three** (`/watch/movie/1170608`) — `NOW STREAMING` | `PG-13` · `2026` · `2h 31m` · `Film` | `"Nearly two decades after he seized control of the Imperium, Paul Atreides is now a ruthless Emperor..."`
  4. **The Man with the Bag** (`/watch/movie/1137888`) — `NOW STREAMING` | `★ 6.5` · `PG` · `2026` · `1h 54m` · `Film` | `"When Santa's iconic red bag is stolen by a rogue elf with a grudge, Christmas is suddenly at risk..."`
  5. **The Odyssey** (`/watch/movie/1368337`) — `NOW STREAMING` | `★ 8.0` · `R` · `2026` · `2h 53m` · `Film` | `"Odysseus, the legendary King of Ithaca, embarks on a long and perilous journey home following the Trojan War..."`
  6. **Wildwood** (`/watch/movie/791523`) — `NOW STREAMING` | `★ 8.4` · `PG-13` · `2026` · `2h 12m` · `Film` | `"Prue and her classmate Curtis are drawn into a magical forest filled with enchanted creatures..."`
- **Slide Anatomy (`.home-hero-inner`, `max-width: 1200px`):**
  - Left: Clickable 2:3 poster button (`.home-hero-poster`, `320×480` desktop, `min(190px, 52vw)` mobile, `border-radius: 16px`, `border: 1px solid rgba(255,255,255,0.14)`, hover `scale(1.04)` + `--poster-glow`). Opens Details modal.
  - Right (`.home-hero-copy`, `max-width: 640px`):
    - Red bar + `NOW STREAMING` eyebrow
    - Title Logo PNG (`max-height: clamp(76px, 15vh, 168px)`) clickable to open Details modal, or `.home-hero-title` fallback text
    - Metadata row (`<b>PG-13</b>` cert badge + year + runtime + `Film` + optional `★ rating`)
    - 3-line clamped synopsis
    - 3 action pills:
      - `<a class="hero-play" href="/watch/movie/{id}">` `▶ Play Now` (white pill `#fff`, black text; hovers to `#ff1900` bg / `#fff` text)
      - `<button class="hero-more-info">` `ⓘ More info` (dark frosted pill `rgba(255,255,255,0.08)`, `border: 1px solid rgba(255,255,255,0.24)`)
      - `<button class="hero-more-info hero-like">` `♡ Like` (toggles `aria-pressed="true"` with solid `#ff1900` fill, saves title to active profile's watchlist in `localStorage`)
- **Bottom-Right Controls (`.hero-controls`):** 6 `.hero-dot` pills (`6×6px` inactive `rgba(255,255,255,0.38)`, `18×6px` active `rgba(255,255,255,0.92)`) + counter `1 / 6` (hidden on mobile `<=640px`).

---

### D. Home Content Shelves (9 `.watch-shelf` Sections)
First shelf overlaps hero bottom by `-144px` (`-72px` mobile) with vertical gradient transition into `#000` (`z-index: 2`).  
Each shelf: `max-width: 1560px`, `padding: clamp(46px, 5.4vw, 72px) var(--gutter)`.

| # | Heading (`h2`) | More Link Text & `href` | Items | Special Notes |
|---|---|---|---|---|
| 1 | `Trending Movies` | `All trending movies →` (`/movies?sort=trending`) | 20 | First shelf overlaps hero (`margin-top: -144px`) |
| 2 | `In Cinemas Now` | `All movies →` (`/movies`) | 20 | Meta: `Movie · [Cert · ]Year · ★ Rating` |
| 3 | `Popular Movies` | `All popular movies →` (`/movies?sort=popular`) | 20 | — |
| 4 | `Top 10` | `View more →` (`/movies?sort=top`) | 10 | Ranked (`data-ranked="true"`): oversized outlined numeral `1`–`10` behind left edge of poster |
| 5 | `Trending TV Shows` | `All trending shows →` (`/shows?sort=trending`) | 20 | Meta: `TV Show · Cert · Year · ★ Rating` |
| 6 | `Popular TV Shows` | `All popular shows →` (`/shows?sort=popular`) | 20 | — |
| 7 | `Top Rated TV Shows` | `All top rated shows →` (`/shows?sort=top`) | 20 | — |
| 8 | `On The Air` | `All shows →` (`/shows`) | 20 | — |
| 9 | `Anime` | `All anime →` (`/anime`) | 20 | Meta: `Anime · Cert · Year · ★ Rating` |

- **Shelf Rail Mechanics (`.watch-rail-wrap`):**
  - Horizontal scroll track (`display: flex; overflow-x: auto; scroll-snap-type: x; gap: clamp(24px, 2.8vw, 40px)` desktop / `16px` mobile).
  - Desktop Prev/Next circular arrows (`.rail-arrow-prev` at `left: -20px`, `.rail-arrow-next` at `right: -20px`, `46×46px`, `rgba(8,8,10,0.82)`, `backdrop-filter: blur(10px)`). Hidden on mobile (`<=640px`).
  - Card width: `clamp(152px, 14.8vw, 198px)` desktop; `min(43vw, 176px)` mobile.
  - Card hover: `.watch-poster:hover` scales `1.1` with `box-shadow: 0 16px 40px 4px var(--poster-glow), 0 6px 18px #000c`.

---

### E. Closing CTA Band (`.watch-close`) & Global Footer (`.site-footer`)
- **`.watch-close`:** `max-width: 760px`, centered grid, `gap: 20px`:
  - Copy: `"Every shelf above is live TMDB data with official age ratings. Open a poster for the full record, or play the title in a third-party player — nothing is hosted here."`
  - CTA Link/Button (`.watch-button.watch-button-large` -> `/search`): `"SEARCH ALL TITLES"` (`Yeseva One`, `#ff1900`, `border-radius: 14px`, `padding: 13px 34px`).
- **`.site-footer`:** `border-top: 1px solid #ffffff17`, `background: radial-gradient(120% 90% at 12% 0px, rgba(255,25,0,0.07), transparent 58%), rgb(5,5,6)`.
  - Top 2-column grid (`1.4fr 1fr`):
    - Left (`.footer-brand`): `nextmax-mark.svg` (`56×56`) + `"A live catalogue of films, series and anime. Open any poster for the full record, then play it in a third-party player."`
    - Right (`.footer-columns`, 2 cols):
      - `BROWSE`: `Movies` (`/movies`), `Shows` (`/shows`), `Anime` (`/anime`), `Search` (`/search`)
      - `SITE`: `Credits` (`/credits`), `Privacy` (`/privacy`), `Terms` (`/terms`), `DMCA` (`/dmca`)
  - Bottom bar (`.footer-bottom`):
    - Left fineprint: `"This product uses the TMDB API but is not endorsed or certified by TMDB. Catalogue data and artwork by TMDB; series artwork may fall back to TVmaze."`
    - Right fineprint: `"NextMax hosts no media. Availability, advertising and content rights vary by provider and region."`
    - Meta line: `"© 2026 NEXTMAX · WATCHLISTS LIVE IN YOUR BROWSER"`

---

## 4. Interactive Modals & Secondary Routes

### Title Quick-View Modal (`.title-modal` -> `.title-dialog`)
Triggered by clicking any `.watch-poster` card, hero poster, hero title logo, or hero `More info` button.
- **Backdrop:** `rgba(0,0,0,0.72)`, `backdrop-filter: blur(10px)`. Dialog `max-width: 1440px`, `max-height: min(96vh, 1160px)` (full-screen `100svh` on `<=760px`), `background: rgb(10,10,12)`, `border-radius: 22px`.
- **Hero Header:** Backdrop image + bottom gradient fade into `rgb(10,10,12)`, top-right close `×` button (`40×40` frosted circle, Escape key closes), title logo PNG (or bold uppercase H1 fallback like `Signal`), meta line (`★ 8.1 · 214 votes · TV-MA · 2016 · Crime · Mystery · Sci-Fi & Fantasy`), italic tagline.
- **Action Pills:**
  1. `▶ Play Now` (`.dialog-play` -> `/watch/[type]/[id]`)
  2. `+ Watchlist` (or `+ 1 · Watchlist` when saved; clicking opens `.watchlist-panel` popover `"SAVE TO A LIST"` with checkboxes, item counts, delete `×`, `"New list name"` input + red `"Create"` button, note `"Lists are stored in this browser only."`)
  3. `▶ Trailer` (external YouTube link `https://www.youtube.com/watch?v={trailerKey}`)
  4. `More info` (`<a href="/title/[type]/[id]">`)
- **4 Interactive Tabs (`.title-tabs`):**
  1. **Overview:** Synopsis text, TMDB rating box (`8.1 /10 · TMDB · 214 votes` or `— /10 · TMDB · 0 votes`), release date + status (`Released Dec 16, 2026 · Post Production`).
  2. **Cast:** Responsive grid (`repeat(auto-fill, minmax(150px, 1fr))`) of circular `52×52` actor portraits + actor name + character role.
  3. **More like this:** Horizontal scrollable poster rail (`118px` cards) of TMDB recommendations; clicking any card loads that title in the modal!
  4. **Details:** 5-column definition grid (`STATUS`, `RELEASED`, `RUNTIME`, `AGE RATING`, `GENRES`, `SCORE`, `TMDB ID`).

### Catalogue Grid Pages (`/movies`, `/shows`, `/anime`, `/kids`)
- **Layout:** `.page.page-body` (`max-width: 1500px`, `padding-top: 170px`).
- **Header:** Red eyebrow (`CATALOGUE` or `NEXTMAX · KIDS`), uppercase `Syne` 800 H1 (`MOVIES`, `SHOWS`, `ANIME`, `KIDS`), intro paragraph, right-aligned `.sorts` pills:
  - `/movies` & `/shows`: `POPULAR`, `TRENDING`, `TOP RATED`
  - `/anime`: `POPULAR`, `TOP RATED`
  - `/kids`: `SWITCH PROFILE` link -> `/profiles` + separate `Movies` & `Shows` sub-sections filtered to `G/PG` and `TV-Y`..`TV-PG`.
- **Meta & Grid:** `.page-meta` (`PAGE 1 OF 500   20 TITLES ON THIS PAGE`), `.grid` (`repeat(auto-fill, minmax(190px, 1fr))` desktop, 2 columns on `<=640px`), `.poster` cards with top-left frosted `.poster-badge` (`FILM`, `SERIES`, `ANIME`), `.pager` (`Page 1 of 500` + `NEXT` pill).

### Search Page (`/search`)
- **Form:** `.search-page-form` (`action="/search"`, `<input type="search" name="q" placeholder="Search movies and series">`, red `SEARCH` submit pill).
- **Filter Tabs (`.search-tabs`):** `All` (`/search`), `Movies` (`/search?type=movie`), `Shows` (`/search?type=tv`).
- **Empty State:** `.state-note` box: `"Enter a movie or a series title to look through the catalog."`

### Title Detail Page (`/title/[type]/[id]`)
- **Hero (`.title-detail-hero`):** Full-bleed backdrop (`min-height: min(76svh, 760px)`), title/logo, rating/year/runtime/genres, `Play Now` + category pill (`Shows`/`Movies`), anchor tabs (`Overview`, `Episodes` for TV, `Details`).
- **TV Episodes:** `.season-tabs` (`SEASON 1`..`SEASON 28`) + `.episode-list` (number, title, air date, overview).

### Watch / Player Page (`/watch/[type]/[id]`)
- **Layout (`.watch-layout`):** `padding-top: 165px`, uppercase H1 title (`AVENGERS: DOOMSDAY`), subtitle for TV (`SEASON 1, EPISODE 1`) + `.season-tabs` (`?season=N&episode=1`).
- **Disclosure:** `"Playback is provided by a third-party player. The player loads on this page, but playback starts only when you press play. Availability, advertising, and content rights for each title are outside this site’s control. NextMax hosts no media; only your own watch position is stored, in this browser."`
- **Provider Switcher (`.provider-grid`):** 11 `.provider-option` pills (`STREAM 01`–`STREAM 11`), mapping to third-party embed URLs:
  1. `STREAM 01` — `vidy.st` (`https://vidy.st/movie/{id}?color=FF1900` | `/tv/{id}/{s}/{e}?color=FF1900&nextEpisode=true&episodeSelector=true&autoplayNextEpisode=true`)
  2. `STREAM 02` — `bingeapi.st`
  3. `STREAM 03` — `cinesrc.st`
  4. `STREAM 04` — `vidlink.pro`
  5. `STREAM 05` — `vidsrc.sh`
  6. `STREAM 06` — `2embed.cc`
  7. `STREAM 07` — `videasy.xyz`
  8. `STREAM 08` — `multiembed.mov`
  9. `STREAM 09` — `rivestream.app`
  10. `STREAM 10` — `vaplayer.ru`
  11. `STREAM 11` — `videm.cc`
- **Player Frame (`.player-frame`):** `aspect-ratio: 16 / 9`, `border-radius: 20px`, red ambient shadow `0 0 60px -30px rgba(255,25,0,0.5)`, `<iframe>` with `allow="encrypted-media; autoplay *; fullscreen *"`.
- **Controls (`.player-controls`):** `RELOAD PLAYER` red pill + status line (`"Loading the player…"`, `"Playing"`, error states).
- **TV Episodes Section:** Below player, `Episodes` heading + full `.episode-list` highlighting current episode (`data-current="true"`, `"Now playing"` label).

---

## 5. API & Mock Data Requirements (for `src/data/`)

Since the live site proxies TMDB and DiceBear server-side, our standalone clone should provide typed mock datasets & client/API handlers in `src/data/` and `src/app/api/`:

1. **API Endpoints Observed:**
   - `GET /api/title/{type}/{id}` — Returns full title JSON:
     ```ts
     {
       id: number;
       type: 'movie' | 'tv';
       title: string;
       overview: string;
       tagline: string;
       year: number;
       releaseDate: string;
       rating: number | null;
       voteCount: number;
       certification: string;
       runtime: number | null;
       genres: string[];
       status: string;
       logoPath: string | null;
       backdropPath: string | null;
       posterPath: string | null;
       trailerKey: string | null;
       cast: Array<{ id: number; name: string; character: string; profilePath: string | null }>;
       recommendations: Array<{ id: number; type: 'movie' | 'tv'; title: string; overview: string; posterPath: string | null; backdropPath: string | null; year: number; rating: number; originalLanguage: string }>;
     }
     ```
   - `GET /api/avatar?seed={seed}&style={style}` — Returns SVG avatar (can serve cached local SVGs or deterministic SVG avatars for the 69 styles).
   - `GET /api/intros?type={type}&id={id}&durationMs={ms}` — Returns `[]` or intro/recap skip marker timestamps for `.introdb-markers`.
2. **Mock Datasets Needed in `src/data/`:**
   - `heroSlides.ts` — 6 hero slides with backdrop, poster, logo, ambient glow color, certification, runtime, overview.
   - `catalog.ts` — Full catalogue items backing the 9 home shelves (`Trending Movies`, `In Cinemas Now`, `Popular Movies`, `Top 10`, `Trending TV Shows`, `Popular TV Shows`, `Top Rated TV Shows`, `On The Air`, `Anime`) plus `Kids` ratings (`G`, `PG`, `TV-Y`, `TV-Y7`, `TV-G`, `TV-PG`), detailed cast/recommendations/seasons/episodes for interactive modal, `/title/[type]/[id]`, `/watch/[type]/[id]`, and `/search` filtering.
   - `avatars.ts` — List of 69 DiceBear avatar styles categorized into `Minimalist (20)`, `Characters (45)`, `Scenes (4)` + 16 supported UI locales.
   - `providers.ts` — The 11 `STREAM 01`–`STREAM 11` stream provider templates (or safe embedded sample/trailer fallback in the player).
   - `legal.ts` — Exact copy for `/credits`, `/privacy`, `/terms`, `/dmca`.
3. **Browser Persistence (`localStorage` / `sessionStorage`):**
   - Profile list, active profile, custom watchlists (`Save to a list`, `My Watchlist`), per-profile resume progress bar (`.watch-progress-track`).

---

## 6. Motion & Responsive Verification Notes

- **Keyframes:** `marquee` (34s linear), `hero-exit` (0.42s), `hero-backdrop-zoom-out` (5s linear), `nextmax-loading-turn` (2.8s), `nextmax-loading-pulse` (1.6s), `dialog-in` (0.22s).
- **Reduced Motion:** Full `@media (prefers-reduced-motion: reduce)` rule disables transitions and animations.
- **Breakpoints Verified:**
  - Desktop (`1440×900`): `scrollWidth === 1440` (0 overflow).
  - Tablet (`<=1100px`, `<=780px`): Hero stacks vertically centered; 2-col -> 1-col rows.
  - Mobile (`390×844`): `scrollWidth === 390` (`hasHorizontalOverflow: false`); header wraps nav links cleanly onto row 2; 2-column poster grids on `/movies`, `/shows`, `/anime`, `/kids`; `43vw` rail cards on `/` with hidden `.rail-arrow` buttons; modal expands to full `100svh` (`border-radius: 0`).
