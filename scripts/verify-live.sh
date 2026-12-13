#!/usr/bin/env bash
# Verifies the 2026-12-13 fix pass against a DEPLOYED origin.
# Usage: ./scripts/verify-live.sh [origin]      (default https://flickadda.duckdns.org)
# Exits non-zero if any check fails, so it can gate a deploy.
set -u

ORIGIN="${1:-https://flickadda.duckdns.org}"
fail=0
pass() { printf '  ok   %s\n' "$1"; }
bad()  { printf '  FAIL %s\n' "$1"; fail=$((fail + 1)); }

status_of() { curl -s -o /dev/null -w '%{http_code}' --max-time 25 "$1"; }
location_of() { curl -s -o /dev/null -D - --max-time 25 "$1" | tr -d '\r' | awk 'tolower($1)=="location:"{print $2; exit}'; }

echo "== retired sections"
for pair in "/anime /shows" "/anime/anything /shows" "/kids /" "/kids/anything /"; do
  from=${pair% *}; to=${pair#* }
  code=$(status_of "$ORIGIN$from")
  loc=$(location_of "$ORIGIN$from")
  [ "$code" = "301" ] && pass "$from -> 301" || bad "$from returned $code (want 301)"
  case "$loc" in *"$to") pass "$from lands on $to" ;; *) bad "$from lands on ${loc:-<none>} (want $to)" ;; esac
done

echo "== metadata"
title=$(curl -s --max-time 25 "$ORIGIN/" | grep -o '<title>[^<]*</title>' | head -1)
case "$title" in *Anime*) bad "home title still says Anime: $title" ;; *"Web Series Catalogue"*|*"Movies &"*) pass "home title: $title" ;; *) bad "unexpected home title: $title" ;; esac

echo "== no anime/kids copy on public pages"
for path in "/" "/movies" "/shows" "/search?q=Inception" "/privacy"; do
  hits=$(curl -s --max-time 30 "$ORIGIN$path" | grep -o -i 'anime\|kids' | wc -l | tr -d ' ')
  [ "$hits" = "0" ] && pass "$path clean" || bad "$path has $hits anime/kids matches"
done

echo "== sitemap"
sitemap=$(curl -s --max-time 40 "$ORIGIN/sitemap.xml")
count=$(printf '%s' "$sitemap" | grep -c '<loc>' | tr -d ' ')
retired=$(printf '%s' "$sitemap" | grep -c 'duckdns.org/anime\|duckdns.org/kids' | tr -d ' ')
[ "$retired" = "0" ] && pass "sitemap has $count URLs, no /anime or /kids" || bad "sitemap still lists $retired retired URLs"

echo "== search"
check_search() {
  q="$1"; want="$2"
  body=$(curl -s --max-time 90 -G "$ORIGIN/api/search" --data-urlencode "q=$q" --data-urlencode "type=all")
  case "$body" in *"$want"*) pass "search '$q' finds $want" ;; *) bad "search '$q' does not return $want" ;; esac
}
check_search "Inception" '"Inception"'
check_search "Sketch 2024" '"Sketch"'
check_search "Criminal Minds: Evolution" '"Criminal Minds"'
check_search "Marcos" '"Marcos'
check_search "Chefs Ahoy" '"Chefs Ahoy"'

echo "== invalid sort"
code=$(status_of "$ORIGIN/movies?sort=top-rated")
case "$code" in 301|302|307|308) pass "invalid sort redirects ($code)" ;; *) bad "invalid sort returned $code (want a 3xx)" ;; esac

echo
if [ "$fail" -eq 0 ]; then
  echo "ALL LIVE CHECKS PASSED"
else
  echo "$fail LIVE CHECK(S) FAILED"
fi
exit $([ "$fail" -eq 0 ] && echo 0 || echo 1)
