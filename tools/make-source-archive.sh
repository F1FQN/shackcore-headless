#!/usr/bin/env bash
# Archive de sources AGPL correspondant à la version courante.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION="$(node -p "require('./package.json').version")"
OUT="dist/shackcore-${VERSION}-source.tar.gz"
mkdir -p dist
tar \
  --exclude='./.git' \
  --exclude='./node_modules' \
  --exclude='./dist' \
  --exclude='./.chrome-*' \
  --exclude='./*.png' \
  --exclude='./docs/*.png' \
  --exclude='docs/*.png' \
  --exclude='./desktop/runtime' \
  --exclude='./desktop/node_modules' \
  --exclude='./test/.tmp*' \
  -czf "$OUT" \
  LICENSE README.md README.en.md README.es.md README.it.md README.pt.md THIRD_PARTY_NOTICES.md package.json config.example.json server.js start.sh \
  lib public vendor docs test tools headless image
sha256sum "$OUT" > "$OUT.sha256"
printf 'Source archive: %s\n' "$OUT"
cat "$OUT.sha256"
