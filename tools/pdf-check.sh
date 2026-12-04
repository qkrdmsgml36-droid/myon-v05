#!/bin/sh
# Offline verification for the v0.6 doctor summary.
#   ./tools/pdf-check.sh
# Compiles the pure modules to .check-build/ (AsyncStorage stubbed, no device
# involved), runs the checks, and writes HTML previews to out/.
set -e
cd "$(dirname "$0")/.."

NODE_BIN=${NODE_BIN:-node}
TSC=node_modules/typescript/bin/tsc

rm -rf .check-build
"$NODE_BIN" "$TSC" src/doctorReport.ts src/insights.ts src/menopause.ts src/i18n.ts src/theme.ts src/store.ts tools/preview.ts \
  --outDir .check-build --rootDir . --module commonjs --target es2019 \
  --moduleResolution node --esModuleInterop --skipLibCheck --strict

# The only native dependency the pure modules touch at import time.
mkdir -p .check-build/node_modules/@react-native-async-storage/async-storage
cat > .check-build/node_modules/@react-native-async-storage/async-storage/package.json <<'JSON'
{ "name": "@react-native-async-storage/async-storage", "version": "0.0.0-stub", "main": "index.js" }
JSON
cat > .check-build/node_modules/@react-native-async-storage/async-storage/index.js <<'JS'
// Stub for the offline check: the report never reads or writes storage.
const memory = new Map();
module.exports = {
  default: {
    getItem: async (k) => (memory.has(k) ? memory.get(k) : null),
    setItem: async (k, v) => void memory.set(k, v),
    removeItem: async (k) => void memory.delete(k),
    getAllKeys: async () => [...memory.keys()],
    multiRemove: async (keys) => keys.forEach((k) => memory.delete(k)),
  },
};
module.exports.__esModule = true;
JS

"$NODE_BIN" .check-build/tools/preview.js
