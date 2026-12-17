# Deploy MovieDekho from main

The owner runs the following on the AWS host after merging the production PR. These commands assume Linux, systemd, Caddy, and Node.js 24 or later. The example checkout is /srv/moviedekho/repo. Replace that path once throughout these instructions if the host uses a different directory. Run the Git and npm commands as the deployment user who owns /srv/moviedekho.

## Initial host setup

Keep account data outside the code and index directories. The commands assume the service runs as moviedekho. If the service already uses a different user, use that account throughout.

```sh
sudo install -d -o moviedekho -g moviedekho -m 0750 /var/lib/moviedekho /var/lib/moviedekho/account /var/lib/moviedekho/ranked
sudo install -d -m 0750 /etc/moviedekho
sudo install -d -m 0755 /etc/systemd/system/moviedekho.service.d
sudoedit /etc/moviedekho/app.env
sudo chmod 0600 /etc/moviedekho/app.env
```

Set these values in the service environment file. Retain the host's existing auth and mail configuration where applicable.

```ini
MOVIDEKHO_ORIGIN=https://flickadda.duckdns.org
MOVIDEKHO_DATA_DIR=/var/lib/moviedekho/account
MOVIDEKHO_TRUST_REAL_IP=1
HOSTNAME=127.0.0.1
PORT=3000
```

Keep the release worktree free of private environment files. Third-party credentials belong in the service environment, and the post-build check removes Next.js dotenv copies from the standalone output. Migrate any existing .account-data directory first during a maintenance window. Stop the service before moving the database and its WAL files. Keep a copy until signed-in persistence has passed. Configure Caddy to proxy to 127.0.0.1:3000 and overwrite the client IP header. With a direct Caddy-to-Node connection, set header_up X-Real-IP {remote_host} in the reverse_proxy block and do not expose port 3000 publicly. Keep the application port private.

For cast headshot enrichment, also configure TMDB_API_KEY in /etc/moviedekho/app.env using the same key as /etc/moviedekho/ranked.env.

Run sudoedit /etc/systemd/system/moviedekho.service.d/release.conf and add the following. Use the absolute Node binary from command -v node if it differs.

```ini
[Service]
WorkingDirectory=/srv/moviedekho/current
EnvironmentFile=/etc/moviedekho/app.env
ExecStart=
ExecStart=/usr/bin/node .next/standalone/server.js
```

## Deploy

Merge the PR on GitHub. Build a detached copy of main while the running release keeps its own build files.

```sh
set -eu
cd /srv/moviedekho/repo
git switch main
git pull --ff-only origin main
commit=$(git rev-parse HEAD)
release="/srv/moviedekho/releases/$commit-$(date +%s)"
mkdir -p /srv/moviedekho/releases
git worktree add --detach "$release" "$commit"
cd "$release"
npm ci --include=dev
MOVIDEKHO_ORIGIN=https://flickadda.duckdns.org npm run build
if [ -L /srv/moviedekho/current ]; then readlink -f /srv/moviedekho/current > /srv/moviedekho/previous-release; fi
ln -s "$release" "/srv/moviedekho/.next-$commit"
mv -Tf "/srv/moviedekho/.next-$commit" /srv/moviedekho/current
sudo systemctl daemon-reload
sudo systemctl restart moviedekho.service
curl -fsS --retry 12 --retry-connrefused --retry-delay 2 http://127.0.0.1:3000/health
curl -fsS https://flickadda.duckdns.org/health
```

Both endpoints must return HTTP 200 with status ok and the commit printed by git rev-parse HEAD. Check that all eight index counts meet the production minimums. The npm postbuild step copies the generated static assets and the public directory into the standalone release. On the public homepage, check that a linked stylesheet and a poster return HTTP 200 with the expected content types. Run the baseline checks in [production.md](production.md). If a check fails, review sudo journalctl -u moviedekho.service -n 100 --no-pager and roll back.

## Roll back

Keep at least the previous release. Use its commit, rebuild it in a fresh directory, and restart. This does not touch the account database. If a new ranked generation caused the failure, restore the previous ranked pointer first as described in [production.md](production.md).

```sh
set -eu
previous=$(cat /srv/moviedekho/previous-release)
commit=$(git -C "$previous" rev-parse HEAD)
release="/srv/moviedekho/releases/rollback-$commit-$(date +%s)"
git -C /srv/moviedekho/repo worktree add --detach "$release" "$commit"
cd "$release"
npm ci --include=dev
MOVIDEKHO_ORIGIN=https://flickadda.duckdns.org npm run build
# Older releases may predate asset packaging in npm postbuild.
[ -d .next/standalone/public ] || cp -a public .next/standalone/
[ -d .next/standalone/.next/static ] || cp -a .next/static .next/standalone/.next/
ln -s "$release" "/srv/moviedekho/.rollback-$commit"
mv -Tf "/srv/moviedekho/.rollback-$commit" /srv/moviedekho/current
sudo systemctl restart moviedekho.service
curl -fsS --retry 12 --retry-connrefused --retry-delay 2 http://127.0.0.1:3000/health
curl -fsS https://flickadda.duckdns.org/health
```

If the rollback predates /health, use curl -fsS https://flickadda.duckdns.org/api/list?type=movie instead and verify the expected commit on disk. Record the rollback commit in the deployment log.

## Migrating a host from the earlier brand name

This release renames every environment variable, cookie, browser storage key, systemd unit, service account and data directory to the MovieDekho spelling. Before restarting the service on a host created with the earlier brand, update the environment file keys to MOVIDEKHO_ORIGIN, MOVIDEKHO_DATA_DIR, MOVIDEKHO_TRUST_REAL_IP and MOVIDEKHO_ALLOW_GUEST (plus MOVIDEKHO_BUILD_COMMIT or MOVIDEKHO_RANKED_STATE where used), and point MOVIDEKHO_DATA_DIR at the existing account directory so the existing accounts.sqlite stays in use. If MOVIDEKHO_DATA_DIR is unset, production logs a warning and falls back to ./.account-data, which starts an empty account database. Rename the corresponding /etc, /var/lib, /var/backups and /srv paths and the systemd unit and ranked timer to moviedekho as shown above, then run sudo systemctl daemon-reload. Browser-side session, locale and guest library keys are also renamed.
