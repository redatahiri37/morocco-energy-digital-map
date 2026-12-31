#!/usr/bin/env bash
# Stages the public files of solar.wattu.org in ./_site, for the deploy and
# for the pull request previews (.github/workflows/solar.yml). Only what the
# page loads: keeps the Worker source, tests and notes off the public site.
#   GITHUB_SHA=<commit> bash scripts/stage-solar.sh
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir _site
cp solar/index.html solar/engine.js solar/pumping.js solar/app.js solar/copro.js solar/ar.js solar/analytics.js solar/style.css \
   solar/brand.css solar/mark.svg solar/favicon.svg \
   solar/pages.css solar/robots.txt solar/_headers _site/
# Search engine ownership proofs (Google Search Console, Bing
# Webmaster Tools): they must stay at the site root for good.
cp solar/google2c002ad2b9798cb9.html solar/BingSiteAuth.xml _site/
cp -r solar/fonts _site/fonts
cp -r solar/vendor _site/vendor
cp -r solar/installers _site/installers
cp -r solar/.well-known _site/.well-known
# The chat assistant prototype, reached by a private link (noindex).
cp -r solar/chat _site/chat
# The solar pumping simulator for farmers (its tests stay out).
mkdir _site/pompage
cp solar/pompage/index.html solar/pompage/pompage.js solar/pompage/pompage.css _site/pompage/
# City list for « Choisissez votre ville » when an address is not found
mkdir _site/data
cp solar/data/cities.json _site/data/
# New asset URLs on every deploy: Cloudflare's browser cache would
# otherwise serve the previous style.css / app.js with the new page.
V="${GITHUB_SHA::8}"
sed -i -E 's#((href|src)="(style\.css|brand\.css|engine\.js|copro\.js|ar\.js|app\.js|analytics\.js))"#\1?v='"$V"'"#g' _site/index.html
test "$(grep -c "?v=$V" _site/index.html)" -eq 7
sed -i -E 's#((href|src)="(\.\./style\.css|\.\./brand\.css|chat\.css|chat\.js))"#\1?v='"$V"'"#g' _site/chat/index.html
test "$(grep -c "?v=$V" _site/chat/index.html)" -eq 4
sed -i -E 's#((href|src)="(\.\./style\.css|\.\./brand\.css|\.\./engine\.js|\.\./pumping\.js|pompage\.css|pompage\.js))"#\1?v='"$V"'"#g' _site/pompage/index.html
test "$(grep -c "?v=$V" _site/pompage/index.html)" -eq 6
