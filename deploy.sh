#!/bin/bash
#
# Pre-deploy sanity check for the two published sites.
#
# What actually ships:
#   docs/   -> https://atlas-nexus-69o.pages.dev/   (the infrastructure map)
#   solar/  -> https://atlas-solar.pages.dev/       (the PV estimator)
# The root index.html + js/ app is NOT published; it is the local prototype.
#
# This script used to check only that prototype, so a broken docs/app.js
# passed every gate, and it then ran `git add -A` and pushed straight to main.
# It now validates what ships, and pushing is opt-in.
#
# Usage:
#   ./deploy.sh            validate only (default)
#   ./deploy.sh --push     validate, then commit the published trees and push

set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
PUSH=0
BRANCH="${DEPLOY_BRANCH:-}"

for arg in "$@"; do
  case "$arg" in
    --push) PUSH=1 ;;
    -h|--help) sed -n '2,16p' "$0"; exit 0 ;;
    *) echo "unknown argument: $arg" >&2; exit 2 ;;
  esac
done

fail=0
note() { echo "  ok  $1"; }
bad()  { echo "  FAIL $1" >&2; fail=1; }

echo "── Atlas deploy sanity check ──"

# 1. Entry files of the trees that are actually published.
echo ""
echo "Published entry files:"
for f in \
  "$ROOT/docs/index.html"  "$ROOT/docs/app.js"  "$ROOT/docs/countries.config.js" \
  "$ROOT/docs/style.css" \
  "$ROOT/solar/index.html" "$ROOT/solar/app.js" "$ROOT/solar/style.css"; do
  if [[ -f "$f" ]]; then note "${f#$ROOT/}"; else bad "MISSING ${f#$ROOT/}"; fi
done

# 2. Syntax-check every shipped script. This is the gate that was missing:
#    a syntax error in docs/app.js blanks the map and nothing caught it.
echo ""
echo "JavaScript syntax:"
if command -v node >/dev/null 2>&1; then
  while IFS= read -r js; do
    if node --check "$js" >/dev/null 2>&1; then note "${js#$ROOT/}"; else bad "syntax error in ${js#$ROOT/}"; fi
  done < <(find "$ROOT/docs" "$ROOT/solar" "$ROOT/js" -name '*.js' ! -name '*.test.mjs' ! -path '*/node_modules/*' 2>/dev/null | sort)
else
  echo "  --  node not found; skipped (install node to enable this gate)"
fi

# 3. Every served GeoJSON must parse. A truncated write makes the layer vanish
#    silently, since the loader catches the error and substitutes an empty set.
echo ""
echo "Served GeoJSON:"
SERVED_DIR="$ROOT/docs/data"
GEOJSON_COUNT=0
if [[ -d "$SERVED_DIR" ]]; then
  while IFS= read -r gj; do
    GEOJSON_COUNT=$((GEOJSON_COUNT + 1))
    if ! python3 -c "import json,sys; json.load(open(sys.argv[1]))" "$gj" 2>/dev/null; then
      bad "invalid JSON: ${gj#$ROOT/}"
    fi
  done < <(find "$SERVED_DIR" -name '*.geojson' | sort)
  if (( GEOJSON_COUNT == 0 )); then
    bad "no GeoJSON under ${SERVED_DIR#$ROOT/}"
  else
    note "${SERVED_DIR#$ROOT/} — $GEOJSON_COUNT files, all valid JSON"
  fi
  if (( GEOJSON_COUNT < 8 )); then
    echo "  WARN expected >= 8 GeoJSON files, found $GEOJSON_COUNT" >&2
  fi
else
  bad "missing ${SERVED_DIR#$ROOT/}"
fi

echo ""
if (( fail )); then
  echo "Sanity check FAILED — not deploying." >&2
  exit 1
fi
echo "Sanity check passed."

if (( ! PUSH )); then
  echo ""
  echo "Validate-only run; nothing committed or pushed. Re-run with --push to deploy."
  exit 0
fi

# 4. Deploy. Stage only the published trees — `git add -A` swept up whatever
#    happened to be dirty, including scratch files and half-finished work.
cd "$ROOT"
if [[ -z "$BRANCH" ]]; then
  BRANCH="$(git rev-parse --abbrev-ref HEAD)"
fi
echo ""
echo "Staging docs/ solar/ for branch '$BRANCH'..."
git add -- docs solar

if git diff --cached --quiet; then
  echo "Nothing to deploy — docs/ and solar/ are unchanged."
  exit 0
fi

echo ""
git diff --cached --stat
echo ""
read -r -p "Commit and push the above to '$BRANCH'? [y/N] " reply
if [[ "${reply,,}" != "y" ]]; then
  echo "Aborted; changes left staged."
  exit 1
fi

git commit -m "Deploy: update Atlas sites $(date +%Y-%m-%d)"
git push origin "$BRANCH"

echo ""
echo "Done. Cloudflare Pages builds from '$BRANCH':"
echo "  map   https://atlas-nexus-69o.pages.dev/"
echo "  solar https://atlas-solar.pages.dev/"
