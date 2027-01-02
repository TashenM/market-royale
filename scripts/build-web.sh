#!/usr/bin/env bash
# Packs web/ for publishing: all scripts into js/app.js, smaller styles, and no sample data. Run after js/config.js is written.
set -euo pipefail
cd "${1:-web}"
ESBUILD="${ESBUILD:-npx --yes esbuild@0.25.12}"
grep -q "demo: false" js/config.js && echo "export const demo = {};" > js/demo.js
$ESBUILD js/app.js --bundle --minify --format=esm --target=es2021,safari15 --outfile=/tmp/app.js
$ESBUILD css/app.css --minify --target=safari15 --outfile=/tmp/app.css
test "$(wc -c < /tmp/app.js)" -gt 100000   # never publish an empty page
rm -f js/*.js
mv /tmp/app.js js/app.js
mv /tmp/app.css css/app.css
echo "Packed: $(gzip -9c js/app.js | wc -c) bytes of script, $(gzip -9c css/app.css | wc -c) bytes of styles"
