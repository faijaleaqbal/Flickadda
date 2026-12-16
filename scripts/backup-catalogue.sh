#!/usr/bin/env bash
set -euo pipefail
umask 077

dest=${1:?Usage: backup-catalogue.sh BACKUP_DIRECTORY}
mkdir -p -- "$dest"
dest=$(cd "$dest" && pwd -P)
stage=$(mktemp -d "$dest/.backup.XXXXXXXX")
ranked=$(cd "${RANKED_INDEX_DIR:-src/data/ranked}" && pwd -P)
node --experimental-strip-types scripts/check-ranked-release.mjs "$ranked"

git archive HEAD src/data .env.example | tar -xf - -C "$stage"
# Keep the variable names and discard every configured default.
sed -nE 's/^([A-Z_][A-Z0-9_]*)=.*/\1=/p' "$stage/.env.example" > "$stage/env.template"
rm -- "$stage/.env.example"
git rev-parse HEAD > "$stage/COMMIT"
mkdir "$stage/ranked-active"
cp -- "$ranked"/*-movie.json "$ranked"/*-tv.json "$stage/ranked-active/"
archive="$dest/moviedekho-catalogue-$(date -u +%Y%m%dT%H%M%SZ)-${stage##*.}.tar.gz"
tar -czf "$archive.part" -C "$stage" COMMIT env.template src ranked-active
tar -tzf "$archive.part" >/dev/null
mv -- "$archive.part" "$archive"
(cd "$dest" && sha256sum "${archive##*/}") > "$archive.sha256"
find "$stage" -depth -delete
printf '%s\n' "$archive"
