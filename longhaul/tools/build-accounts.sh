#!/bin/sh
# Builds the folder Cloudflare publishes for accounts.tophatinteractive.co (the TopHat account page).
#   Cloudflare (Workers Builds) → Build command: sh tools/build-accounts.sh
#   Deploy command: npx wrangler deploy --config wrangler.accounts.jsonc
#   Locally:  sh tools/build-accounts.sh [out-dir]    (default: dist-accounts)
#
# The account page (account/) goes at the site root, with js/auth.js beside it: account.js imports "../js/auth.js",
# which from the root is /js/auth.js. There is no 404.html; wrangler.accounts.jsonc runs it as a single-page app, which
# answers every one-time link (/c-…, /r-…, /m-…) with index.html.
set -eu
cd "$(dirname "$0")/.."
OUT="${1:-dist-accounts}"
rm -rf "$OUT"
mkdir -p "$OUT/js"
cp -R account/. "$OUT/"
cp js/auth.js "$OUT/js/auth.js"
find "$OUT" -name ".DS_Store" -delete
echo "build-accounts: $(find "$OUT" -type f | wc -l | tr -d ' ') files in $OUT"
