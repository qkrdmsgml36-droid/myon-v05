#!/bin/sh
# Serve the built web app from a local HTTP server and run the four-language
# browser check against it.   ./tools/run-e2e.sh [out-dir]
# The server only lives for the length of this script; nothing is deployed.
set -e
APP_DIR=$(cd "$(dirname "$0")/.." && pwd)
OUT_DIR=${1:-$APP_DIR/browser/myon-multilang}

# The sandboxed chromium needs the pre-extracted system libraries.
export LD_LIBRARY_PATH=/workspace/work/.tmp-chrome/root/usr/lib/x86_64-linux-gnu:/workspace/work/.tmp-chrome/root/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}

SERVE_ROOT=$(mktemp -d)
mkdir -p "$SERVE_ROOT/myon-v05"
ln -s "$APP_DIR/docs/app" "$SERVE_ROOT/myon-v05/app"
mkdir -p "$OUT_DIR"

cd "$SERVE_ROOT"
python3 -m http.server 8765 >/tmp/myon-httpd.log 2>&1 &
SRV=$!
cleanup() { kill "$SRV" 2>/dev/null || true; rm -rf "$SERVE_ROOT"; }
trap cleanup EXIT INT TERM

i=0
while [ $i -lt 40 ]; do
  if curl -sf -o /dev/null http://127.0.0.1:8765/myon-v05/app/; then break; fi
  i=$((i + 1))
  sleep 0.25
done
echo "server: $(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8765/myon-v05/app/)"

python3 "$APP_DIR/tools/i18n-e2e.py" http://127.0.0.1:8765/myon-v05/app/ "$OUT_DIR"
