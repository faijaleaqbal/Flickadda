# MovieDekho production readiness

## Step 0. Live baseline, December 14, 2026

Starting branch feat/ranked-rails pointed at 6a40a1b. Git verified it is an ancestor of origin/main at c345062, the merge of PR #18. This pass branches from c345062. Deploy a reviewed commit on main.

| Type | Popular | Trending | Top Rated | Latest | Full Library |
|---|---:|---:|---:|---:|---:|
| Movies | 5,000 | 5,000 | 1,050 | 1,126 | 96,986 |
| Shows | 5,000 | 5,000 | 488 | 549 | 21,049 |

All ten live GETs returned HTTP 200. Ranked totals came from /api/list and Full Library totals from the rendered filter result count.

## Daily ranked rebuild

The timer builds into a private generation, logs the funnel to journald, validates all eight files, and swaps a symlink. The application reads the selected generation from disk. The timer never commits or pushes. A failed rebuild leaves the previous generation selected. Full Library and curated fallback metrics ship with the application release.

After [deploying from main](deploy.md), run sudoedit /etc/moviedekho/ranked.env and configure TMDB_API_KEY out of band. The ranked service uses that file independently of the application environment. For cast headshot enrichment, also configure the same TMDB_API_KEY in /etc/moviedekho/app.env so the application can make its server-side credits requests.

```sh
sudo chmod 0600 /etc/moviedekho/ranked.env
sudo install -o moviedekho -g moviedekho -d -m 0750 /var/lib/moviedekho/ranked/generations
sudo -u moviedekho sh -eu -c '
  root=/var/lib/moviedekho/ranked
  if [ ! -L "$root/current" ]; then
    seed=$(mktemp -d "$root/generations/seed.XXXXXXXX")
    cp /srv/moviedekho/current/src/data/ranked/*.json "$seed/"
    node --experimental-strip-types /srv/moviedekho/current/scripts/check-ranked-release.mjs "$seed"
    ln -s "$seed" "$root/current"
  fi
'
sudo install -m 0644 /srv/moviedekho/current/deploy/systemd/moviedekho-ranked.service /etc/systemd/system/
sudo install -m 0644 /srv/moviedekho/current/deploy/systemd/moviedekho-ranked.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now moviedekho-ranked.timer
sudo systemctl start --no-block moviedekho-ranked.service
sudo systemctl list-timers moviedekho-ranked.timer
sudo journalctl -u moviedekho-ranked.service -n 100 --no-pager
```

Add RANKED_INDEX_DIR=/var/lib/moviedekho/ranked/current to /etc/moviedekho/app.env after seeding. Restart moviedekho.service once and verify curl -fsS https://moviedekho.me/health. A failed generation leaves its staging directory for inspection.

To revert only the ranked generation, validate and select the previous generation under the rebuild lock.

```sh
sudo -u moviedekho bash -euc '
  root=/var/lib/moviedekho/ranked
  exec 9>"$root/rebuild.lock"
  flock -x 9
  previous=$(readlink -f "$root/previous")
  node --experimental-strip-types /srv/moviedekho/current/scripts/check-ranked-release.mjs "$previous"
  ln -s "$previous" "$root/.rollback-$$"
  mv -Tf "$root/.rollback-$$" "$root/current"
'
curl -fsS https://moviedekho.me/health
```

Use journalctl -u moviedekho-ranked.service for rebuild logs. Configure journald retention under [Journal] in /etc/systemd/journald.conf.d/90-retention.conf, for example SystemMaxUse=500M and MaxRetentionSec=14day. Keep current, previous, and any externally backed-up generations. Review disk usage weekly and prune older unreferenced generations and failed staging directories under the rebuild lock. Rotate the growing detail cache under the same lock when needed. Keep trending-snapshots.json so Trending can compute deltas.

## Catalogue backups and monitoring

Run the backup from the active release. Use a directory readable only by the backup account. The archive contains the release commit, tracked catalogue data, current ranked JSON, and a template with environment variable names only. It contains no real environment files or account database.

```sh
sudo install -o moviedekho -g moviedekho -d -m 0700 /var/backups/moviedekho
cd /srv/moviedekho/current
sudo -u moviedekho env RANKED_INDEX_DIR=/var/lib/moviedekho/ranked/current \
  bash scripts/backup-catalogue.sh /var/backups/moviedekho
```

If the timer is not installed, omit RANKED_INDEX_DIR to back up the bundled indexes. Copy the archive and checksum to an owner-controlled private backup location. Back up the account SQLite database separately with the SQLite online backup API or during a stopped-service maintenance window. Never package it with a catalogue archive.

Restore into a fresh staging directory. The checksum file should come from the same trusted backup location.

```sh
cd /var/backups/moviedekho
archive=moviedekho-catalogue-REPLACE.tar.gz
sha256sum -c "$archive.sha256"
restore=$(mktemp -d /var/lib/moviedekho/ranked/generations/restore.XXXXXXXX)
tar -xzf "$archive" -C "$restore"
node --experimental-strip-types /srv/moviedekho/current/scripts/check-ranked-release.mjs "$restore/ranked-active"
cat "$restore/COMMIT"
```

For catalogue recovery, restore the recorded commit from Git and use the release commands in [deploy.md](deploy.md). For ranked-only recovery, have moviedekho own the restore generation. Run the ranked rollback commands above with the validated absolute path ending in /ranked-active in place of the previous pointer. Leave the current generation available until /health is confirmed. Recover real environment values separately from the owner's secret store.

Configure an external HTTPS GET for /health every five minutes. Alert after two consecutive errors, timeouts, or non-200 responses. If the monitor supports response assertions, check for status ok. Send a test alert and confirm the recovery notification.

Enable the CloudWatch Agent on the EC2 instance with the CloudWatchAgentServerPolicy instance role. Collect disk_used_percent for / and the data mount, and mem_used_percent for the host at 60-second intervals. Create SNS-backed alarms for disk at 80% for 15 minutes and 90% for five minutes, and memory at 85% for 15 minutes and 95% for five minutes. Use the published CWAgent dimensions for the instance and mounts, enable missing-metric alerts, confirm the SNS subscription, and test delivery. Review HTTP status, last successful index generation, disk and memory after the first timer run. [CloudWatch agent metrics](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/metrics-collected-by-CloudWatch-agent.html)

## Contact and canonical domain

Set CONTACT_EMAIL to a monitored mailbox in /etc/moviedekho/app.env and restart moviedekho.service. Contact, DMCA, privacy, and terms use mailto. The former contact form and POST handler are retired. Open each page, check the address, then send an owner-run test email and confirm inbox delivery and replies. Until a mailbox exists on moviedekho.me, keep the working address the host already uses; switch CONTACT_EMAIL only once the new mailbox exists and has been tested.

The canonical origin is https://moviedekho.me. siteOrigin() defaults to it, and robots.txt, sitemap.xml, canonical links and Open Graph tags all follow SITE_ORIGIN. DNS for moviedekho.me is managed at the domain's registrar or DNS provider, not in this repository:

1. Associate a durable public IPv4 address, such as an EC2 Elastic IP. At the DNS provider for moviedekho.me, point the apex A record (@) to that IP and add www as a CNAME to moviedekho.me. Add an AAAA record only when the host has working public IPv6 on ports 80 and 443. Start with a 300-second TTL. Leave the legacy DuckDNS hostname pointing at the same host so the 301 redirect can be served.
2. Confirm DNS with dig +short A moviedekho.me and dig +short CNAME www.moviedekho.me. Allow inbound 80 and 443 to Caddy and keep the Node port private.
3. Set MOVIDEKHO_ORIGIN=https://moviedekho.me in /etc/moviedekho/app.env. Use the same value for the build command in deploy.md and rebuild main to update sitemap, robots and metadata. Add https://moviedekho.me (and https://www.moviedekho.me if the alias is used) to the authorized JavaScript origins of the Google OAuth client when Google sign-in is enabled.
4. Update /etc/caddy/Caddyfile. Keep the new origin serving until its certificate, configuration and app health are verified. Then use a permanent 301 redirect on the legacy host and the www alias. The app itself also returns a 301 from the legacy hostname to the same path and query on https://moviedekho.me (see next.config.ts). Caddy obtains certificates and redirects HTTP automatically. [Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https)

```caddyfile
moviedekho.me {
    encode zstd gzip
    reverse_proxy 127.0.0.1:3000 {
        header_up X-Real-IP {remote_host}
    }
}

www.moviedekho.me {
    redir https://moviedekho.me{uri} 301
}

flickadda.duckdns.org {
    redir https://moviedekho.me{uri} 301
}
```

```sh
sudo caddy validate --config /etc/caddy/Caddyfile
sudo systemctl reload caddy
curl -fsSI http://moviedekho.me
curl -fsS https://moviedekho.me/health
curl -fsSI 'https://flickadda.duckdns.org/movies?sort=top'
curl -fsS https://moviedekho.me/robots.txt
curl -fsS https://moviedekho.me/sitemap.xml
```

Confirm the legacy host answers 301 with Location https://moviedekho.me + the same path and query, and that Open Graph, canonical links, robots.txt and sitemap.xml use the new host. Submit the new sitemap and the change-of-address in Search Console. Signed-in libraries remain in the AWS account database, but the session cookie is host-only, so signed-in users sign in again once on https://moviedekho.me. Guest watchlists, likes and Continue Watching live in browser localStorage, which is scoped to the origin: guest data saved on the legacy hostname does not appear on the new origin. A guest who wants to keep a list can sign in on the legacy origin before the redirect is cut over so the library is merged into a server-side account, then sign in on the new origin. A one-time manual copy of the moviedekho:* localStorage keys from the old origin's devtools console to the new origin is the only other migration path; no automatic export/import is built in.

## Deployment verification

After deploying the merged main commit, compare the public /health commit and counts to the checkout and baseline table. Check the serving process, then run ordinary GETs for the public pages. The local integration tests generate 429 responses without sending traffic to the live site.

```sh
git -C /srv/moviedekho/current rev-parse HEAD
sudo systemctl status moviedekho.service --no-pager
curl -fsS https://moviedekho.me/health
for type in movie tv; do
  for sort in popular trending top-rated latest; do
    curl -fsS "https://moviedekho.me/api/list?type=$type&sort=$sort" |
      node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>{const j=JSON.parse(s);console.log(j.type,j.sort,j.total)})'
  done
done
curl -fsS 'https://moviedekho.me/api/search?q=Inception'
curl -fsS 'https://moviedekho.me/api/list?type=tv&sort=latest&release=upcoming'
curl -fsSI https://moviedekho.me/anime
curl -fsSI https://moviedekho.me/kids
curl -fsSI https://moviedekho.me/
curl -fsS https://moviedekho.me/sitemap.xml
```

In a browser at 360px and 390px, check the home rails, Movies and Shows, sort pills, the Hindi chip, search, a title detail, and guest My List. Confirm add, reload, and remove on My List, a single active sort or tab, no page-wide overflow, an Upcoming badge without votes, and Clayface at 7.7 / 991. Test signed-in My List persistence and Google sign-in with a separate owner-controlled test account. Use the same test mailbox to verify the contact link and replies. The local test suite covers password sign-in and logout, expiry, failed guest-library save recovery, and a guest-to-signed-in merge using a temporary database. No production account was used.

## Data integrity evidence

Run the read-only report with the same inherited response cache for comparable counts.

```sh
node --experimental-strip-types --experimental-loader ./scripts/ts-resolve-loader.mjs   scripts/validate-integrity.mjs --out reports/production-integrity
```

The fresh before and after runs found 9 → 0 stored P0s and 173 → 174 stored P1s. Across the full sampled audit, P0s fell 14 → 5 and P1s changed 178 → 179. The five remaining P0s belong to raw provider latest-feed sample rows. The prior report's 12 curated P0s were not reproduced as the same set. Current checks found eight mismatched curated IDs and the Evolution catalogue ID being mistakenly treated as a TMDB series ID. Removed all eight curated records, verified the TMDB season behind Evolution, and kept the real It's Florida, Man. provider title available under its own identity. There were no stored poster cross-title P0s in the rerun.

All 156 historical cache-gap IDs were present in the library snapshots and matched an official typed TMDB record. Missing metadata was filled where the source supplied it. One row remains undated, eight still have no genre, and three still have no documented language in the backfill. A test verifies coverage for the original 156 IDs. Five newly verified movies and two newly verified shows replace the invalid curated additions and preserve the Full Library totals. Inception now uses Action, Science Fiction, and Crime with United States in the search facets and on detail. The catalogue regression checks preserve Top Rated floors, twelve-language discovery data, ranked uniqueness, and the eight ranked pool sizes.

## Security evidence and owner checks

Local Proxy tests exhausted these one-minute budgets and checked HTTP 429, a positive Retry-After, CSP frame protection, X-Frame-Options, nosniff, and Referrer-Policy. Tests ran entirely locally.

| Route | Per trusted IP | Shared fallback |
|---|---:|---:|
| Search page and search API, separate budgets | 60 | 180 |
| Ranked, latest, and health, separate budgets | 60 | 180 |
| Title API | 120 | 300 |
| Password and Google at the proxy | 20 | 120 |
| Guest sign-in at the proxy | 25 | 120 |

The password handler adds a 15 per-minute email budget and a 15 per trusted IP budget, or 120 when no trusted IP is configured. Account APIs have separate authorization and per-session or guest budgets. Rate limits are in-process and assume the documented single app instance and correct Caddy forwarding.

Live pre-deploy HTTP returned 308 to HTTPS. Live HTTPS returned CSP with frame-ancestors none, nosniff, no-referrer, and X-Frame-Options SAMEORIGIN. The local application sends DENY and strict-origin-when-cross-origin. Review the Caddy response-header overrides and set X-Frame-Options to DENY or leave the app's value intact. Keep the stricter no-referrer policy if it is intentional. Verify the final response with curl -fsSI and do not load-test the live service.

The all-ref Git history scan used Gitleaks 8.30.1 with full redaction and a TMDB-specific rule. It found zero matching literals, and npm audit reported zero high or critical advisories. A scan cannot establish that a key never appeared in external logs, messages, or unfetched history. Treat the previously exposed TMDB key as revoked. The owner must confirm revocation and rotation and update TMDB_API_KEY in /etc/moviedekho/ranked.env. Keep secrets out of Git and the backup archive.

## Mobile and transfer evidence

Chrome, device pixel ratio 1, cold browser contexts. Initial transfer is the sum of Chrome DevTools Network encoded response bytes through 1.2 seconds after DOMContentLoaded. Scrolled transfer is cumulative after a stepped home scroll through the rails and a settle interval. Decimals use 1 KB = 1,000 bytes. The baseline was the live site and the candidate was the local standalone build. Network timing and proxy compression can change these samples.

| Page and viewport | Live baseline initial | Live baseline scrolled | Candidate initial | Candidate scrolled |
|---|---:|---:|---:|---:|
| Home, 360px | 273 KB | 656 KB | 402 KB | 698 KB |
| Home, 390px | 1,139 KB | 1,375 KB | 406 KB | 698 KB |
| Home, 1366px | 557 KB | — | 482 KB | — |
| Movies Full Library, 1366px | 1,295 KB | — | 629 KB | — |

The two mobile widths had no page-wide horizontal overflow across homepage, Movies, Shows, search, title detail, and My List. The inspected sort pills, release buttons, filters, pagination and hero controls were at least 44px. Bottom nav items were 53px high. A guest added Inception, reloaded My List, and removed it at each width. TMDB posters selected w185 and the two featured local catalogue posters have equivalent 185w and 342w WebP candidates. Offscreen posters retain their aspect-ratio placeholders. Hero rotation advanced on a normal connection and paused with Data Saver, simulated 3G, and reduced motion.

The standalone sitemap returned 390 unique public canonicals. Nine routes had Git-derived or verified lastmod timestamps. Individual title dates were omitted where no per-title change record exists. A fixture address rendered a mailto on Contact, DMCA, Privacy, and Terms without submitting a message. Live deployment and real inbox delivery were outside this implementation run.

## Production checklist

| Item | Status | Evidence | Owner action |
|---|---|---|---|
| 0. State and merge | Live baseline verified | Polish PR #18 merged into main at c345062. All ten counts matched the table. | Merge the production-readiness PR and deploy from main. |
| 1. Mobile | Implemented and locally verified | Chrome at 360px and 390px showed no page overflow, 44px inspected controls, 53px bottom navigation, responsive images and a working guest list. | Repeat the mobile smoke checks after deploy. |
| 2. Auth | Automated and local browser checks pass | Isolated SQLite and HTTP handler tests cover password login, logout, expiry, guest migration, failed-write retention and persisted watchlists. Chrome verified guest add, persist and remove. | Verify actual Google sign-in and signed-in cross-device persistence with a throwaway account. |
| 3. Data integrity | Curated P0s resolved | Stored P0 9 → 0, P1 173 → 174. Five raw upstream feed P0s remain. All 156 earlier cache gaps matched typed TMDB records. Full Library totals unchanged. | Confirm Inception facets and details live. Keep auditing upstream feeds. |
| 4. Deploy safety | Implemented and locally verified | Standalone /health returned 200 with commit, eight counts and generation date. Missing or undersized indexes returned 503 and failed validation. Post-build verification checks for copied account data, backups, and dotenv files. Live /health was still 404 before deploy. | Follow deploy.md and verify the merged commit and all counts over HTTPS. |
| 5. Ranked automation | Unit files and installer ready | Publisher rejected a simulated malformed generation and left the previous one selected. No authenticated daily run was attempted locally. | Set TMDB_API_KEY, install and run the timer and verify the first successful funnel and /health. |
| 6. Backup and monitoring | Backup and restore tested locally | Archive checksum passed. Extracted all eight indexes and verified counts and an empty-value env template. | Schedule off-host backups, configure external uptime and CloudWatch alarms, and confirm alert delivery. |
| 7. Security and limits | Local enforcement and live header baseline verified | Local 429 and Retry-After, live HTTP 308 and security headers, zero Gitleaks matches and no high or critical npm advisories. | Confirm TMDB revocation and rotation, verify Caddy trusted headers and align frame policy if required. |
| 8. SEO and trust | Implemented and locally verified | 390 unique sitemap URLs, scoped robots, meta and OG, mailto-only fixture on all four pages. | Set CONTACT_EMAIL and confirm inbox delivery. Optionally buy and switch the domain using the DNS and Caddy steps above. |
| 9. Performance | Local budgets met | Desktop home 482 KB, catalogue 629 KB. Mobile home 402 KB at 360px and 406 KB at 390px. Rotation pauses passed. | Remeasure on the public site after deployment using the same viewport and cold-cache procedure. |

## Final production gaps checklist

### Step 0. Live baseline before edits

The prior checkout was feat/production-readiness at ec2d5ab. Started fix/final-production-gaps from origin/main at c39b972, the PR #19 merge. The live /health returned HTTP 200 with status ok at c39b97244a1ab30e407d9af533e5f8f96ba9c4ba. Ranked totals matched the two live library pages and the eight indexes.

| Type | Popular | Trending | Top Rated | Latest | Full Library |
|---|---:|---:|---:|---:|---:|
| Movies | 5,000 | 5,000 | 1,050 | 1,126 | 96,986 |
| Shows | 5,000 | 5,000 | 488 | 549 | 21,049 |

### Contact configuration

CONTACT_EMAIL is the existing server-side setting. Production startup logs an error identifying the setting and the service environment file when the value is missing or invalid. A local standalone run verified the warning without a configured value. A second run supplied a reserved test fixture and verified a mailto in Contact, DMCA, Privacy, and Terms. No email was sent.

Merge the final gaps PR, then run the [main-only deploy sequence](deploy.md#deploy). Before its service restart, set CONTACT_EMAIL to the monitored inbox in /etc/moviedekho/app.env. If the release is already running, restart after saving the file.

```sh
sudoedit /etc/moviedekho/app.env
sudo systemctl restart moviedekho.service
curl -fsS https://moviedekho.me/health
for path in contact dmca privacy terms; do
  curl -fsS "https://moviedekho.me/$path" | grep -q 'href="mailto:' && printf '%s mailto OK\n' "$path"
done
```

Compare the live /health commit with git -C /srv/moviedekho/current rev-parse HEAD. Test inbox delivery and replies separately using the owner's mailbox.

### Ranked poster evidence

Chrome initially saw only the six eager image elements on each ranked page before the observer ran. The twelve reported show titles were among the offscreen cards. All 160 live top-20 posters decoded after scrolling, with zero image errors. The snapshots already had valid TMDB URLs and curated precedence preserved those URLs. The client had withheld the image element until intersection.

Catalogue and search now keep image elements in the initial markup. The six priority images have responsive preloads, eager loading, and high fetch priority. A fixed 2:3 colour surface replaces letter overlays for known artwork during loading. Below the priority group, a near-viewport observer activates the responsive source. Initials are reserved for missing or failed artwork. The local production recheck found 20 image elements at DOMContentLoaded and 20 real image decodes after scrolling in every ranked view, with zero errors. Desktop initial transfer measured 474 KB for home and 520 KB for Movies Full Library.

| Ranked list | Missing or invalid top-100 paths before | Missing or invalid top-100 paths after | Final top 20 decoded |
|---|---:|---:|---:|
| Movies Popular | 0 | 0 | 20/20 |
| Movies Trending | 0 | 0 | 20/20 |
| Movies Top Rated | 0 | 0 | 20/20 |
| Movies Latest | 0 | 0 | 20/20 |
| Shows Popular | 0 | 0 | 20/20 |
| Shows Trending | 0 | 0 | 20/20 |
| Shows Top Rated | 0 | 0 | 20/20 |
| Shows Latest | 0 | 0 | 20/20 |

No snapshot regeneration was needed. The build validator now reports the missing or invalid count for every ranked top 100 and fails when any count is non-zero.

### Mobile and chip evidence

The Playwright suite runs against a loopback production server, uses fresh guest contexts, and writes screenshots and results.json to reports/mobile by default. Set MOBILE_BASE_URL if the server uses another loopback port, or MOBILE_EVIDENCE_DIR to choose an output folder. Use npx playwright install chromium before npm run test:mobile. Set MOBILE_BROWSER_CHANNEL=chrome to use an installed Chrome. Reported results used Chrome at device pixel ratio 1.

The checks cover page overflow, overlaps in the inspected control groups, 44px targets, bottom navigation, responsive 185-class posters, screenshot geometry and poster slot stability with delayed images. The saved My List card remained visible after reload. Screenshots use the width and view in their filenames.

| View | 360px | 390px |
|---|---|---|
| Homepage rails | Pass | Pass |
| Shows catalogue | Pass | Pass |
| Movies filters and chips | Pass | Pass |
| Shows filters and chips | Pass | Pass |
| Search | Pass | Pass |
| Title detail | Pass | Pass |
| Guest My List | Pass | Pass |

Shows Full Library chips returned **153 Hindi**, **11 Tamil**, and **5 Telugu** at both widths, exactly matching the displayed counts. The selected chip was highlighted. Shows Popular has 41 Hindi and 1 Tamil result. Chips with no matches are omitted, so Telugu is available in Full Library and does not appear in Popular. The Movies Popular Hindi chip still returned 19.

| Step | Status | Evidence | Owner action |
|---|---|---|---|
| 0. Release state | Live baseline verified | The initial main commit and /health both identify c39b972. All ten totals matched. | Deploy the merged main commit for this pass. |
| 1. Contact and DMCA | Local verification passed | Missing CONTACT_EMAIL produced the startup error. All four pages rendered a fixture mailto when configured. | Set CONTACT_EMAIL in /etc/moviedekho/app.env, restart, and test inbox delivery. |
| 2. Shows artwork | Local verification passed | Root cause reproduced live. Final eight top-100 checks are zero and all eight top 20s decoded their real artwork. | Repeat a normal browser scroll through Shows on the new release. |
| 3. Poster first paint | Local verification passed | Eager high-priority responsive preload, 2:3 geometry, stable sizes after delayed decode, and lazy loading below the priority group. | Recheck first paint and scrolling on the deployed site. |
| 4. Mobile | 14 checks passed | Screenshots and results.json cover both widths and all seven views above. | Run a mobile smoke check after deployment. |
| 5. Shows language chips | Local verification passed | Each Full Library chip count matched the returned total at both widths, and Movies Hindi still matched. | Verify chips and highlights on the deployed site. |

Node.js 24, npm run check, and 176 automated tests passed. The local smoke test also verified health, both Full Library totals, exact-first search including Sketch 2024, Inception facets and detail, Upcoming score suppression, Anime/Kids redirects, the Top Rated alias, styled 404, sitemap, and robots.
