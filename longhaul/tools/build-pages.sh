#!/bin/sh
# Builds the folder Cloudflare publishes for longhaul.tophatinteractive.co (wrangler.jsonc: assets from dist/).
#   Cloudflare (Workers Builds) → Build command: sh tools/build-pages.sh   Deploy command: npx wrangler deploy
#   Locally:  sh tools/build-pages.sh [out-dir]    (default: dist)
#
# Only what the game loads at runtime is copied. This is an allowlist on purpose: story scripts (spoilers),
# supabase SQL, tests, dev pages, tools and notes stay in the repo and never become downloadable. Anything new
# the game needs at runtime has to be added to PUBLIC (whole folders) or RUNTIME_FILES (single files) below.
set -eu
cd "$(dirname "$0")/.."
OUT="${1:-dist}"

PUBLIC="index.html 404.html _redirects _headers sw.js install.js manifest.webmanifest manifest-ios.webmanifest
        assets audio css download icons js textures vendor"

rm -rf "$OUT"
mkdir -p "$OUT"
for p in $PUBLIC; do
  if [ -e "$p" ]; then cp -R "$p" "$OUT/"; else echo "build-pages: missing $p" >&2; exit 1; fi
done

# Single files the game fetches from otherwise-private folders. The Way Back loads its script at runtime
# (js/campaign/v2/data.js), so that one file is public; the rest of story/ (drafts, bible, recording manifest) is not.
RUNTIME_FILES="story/campaign-v2/campaign_data.json"
for f in $RUNTIME_FILES; do
  if [ -f "$f" ]; then mkdir -p "$OUT/$(dirname "$f")"; cp "$f" "$OUT/$f"; else echo "build-pages: missing $f" >&2; exit 1; fi
done

# Desktop installers are served from GitHub Releases (each is over Pages' 25 MB file limit).
rm -rf "$OUT/download/downloads"
find "$OUT" -name ".DS_Store" -delete

# Pages rejects any single file over 25 MiB; fail here with a clear message instead of mid-deploy.
big=$(find "$OUT" -type f -size +25M)
if [ -n "$big" ]; then echo "build-pages: files over Cloudflare Pages' 25 MiB limit:" >&2; echo "$big" >&2; exit 1; fi

echo "build-pages: $(find "$OUT" -type f | wc -l | tr -d ' ') files, $(du -sh "$OUT" | cut -f1) in $OUT"
