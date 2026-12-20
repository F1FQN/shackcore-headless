#!/usr/bin/env bash
# Construit l'AppImage serveur sans fenêtre ShackCore Headless.
# TARGET_ARCH vaut par défaut uname -m. Pour un build ARM64 natif ou croisé,
# fournir les binaires ARM64 via NODE_BIN, HAMLIB_RIGCTLD, HAMLIB_RIGCTL,
# MERCURY_BIN et un APPIMAGE_RUNTIME adapté.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION="$(node -p "require('./package.json').version")"
TARGET_ARCH="${TARGET_ARCH:-$(uname -m)}"
case "$TARGET_ARCH" in
  x86_64|amd64)
    ARCH_TAG=""; RUNTIME_SUFFIX="x64"; MKSQUASHFS_DIR="linux-x64" ;;
  aarch64|arm64)
    ARCH_TAG="_arm64"; RUNTIME_SUFFIX="arm64"; MKSQUASHFS_DIR="linux-arm64" ;;
  armv7l|armv7|armhf)
    ARCH_TAG="_armhf"; RUNTIME_SUFFIX="armv7l"; MKSQUASHFS_DIR="linux-arm32" ;;
  *)
    echo "Architecture non prise en charge : $TARGET_ARCH" >&2
    exit 1 ;;
esac
OUT_DIR="dist/headless${ARCH_TAG}"
APPDIR="$OUT_DIR/AppDir"
PAYLOAD="$OUT_DIR/shackcore-headless.squashfs"
OUT="dist/ShackCore_Headless_${VERSION}${ARCH_TAG}.AppImage"
NODE_BIN="${NODE_BIN:-$(command -v node)}"
MKSQUASHFS="${MKSQUASHFS:-$(command -v mksquashfs || true)}"
RUNTIME="${APPIMAGE_RUNTIME:-}"
MERCURY_BIN="${MERCURY_BIN:-vendor/mercury/mercury}"
CACHE="${ELECTRON_BUILDER_CACHE:-$HOME/.cache/electron-builder}"

if [ -z "$NODE_BIN" ] || [ ! -x "$NODE_BIN" ]; then
  echo "Node.js introuvable." >&2
  exit 1
fi
if [ -z "$MKSQUASHFS" ] || [ ! -x "$MKSQUASHFS" ]; then
  MKSQUASHFS="$(find "$CACHE/appimage-12.0.1" -path "*/$MKSQUASHFS_DIR/mksquashfs" -type f 2>/dev/null | head -1 || true)"
fi
if [ -z "$RUNTIME" ] || [ ! -f "$RUNTIME" ]; then
  RUNTIME="$(find "$CACHE/appimage-12.0.1" -name "runtime-$RUNTIME_SUFFIX" -type f 2>/dev/null | head -1 || true)"
fi
if [ -z "$MKSQUASHFS" ] || [ ! -x "$MKSQUASHFS" ]; then
  echo "mksquashfs introuvable (installez squashfs-tools)." >&2
  exit 1
fi
if [ -z "$RUNTIME" ] || [ ! -f "$RUNTIME" ]; then
  echo "runtime-$RUNTIME_SUFFIX AppImage introuvable." >&2
  exit 1
fi
# Le runtime arm64 du cache electron-builder 12.0.1 est lié à « libz.so »
# (soname de développement) et ne démarre pas sur Raspberry Pi OS. Le runtime
# officiel type2-runtime est statique et ne présente pas ce défaut.
if command -v readelf >/dev/null 2>&1 \
   && readelf -d "$RUNTIME" 2>/dev/null | grep -q '\[libz\.so\]'; then
  echo "Runtime AppImage invalide : dépendance libz.so non versionnée." >&2
  echo "Fournissez le runtime officiel via APPIMAGE_RUNTIME (https://github.com/AppImage/type2-runtime/releases)." >&2
  exit 1
fi
if [ ! -x "$MERCURY_BIN" ]; then
  echo "Binaire Mercury introuvable (définir MERCURY_BIN)." >&2
  exit 1
fi
HAMLIB_RIGCTLD="${HAMLIB_RIGCTLD:-$(command -v rigctld || true)}"
HAMLIB_RIGCTL="${HAMLIB_RIGCTL:-$(command -v rigctl || true)}"
HAMLIB_PREFIX="${HAMLIB_PREFIX:-}"
if [ -z "$HAMLIB_PREFIX" ] && [ -n "$HAMLIB_RIGCTLD" ]; then
  HAMLIB_PREFIX="$(CDPATH= cd -- "$(dirname -- "$HAMLIB_RIGCTLD")/.." 2>/dev/null && pwd || true)"
fi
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
HAMLIB_LICENSE="${HAMLIB_LICENSE:-}"
if [ -z "$HAMLIB_LICENSE" ] && [ -n "$HAMLIB_PREFIX" ] && [ -f "$HAMLIB_PREFIX/share/doc/hamlib/COPYING.LIB" ]; then
  HAMLIB_LICENSE="$HAMLIB_PREFIX/share/doc/hamlib/COPYING.LIB"
fi
for candidate in \
  /usr/local/share/doc/hamlib/COPYING.LIB \
  /usr/share/doc/hamlib/COPYING.LIB \
  /usr/share/doc/libhamlib-dev/COPYING.LIB
do
  if [ -z "$HAMLIB_LICENSE" ] && [ -f "$candidate" ]; then
    HAMLIB_LICENSE="$candidate"
  fi
done
if [ -n "$HAMLIB_LICENSE" ] && [ -f "$HAMLIB_LICENSE" ]; then
  cp "$HAMLIB_LICENSE" "$APPDIR/usr/share/shackcore/LICENSES.hamlib.txt" 2>/dev/null || true
  cp "$HAMLIB_LICENSE" "$APPDIR/LICENSES.hamlib.txt" 2>/dev/null || true
fi
NODE_LICENSE="${NODE_LICENSE:-$(cd "$(dirname "$NODE_BIN")/.." 2>/dev/null && pwd)/LICENSE}"
if [ -f "$NODE_LICENSE" ]; then
  cp "$NODE_LICENSE" "$APPDIR/LICENSES.node.txt"
  cp "$NODE_LICENSE" "$APPDIR/usr/share/shackcore/LICENSES.node.txt"
fi
cp -a lib public vendor "$APPDIR/usr/share/shackcore/"
# Le binaire Mercury livré dans vendor/ est x86_64 : une compilation ARM64
# fournit le sien via MERCURY_BIN sans modifier les sources x86_64.
cp "$MERCURY_BIN" "$APPDIR/usr/share/shackcore/vendor/mercury/mercury"
chmod 755 "$APPDIR/usr/share/shackcore/vendor/mercury/mercury"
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
