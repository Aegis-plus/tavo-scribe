#!/usr/bin/env bash
# Packs plugin/ into dist/scribe-<version>.tpg and writes the release notes next to it.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./plugin/manifest.json').version")
file="$PWD/dist/scribe-$version.tpg"
rm -rf dist && mkdir dist
(cd plugin && zip -qrX "$file" manifest.json entry.js cover.png icons locales ui)
node - > dist/notes.md <<'JS'
const key = require('./plugin/manifest.json').releaseNotes.$t;
const text = (l) => require('./plugin/locales/' + l + '.json')[key];
console.log(`${text('en')}\n\n**Bahasa Indonesia**\n\n${text('id')}\n\n---\n\nDownload the \`.tpg\` file below, then in Tavo open **More → Plugins → Install → Import plugin from file**.`);
JS
echo "$file"
