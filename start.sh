#!/usr/bin/env bash
# Lancement de IC-7300 CAT Control Desk.
set -euo pipefail
cd "$(dirname "$0")"

PORT="${PORT:-7300}"
HOST="${HOST:-0.0.0.0}"
URL_HOST="$HOST"
[ "$HOST" = "0.0.0.0" ] && URL_HOST="127.0.0.1"
URL="http://${URL_HOST}:${PORT}/"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js est introuvable. Installez Node.js 20 ou supérieur." >&2
  exit 1
fi
if ! command -v rigctl >/dev/null 2>&1; then
  echo "⚠ Hamlib (rigctl/rigctld) n'est pas installé : le mode simulation reste disponible."
  echo "  Debian/Ubuntu : sudo apt install hamlib-utils"
fi

echo "IC-7300 CAT Control Desk"
echo "  Interface : $URL"
echo "  Arrêt     : Ctrl+C"
echo

PORT="$PORT" HOST="$HOST" node server.js &
SERVER_PID=$!
cleanup() {
  kill "$SERVER_PID" 2>/dev/null || true
  wait "$SERVER_PID" 2>/dev/null || true
}
trap cleanup INT TERM EXIT

sleep 0.8
if [ -z "${NO_BROWSER:-}" ] && command -v xdg-open >/dev/null 2>&1; then
  xdg-open "$URL" >/dev/null 2>&1 &
fi
wait "$SERVER_PID"
