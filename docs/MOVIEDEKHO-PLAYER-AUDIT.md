# MovieDekho player and release audit

Baseline: `32e92fb` on `main`. This checkout integrates the eleven NextMax player slots on the existing MovieDekho watch page. It does not download, proxy, or host video.

## Findings and fixes

| Finding | Result |
| --- | --- |
| All 11 buttons rendered the same local demo with a fake time counter | Removed the demo route and wired one on-demand third-party iframe to the selected provider. The UI never claims the video is playing based on iframe load. |
| Several movie and TV templates did not match the reference | Compared all 11 movie and all 11 TV iframe paths against the public NextMax watch UI. Kept MovieDekho colors and disabled autoplay/auto-next flags where the reference exposed relevant parameters. |
| Visiting a watch page fabricated 12% watch progress | Removed automatic writes. Previous local records are left intact. Third-party playback is not reported as local resume progress. |
| Invalid seasons and episode numbers fell back to episode 1 silently | Explicit invalid or duplicate TV parameters now return 404. Changing a valid episode/season closes the previous embed. |
| Kids profiles could reach unrestricted external embeds | The local Kids profile no longer renders external players or provider buttons, including from direct watch links. This is a display rule, not parental authentication. |
| Profile Continue used inadequately validated navigation input | Continue accepts only same-site paths; unexpected destinations fall back to Home. |
| Repository CI targeted `master`, whereas the default branch is `main` | CI now tests `main` on PRs and pushes. Route types are generated before TypeScript checks to avoid stale generated files. |
| npm reported one critical advisory group and one low advisory group | Applied compatible transitive lockfile updates for cross-spawn and minimatch. |

## Verification

- `npm ci`, `npm run check` (lint, typecheck, 12 mapping tests and production build), `npm audit`, and `npm audit --omit=dev`.
- Browser smoke uses a running MovieDekho production build and intercepts provider traffic with a fixture. Run `node scripts/player-browser-smoke.mjs` with Playwright and Chromium available (set `PLAYWRIGHT_MODULE` if installed outside the project; set `MOVIDEKHO_URL` to the local server URL, default `http://127.0.0.1:3117`). The smoke covers all 11 movie and TV switches at 390px and 1440px, reload, close, episode navigation, invalid URLs, local progress, and Kids mode.
- Reference: [NextMax movie](https://www.nextmax.me/watch/movie/969681) and [NextMax TV](https://www.nextmax.me/watch/tv/2734?season=1&episode=1). Reference checks verified embed URL shapes, not actual video delivery.

## Open before a public release

- Test real playback with content you have permission to embed, on target devices and regions. Providers can reject sandboxed embedding, change hosts, or return their own error page; keep popup and top-level navigation restrictions in place. Do not infer first-frame playback, subtitles, audio languages, quality, or uptime from these tests.
- The catalogue is static and several TV season/episode records are generated samples. Connect reliable episode metadata before promising complete TV coverage. The existing unused intro endpoint returns a heuristic, not actual intro timings; don't wire it to a real seek control as-is.
- Lint still flags unoptimized native images. These are existing performance warnings, not build errors. Movie/show availability and catalogue accuracy were not audited title by title.
