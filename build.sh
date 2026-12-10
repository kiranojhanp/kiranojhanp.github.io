#!/usr/bin/env bash
# Build orchestrator. Owns the filesystem lifecycle; scripts/build.js owns rendering.
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$root"

if [ ! -d node_modules ]; then
  echo "error: dependencies are not installed. Run: npm ci" >&2
  exit 1
fi

rm -rf _site
mkdir -p _site

node scripts/build.js

echo
echo "Built:"
find _site -name '*.html' | sort | sed 's|^_site|  |'
echo
echo "Preview: npm run serve"
