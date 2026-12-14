# FlickAdda production readiness

## Step 0. Live baseline, December 14, 2026

Starting branch feat/ranked-rails pointed at 6a40a1b. Git verified it is an ancestor of origin/main at c345062, the merge of PR #18. This pass branches from c345062. Deploy a reviewed commit on main.

| Type | Popular | Trending | Top Rated | Latest | Full Library |
|---|---:|---:|---:|---:|---:|
| Movies | 5,000 | 5,000 | 1,050 | 1,126 | 96,986 |
| Shows | 5,000 | 5,000 | 488 | 549 | 21,049 |

All ten live GETs returned HTTP 200. Ranked totals came from /api/list and Full Library totals from the rendered filter result count.

## Daily ranked rebuild

The timer builds into a private generation, logs the funnel to journald, validates all eight files, and swaps a symlink. The application reads the selected generation from disk. The timer never commits or pushes. A failed rebuild leaves the previous generation selected. Full Library and curated fallback metrics ship with the application release.

After [deploying from main](deploy.md), run sudoedit /etc/flickadda/ranked.env and configure TMDB_API_KEY out of band. The service uses that file independently of the application environment.

```sh
sudo chmod 0600 /etc/flickadda/ranked.env
sudo install -o flickadda -g flickadda -d -m 0750 /var/lib/flickadda/ranked/generations
sudo -u flickadda sh -eu -c '
  root=/var/lib/flickadda/ranked
  if [ ! -L "$root/current" ]; then
    seed=$(mktemp -d "$root/generations/seed.XXXXXXXX")
    cp /srv/flickadda/current/src/data/ranked/*.json "$seed/"
    node --experimental-strip-types /srv/flickadda/current/scripts/check-ranked-release.mjs "$seed"
    ln -s "$seed" "$root/current"
  fi
'
sudo install -m 0644 /srv/flickadda/current/deploy/systemd/flickadda-ranked.service /etc/systemd/system/
sudo install -m 0644 /srv/flickadda/current/deploy/systemd/flickadda-ranked.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now flickadda-ranked.timer
sudo systemctl start --no-block flickadda-ranked.service
sudo systemctl list-timers flickadda-ranked.timer
sudo journalctl -u flickadda-ranked.service -n 100 --no-pager
```

Add RANKED_INDEX_DIR=/var/lib/flickadda/ranked/current to /etc/flickadda/app.env after seeding. Restart flickadda.service once and verify curl -fsS https://flickadda.duckdns.org/health. A failed generation leaves its staging directory for inspection.

To revert only the ranked generation, validate and select the previous generation under the rebuild lock.

```sh
sudo -u flickadda bash -euc '
  root=/var/lib/flickadda/ranked
  exec 9>"$root/rebuild.lock"
  flock -x 9
  previous=$(readlink -f "$root/previous")
  node --experimental-strip-types /srv/flickadda/current/scripts/check-ranked-release.mjs "$previous"
  ln -s "$previous" "$root/.rollback-$$"
  mv -Tf "$root/.rollback-$$" "$root/current"
'
curl -fsS https://flickadda.duckdns.org/health
```

Use journalctl -u flickadda-ranked.service for rebuild logs. Configure journald retention under [Journal] in /etc/systemd/journald.conf.d/90-retention.conf, for example SystemMaxUse=500M and MaxRetentionSec=14day. Keep current, previous, and any externally backed-up generations. Review disk usage weekly and prune older unreferenced generations and failed staging directories under the rebuild lock. Rotate the growing detail cache under the same lock when needed. Keep trending-snapshots.json so Trending can compute deltas.
