#!/bin/sh
# Installe (ou retire) le relais PTT Bluetooth dans l'autostart de la session
# graphique de l'utilisateur courant.
set -eu

usage() {
  cat <<'USAGE'
Usage : tools/install-bt-ptt-client-autostart.sh [--remove]

Sans option, installe ~/.config/autostart/shackcore-bt-ptt-client.desktop.
Avec --remove, retire cette entrée. Aucun droit root n'est nécessaire.
USAGE
}

REMOVE=0
case "${1:-}" in
  '') ;;
  --remove) REMOVE=1 ;;
  -h|--help) usage; exit 0 ;;
  *) echo "Option inconnue : $1" >&2; usage >&2; exit 2 ;;
esac

APP_DIR="$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)"
AUTOSTART_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/autostart"
TARGET="$AUTOSTART_DIR/shackcore-bt-ptt-client.desktop"

if [ "$REMOVE" = 1 ]; then
  rm -f -- "$TARGET"
  echo "Autostart PTT Bluetooth retiré : $TARGET"
  exit 0
fi

RUN="$APP_DIR/tools/run-bt-ptt-client.sh"
if [ ! -x "$RUN" ]; then
  echo "Lanceur introuvable ou non exécutable : $RUN" >&2
  exit 1
fi
mkdir -p "$AUTOSTART_DIR"
cat > "$TARGET" <<DESKTOP
[Desktop Entry]
Type=Application
Name=ShackCore Bluetooth PTT
Comment=Relais PTT Bluetooth (barre d'espace) pour ShackCore
Exec="$RUN"
Path=$APP_DIR
Terminal=false
Icon=input-gaming
X-GNOME-Autostart-enabled=true
X-GNOME-Autostart-Delay=2
DESKTOP
chmod 644 "$TARGET"
echo "Autostart PTT Bluetooth installé : $TARGET"
echo "Le relais démarrera à la prochaine ouverture de session graphique."
