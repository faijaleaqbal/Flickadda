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

## Catalogue backups and monitoring

Run the backup from the active release. Use a directory readable only by the backup account. The archive contains the release commit, tracked catalogue data, current ranked JSON, and a template with environment variable names only. It contains no real environment files or account database.

```sh
sudo install -o flickadda -g flickadda -d -m 0700 /var/backups/flickadda
cd /srv/flickadda/current
sudo -u flickadda env RANKED_INDEX_DIR=/var/lib/flickadda/ranked/current \
  bash scripts/backup-catalogue.sh /var/backups/flickadda
```

If the timer is not installed, omit RANKED_INDEX_DIR to back up the bundled indexes. Copy the archive and checksum to an owner-controlled private backup location. Back up the account SQLite database separately with the SQLite online backup API or during a stopped-service maintenance window. Never package it with a catalogue archive.

Restore into a fresh staging directory. The checksum file should come from the same trusted backup location.

```sh
cd /var/backups/flickadda
archive=flickadda-catalogue-REPLACE.tar.gz
sha256sum -c "$archive.sha256"
restore=$(mktemp -d /var/lib/flickadda/ranked/generations/restore.XXXXXXXX)
tar -xzf "$archive" -C "$restore"
node --experimental-strip-types /srv/flickadda/current/scripts/check-ranked-release.mjs "$restore/ranked-active"
cat "$restore/COMMIT"
```

For catalogue recovery, restore the recorded commit from Git and use the release commands in [deploy.md](deploy.md). For ranked-only recovery, have flickadda own the restore generation. Run the ranked rollback commands above with the validated absolute path ending in /ranked-active in place of the previous pointer. Leave the current generation available until /health is confirmed. Recover real environment values separately from the owner's secret store.

Configure an external HTTPS GET for /health every five minutes. Alert after two consecutive errors, timeouts, or non-200 responses. If the monitor supports response assertions, check for status ok. Send a test alert and confirm the recovery notification.

Enable the CloudWatch Agent on the EC2 instance with the CloudWatchAgentServerPolicy instance role. Collect disk_used_percent for / and the data mount, and mem_used_percent for the host at 60-second intervals. Create SNS-backed alarms for disk at 80% for 15 minutes and 90% for five minutes, and memory at 85% for 15 minutes and 95% for five minutes. Use the published CWAgent dimensions for the instance and mounts, enable missing-metric alerts, confirm the SNS subscription, and test delivery. Review HTTP status, last successful index generation, disk and memory after the first timer run. [CloudWatch agent metrics](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/metrics-collected-by-CloudWatch-agent.html)
