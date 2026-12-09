# FlickAdda live audit — 9 Dec 2026

## What the live site did

Production: [flickadda.duckdns.org](https://flickadda.duckdns.org/). At a 1363×936 Chrome viewport, both reported pages showed eleven stream buttons on two rows and required a second “Open” action. The movie player ended at y=1140 (204 px below the viewport); Chibi ended at y=1239 (303 px below it). Neither had horizontal overflow at that size. The user’s Brave screenshots showed the same fit issue and Vidy’s sandbox warning. A warning on one provider is not evidence that all providers fail.

The home page advertised Dune: Part Three as “Now Streaming” and “In Cinemas Now,” but its own detail said “Post Production”; [Warner Bros.](https://www.dunemovie.com/?stream=top) had not yet released it theatrically. Home, Movies, Shows, Anime, Kids, search, title pages, profiles, and legal pages loaded in the audit. Guest profile continuation preserved the requested watch link. Search returned relevant results for “Dune” and had a no-results state.

## Changes in this branch

- Removed the extra Open step. After a non-Kids profile is confirmed, a released-title watch page mounts its default provider automatically; each stream selection replaces the iframe immediately. The site does not force video autoplay.
- Kept iframe sandbox protections and the no-referrer policy. Stream 01 stays visible but unavailable because the deployed provider rejects that protection; Stream 04 is the configured default, not a claim about live playback. No external requests on the watch page before the profile is confirmed, from Kids profiles, or for upcoming films.
- Reduced the Watch header spacing and title size, compacted the stream selector, constrained desktop player height, and moved season choices below the player. The player scales to mobile width.
- Removed unverified live-catalogue, automatic-refresh, theatrical and streaming claims; direct watch links for unreleased movies show an availability notice instead of sending people to an external player. Removed the Kids home hero's fallback to unfiltered slides.

## Remaining issues

1. **Episode metadata:** Chibi’s live catalogue showed only two seasons and eight first-season entries; several entries use generic names and sample dates. Replace generated records with licensed/reliable metadata before promising complete coverage.
2. **Language preferences:** The profile saves language selections, but the UI does not translate. Implement translations or label the selector accordingly.
3. **Takedown contact:** The DMCA page describes a notice but gives no submission email or form. Add a verified, monitored owner contact before inviting notices.
4. **Search discovery:** Production returned 404 for both sitemap.xml and robots.txt. Add discoverability metadata if public indexing is intended, after deciding what routes should be indexed.
5. **Playback:** Local browser tests intercept providers and do not demonstrate delivery, first frame, regional access, or behavior in Brave. Test released content you are authorized to embed across real devices. Do not disable popup or top-navigation protections to make an embed work.
