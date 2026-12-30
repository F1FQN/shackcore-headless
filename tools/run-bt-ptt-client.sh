#!/bin/sh
# Lance le relais PTT Bluetooth du PC du navigateur, avec un journal stable.
# Utilisé par l'entrée XDG autostart installée par
# tools/install-bt-ptt-client-autostart.sh.
set -eu

APP_DIR="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
STATE_DIR="${XDG_STATE_HOME:-$HOME/.local/state}/shackcore"
LOG="$STATE_DIR/bt-ptt-client.log"
mkdir -p "$STATE_DIR"
if [ -f "$LOG" ] && [ "$(wc -c < "$LOG")" -gt 1048576 ]; then
  mv -f "$LOG" "$LOG.1"
fi

node_major() {
  "$1" -p 'process.versions.node.split(".")[0]' 2>/dev/null || true
}

pick_node() {
  candidate="$1"
  [ -n "$candidate" ] && [ -x "$candidate" ] || return 1
  major="$(node_major "$candidate")"
  case "$major" in
    ''|*[!0-9]*) return 1 ;;
  esac
  [ "$major" -ge 20 ] || return 1
  printf '%s\n' "$candidate"
}

NODE=""
if [ -n "${SHACKCORE_NODE:-}" ]; then
  NODE="$(pick_node "$SHACKCORE_NODE" || true)"
fi
if [ -z "$NODE" ]; then
  NODE="$(pick_node "$(command -v node 2>/dev/null || true)" || true)"
fi
if [ -z "$NODE" ]; then
  for candidate in "$HOME"/.nvm/versions/node/*/bin/node; do
    NODE="$(pick_node "$candidate" || true)"
    [ -n "$NODE" ] && break
  done
fi
if [ -z "$NODE" ]; then
  echo "[BT-PTT client] Node.js 20 ou supérieur introuvable" >> "$LOG"
  exit 1
fi

cd "$APP_DIR"
exec "$NODE" "$APP_DIR/tools/bluetooth-ptt-client.js" >> "$LOG" 2>&1
