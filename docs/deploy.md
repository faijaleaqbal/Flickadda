# Deploy FlickAdda from main

The owner runs the following on the AWS host after merging the production PR. These commands assume Linux, systemd, Caddy, and Node.js 24 or later. The example checkout is /srv/flickadda/repo. Replace that path once throughout these instructions if the host uses a different directory. Run the Git and npm commands as the deployment user who owns /srv/flickadda.

## Initial host setup

Keep account data outside the code and index directories. The commands assume the service runs as flickadda. If the service already uses a different user, use that account throughout.

```sh
sudo install -d -o flickadda -g flickadda -m 0750 /var/lib/flickadda /var/lib/flickadda/account /var/lib/flickadda/ranked
sudo install -d -m 0750 /etc/flickadda
sudo install -d -m 0755 /etc/systemd/system/flickadda.service.d
sudoedit /etc/flickadda/app.env
sudo chmod 0600 /etc/flickadda/app.env
```

Set these values in the service environment file. Retain the host's existing auth and mail configuration where applicable.

```ini
FLICKADDA_ORIGIN=https://flickadda.duckdns.org
FLICKADDA_DATA_DIR=/var/lib/flickadda/account
FLICKADDA_TRUST_REAL_IP=1
HOSTNAME=127.0.0.1
PORT=3000
```

Keep the release worktree free of private environment files. Third-party credentials belong in the service environment, and the post-build check removes Next.js dotenv copies from the standalone output. Migrate any existing .account-data directory first during a maintenance window. Stop the service before moving the database and its WAL files. Keep a copy until signed-in persistence has passed. Configure Caddy to proxy to 127.0.0.1:3000 and overwrite the client IP header. With a direct Caddy-to-Node connection, set header_up X-Real-IP {remote_host} in the reverse_proxy block and do not expose port 3000 publicly. Keep the application port private.

For cast headshot enrichment, also configure TMDB_API_KEY in /etc/flickadda/app.env using the same key as /etc/flickadda/ranked.env.

Run sudoedit /etc/systemd/system/flickadda.service.d/release.conf and add the following. Use the absolute Node binary from command -v node if it differs.

```ini
[Service]
WorkingDirectory=/srv/flickadda/current
EnvironmentFile=/etc/flickadda/app.env
ExecStart=
ExecStart=/usr/bin/node .next/standalone/server.js
```

## Deploy

Merge the PR on GitHub. Build a detached copy of main while the running release keeps its own build files.

```sh
set -eu
cd /srv/flickadda/repo
git switch main
git pull --ff-only origin main
commit=$(git rev-parse HEAD)
release="/srv/flickadda/releases/$commit-$(date +%s)"
mkdir -p /srv/flickadda/releases
git worktree add --detach "$release" "$commit"
cd "$release"
npm ci --include=dev
FLICKADDA_ORIGIN=https://flickadda.duckdns.org npm run build
cp -a public .next/standalone/
cp -a .next/static .next/standalone/.next/
if [ -L /srv/flickadda/current ]; then readlink -f /srv/flickadda/current > /srv/flickadda/previous-release; fi
ln -s "$release" "/srv/flickadda/.next-$commit"
mv -Tf "/srv/flickadda/.next-$commit" /srv/flickadda/current
sudo systemctl daemon-reload
sudo systemctl restart flickadda.service
curl -fsS --retry 12 --retry-connrefused --retry-delay 2 http://127.0.0.1:3000/health
curl -fsS https://flickadda.duckdns.org/health
```

Both endpoints must return HTTP 200 with status ok and the commit printed by git rev-parse HEAD. Check that all eight index counts meet the production minimums. Run the baseline checks in [production.md](production.md). If a check fails, review sudo journalctl -u flickadda.service -n 100 --no-pager and roll back.

## Roll back

Keep at least the previous release. Use its commit, rebuild it in a fresh directory, and restart. This does not touch the account database. If a new ranked generation caused the failure, restore the previous ranked pointer first as described in [production.md](production.md).

```sh
set -eu
previous=$(cat /srv/flickadda/previous-release)
commit=$(git -C "$previous" rev-parse HEAD)
release="/srv/flickadda/releases/rollback-$commit-$(date +%s)"
git -C /srv/flickadda/repo worktree add --detach "$release" "$commit"
cd "$release"
npm ci --include=dev
FLICKADDA_ORIGIN=https://flickadda.duckdns.org npm run build
cp -a public .next/standalone/
cp -a .next/static .next/standalone/.next/
ln -s "$release" "/srv/flickadda/.rollback-$commit"
mv -Tf "/srv/flickadda/.rollback-$commit" /srv/flickadda/current
sudo systemctl restart flickadda.service
curl -fsS --retry 12 --retry-connrefused --retry-delay 2 http://127.0.0.1:3000/health
curl -fsS https://flickadda.duckdns.org/health
```

If the rollback predates /health, use curl -fsS https://flickadda.duckdns.org/api/list?type=movie instead and verify the expected commit on disk. Record the rollback commit in the deployment log.
