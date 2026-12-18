#!/usr/bin/env bash
# Construit l'AppImage serveur sans fenêtre ShackCore Headless.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION="$(node -p "require('./package.json').version")"
OUT_DIR="dist/headless"
APPDIR="$OUT_DIR/AppDir"
PAYLOAD="$OUT_DIR/shackcore-headless.squashfs"
OUT="dist/ShackCore_Headless_${VERSION}.AppImage"
NODE_BIN="${NODE_BIN:-$(command -v node)}"
MKSQUASHFS="${MKSQUASHFS:-$(command -v mksquashfs || true)}"
RUNTIME="${APPIMAGE_RUNTIME:-}"

if [ -z "$NODE_BIN" ] || [ ! -x "$NODE_BIN" ]; then
  echo "Node.js introuvable." >&2
  exit 1
fi
if [ -z "$MKSQUASHFS" ] || [ ! -x "$MKSQUASHFS" ]; then
  CACHE="${ELECTRON_BUILDER_CACHE:-$HOME/.cache/electron-builder}"
  MKSQUASHFS="$(find "$CACHE/appimage-12.0.1" -path '*/linux-x64/mksquashfs' -type f 2>/dev/null | head -1)"
  RUNTIME="$(find "$CACHE/appimage-12.0.1" -name 'runtime-x64' -type f 2>/dev/null | head -1)"
fi
if [ -z "$RUNTIME" ] || [ ! -f "$RUNTIME" ]; then
  CACHE="${ELECTRON_BUILDER_CACHE:-$HOME/.cache/electron-builder}"
  RUNTIME="$(find "$CACHE/appimage-12.0.1" -name 'runtime-x64' -type f 2>/dev/null | head -1)"
fi
if [ -z "$MKSQUASHFS" ] || [ ! -x "$MKSQUASHFS" ]; then
  echo "mksquashfs introuvable (installez squashfs-tools)." >&2
  exit 1
fi
if [ -z "$RUNTIME" ] || [ ! -f "$RUNTIME" ]; then
  echo "runtime-x64 AppImage introuvable." >&2
  exit 1
fi
HAMLIB_RIGCTLD="${HAMLIB_RIGCTLD:-$(command -v rigctld || true)}"
HAMLIB_RIGCTL="${HAMLIB_RIGCTL:-$(command -v rigctl || true)}"
if [ -z "$HAMLIB_RIGCTLD" ] || [ ! -x "$HAMLIB_RIGCTLD" ]; then
  echo "rigctld Hamlib 5 introuvable (définir HAMLIB_RIGCTLD)." >&2
  exit 1
fi
if [ -z "$HAMLIB_RIGCTL" ] || [ ! -x "$HAMLIB_RIGCTL" ]; then
  echo "rigctl Hamlib 5 introuvable (définir HAMLIB_RIGCTL)." >&2
  exit 1
fi
if ! "$HAMLIB_RIGCTLD" -L 2>/dev/null | grep -q multicast_data_addr; then
  echo "Hamlib 5 avec support multicast requis pour le spectre RF." >&2
  exit 1
fi

rm -rf "$OUT_DIR"
mkdir -p "$APPDIR/usr/bin" "$APPDIR/usr/lib" \
  "$APPDIR/usr/share/shackcore/headless" \
  "$APPDIR/usr/share/applications" \
  "$APPDIR/usr/share/icons/hicolor/512x512/apps"

cp "$NODE_BIN" "$APPDIR/usr/bin/node"
cp "$HAMLIB_RIGCTLD" "$APPDIR/usr/bin/rigctld"
cp "$HAMLIB_RIGCTL" "$APPDIR/usr/bin/rigctl"
chmod 755 "$APPDIR/usr/bin/rigctld" "$APPDIR/usr/bin/rigctl"
# Bibliothèques Hamlib et dépendances non-glibc, pour ne pas dépendre du
# Hamlib du système. Le chemin est exposé par AppRun via LD_LIBRARY_PATH.
ldd "$HAMLIB_RIGCTLD" 2>/dev/null | awk '/=> \// {print $3}' | while read -r lib; do
  base="$(basename "$lib")"
  case "$base" in
    libc.so.*|libm.so.*|libpthread.so.*|libdl.so.*|librt.so.*|ld-linux*|linux-vdso*) continue ;;
  esac
  [ -f "$lib" ] && cp -L "$lib" "$APPDIR/usr/lib/$base"
done
chmod 755 "$APPDIR/usr/bin/node"
cp server.js package.json LICENSE README.md THIRD_PARTY_NOTICES.md "$APPDIR/usr/share/shackcore/"
cp LICENSE README.md THIRD_PARTY_NOTICES.md "$APPDIR/"
if [ -f /usr/local/share/doc/hamlib/COPYING.LIB ]; then
  cp /usr/local/share/doc/hamlib/COPYING.LIB "$APPDIR/usr/share/shackcore/LICENSES.hamlib.txt" 2>/dev/null || true
  cp /usr/local/share/doc/hamlib/COPYING.LIB "$APPDIR/LICENSES.hamlib.txt" 2>/dev/null || true
fi
NODE_LICENSE="${NODE_LICENSE:-$(cd "$(dirname "$NODE_BIN")/.." 2>/dev/null && pwd)/LICENSE}"
if [ -f "$NODE_LICENSE" ]; then
  cp "$NODE_LICENSE" "$APPDIR/LICENSES.node.txt"
  cp "$NODE_LICENSE" "$APPDIR/usr/share/shackcore/LICENSES.node.txt"
fi
cp -a lib public vendor "$APPDIR/usr/share/shackcore/"
cp -a headless/. "$APPDIR/usr/share/shackcore/headless/"
cp headless/AppRun "$APPDIR/AppRun"
chmod 755 "$APPDIR/AppRun"
cp headless/shackcore-headless.desktop "$APPDIR/shackcore-headless.desktop"
cp desktop/build/icon.png "$APPDIR/shackcore-headless.png"
cp desktop/build/icon.png "$APPDIR/.DirIcon"
cp headless/shackcore-headless.desktop "$APPDIR/usr/share/applications/"
cp desktop/build/icon.png "$APPDIR/usr/share/icons/hicolor/512x512/apps/shackcore-headless.png"

# Le serveur ne doit jamais embarquer de configuration personnelle.
find "$APPDIR" -name 'config.json' -o -name '*.log' | xargs -r rm -f

"$MKSQUASHFS" "$APPDIR" "$PAYLOAD" -comp gzip -all-root -noappend -no-progress -quiet
cat "$RUNTIME" "$PAYLOAD" > "$OUT"
chmod 755 "$OUT"
sha256sum "$OUT" > "$OUT.sha256"
printf 'AppImage Headless : %s\n' "$OUT"
cat "$OUT.sha256"
