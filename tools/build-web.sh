#!/bin/sh
# Build the MYON web app (PWA) into docs/app/ for GitHub Pages.
#   ./tools/build-web.sh
# The store-review pages at the site root (privacy.html, terms.html, app-ads.txt)
# are never touched: only docs/app/ is replaced.
set -e
cd "$(dirname "$0")/.."

NODE_BIN=${NODE_BIN:-node}
export PATH="$(dirname "$NODE_BIN"):$PATH"

rm -rf .web-build
"$NODE_BIN" node_modules/expo/bin/cli export --platform web --output-dir .web-build --clear
python3 tools/build-web.py .web-build
