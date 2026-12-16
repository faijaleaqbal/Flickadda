#!/usr/bin/env bash
set -euo pipefail

: "${TMDB_API_KEY:?TMDB_API_KEY is required}"
state=${MOVIDEKHO_RANKED_STATE:-/var/lib/moviedekho/ranked}
mkdir -p "$state/generations" "$state/cache"
exec 9>"$state/rebuild.lock"
flock -n 9 || { echo "A ranked rebuild is already running" >&2; exit 1; }
stage=$(mktemp -d "$state/generations/.build.XXXXXXXX")
pointer="$state/.current.${stage##*.}"
trap 'rm -f -- "$pointer"' EXIT

seed=src/data/ranked
if [[ -d "$state/current" ]]; then seed="$state/current"; fi
npm run ranked:build -- --seed-index "$seed" --out "$stage" \
  --cache "$state/cache/tmdb-cache.jsonl" --metrics "$stage/tmdbMetrics.generated.ts"
node --experimental-strip-types scripts/check-ranked-release.mjs "$stage"

generation="$state/generations/$(date -u +%Y%m%dT%H%M%SZ)-${stage##*.}"
mv -- "$stage" "$generation"
if [[ -L "$state/current" ]]; then
  previous=$(readlink -f "$state/current")
  ln -s "$previous" "$pointer"
  mv -Tf -- "$pointer" "$state/previous"
fi
ln -s "$generation" "$pointer"
mv -Tf -- "$pointer" "$state/current"
printf 'Published ranked generation %s\n' "$generation"
