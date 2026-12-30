#!/bin/sh
# Lanceur portable sans FUSE : l'AppImage est extraite dans un dossier
# temporaire par son propre runtime, puis ShackCore démarre normalement.
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
APP="$HERE/ShackCore_Headless_1.0.44.AppImage"
if [ ! -f "$APP" ]; then
  printf 'AppImage introuvable : %s\n' "$APP" >&2
  exit 1
fi
SHACKCORE_PORTABLE=1 APPIMAGE_EXTRACT_AND_RUN=1 exec "$APP" "$@"
