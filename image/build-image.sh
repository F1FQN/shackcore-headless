#!/bin/bash
# Construit une image ShackCore distribuable à partir de l'image DietPi
# RPi234 ARMv8 Trixie. À exécuter en root sur la Raspberry Pi (ARM64 natif).
#
# Usage :
#   ./build-image.sh [image-de-base.img] [image-de-sortie.img]
#
# L'AppImage et le binaire frpc sont repris de l'installation courante :
#   /opt/shackcore/ShackCore_Headless_*_arm64.AppImage
#   /usr/local/bin/frpc
set -euo pipefail

SELF_DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
OVERLAY="$SELF_DIR/overlay"
BOOT_OVERLAY="$SELF_DIR/boot-overlay"
BASE_IMG="${1:-/root/shackcore-image/dietpi-base.img}"
OUT_IMG="${2:-/root/shackcore-image/ShackCore_RPi234_ARMv8_Trixie.img}"
APPIMAGE_SRC="${APPIMAGE_SRC:-$(ls /opt/shackcore/ShackCore_Headless_*_arm64.AppImage 2>/dev/null | head -n 1)}"
APPIMAGE_NAME="${APPIMAGE_NAME:-$(basename "${APPIMAGE_SRC:-}")}"
FRPC_SRC="${FRPC_SRC:-/usr/local/bin/frpc}"
IMAGE_SIZE="${IMAGE_SIZE:-4G}"
WORK="/mnt/shackcore-build"
ROOT="$WORK/root"
BOOT="$WORK/boot"
LOOP=""

if [ "$(id -u)" -ne 0 ]; then
  echo "build-image.sh doit être lancé en root." >&2
  exit 1
fi
if [ -z "${APPIMAGE_SRC:-}" ] || [ ! -f "$APPIMAGE_SRC" ]; then
  echo "AppImage ARM64 introuvable ; définir APPIMAGE_SRC." >&2
  exit 1
fi
if [ ! -x "$FRPC_SRC" ]; then
  echo "Binaire frpc introuvable ; définir FRPC_SRC." >&2
  exit 1
fi
if [ ! -f "$BASE_IMG" ]; then
  echo "Image de base introuvable : $BASE_IMG" >&2
  exit 1
fi
if losetup -j "$BASE_IMG" 2>/dev/null | grep -q .; then
  echo "L'image de base est encore montée ; démontez-la avant de construire." >&2
  exit 1
fi
if [ -e "$OUT_IMG" ] && losetup -j "$OUT_IMG" 2>/dev/null | grep -q .; then
  echo "L'image de sortie est montée ; démontez-la d'abord." >&2
  exit 1
fi

cleanup() {
  set +e
  [ -n "$LOOP" ] && umount -l "$ROOT/dev" "$ROOT/proc" "$ROOT/sys" "$ROOT/boot/firmware" "$BOOT" "$ROOT" 2>/dev/null
  [ -n "$LOOP" ] && losetup -d "$LOOP" 2>/dev/null
  rm -rf "$WORK" 2>/dev/null
}
trap cleanup EXIT

rm -rf "$WORK"
mkdir -p "$ROOT" "$BOOT"

echo "[1/8] Préparation de l'image de sortie"
cp --reflink=auto --sparse=auto "$BASE_IMG" "$OUT_IMG"
SIZE="$(stat -c%s "$OUT_IMG")"
TARGET="$(numfmt --from=iec "$IMAGE_SIZE")"
if [ "$SIZE" -lt "$TARGET" ]; then
  truncate -s "$TARGET" "$OUT_IMG"
fi
parted -s "$OUT_IMG" resizepart 2 100%

LOOP="$(losetup --find --show --partscan "$OUT_IMG")"
sleep 2
# En conteneur sans udev, les nœuds de partition ne sont pas créés
# automatiquement : les créer depuis /sys pour pouvoir monter l'image.
LOOP_NAME="${LOOP##*/}"
for n in 1 2; do
  if [ ! -b "${LOOP}p${n}" ] && [ -r "/sys/class/block/${LOOP_NAME}p${n}/dev" ]; then
    read -r major minor < <(tr ':' ' ' < "/sys/class/block/${LOOP_NAME}p${n}/dev")
    mknod "${LOOP}p${n}" b "$major" "$minor" || true
  fi
done
if [ ! -b "${LOOP}p1" ] || [ ! -b "${LOOP}p2" ]; then
  echo "Partitions de l'image introuvables sur $LOOP." >&2
  exit 1
fi
FSCK_RC=0
e2fsck -fy "${LOOP}p2" || FSCK_RC=$?
if [ "$FSCK_RC" -gt 1 ]; then
  echo "e2fsck a échoué (code $FSCK_RC)." >&2
  exit 1
fi
resize2fs "${LOOP}p2"

mount "${LOOP}p1" "$BOOT"
mount "${LOOP}p2" "$ROOT"
mount --bind "$BOOT" "$ROOT/boot/firmware"
mount --bind /dev "$ROOT/dev"
mount --bind /proc "$ROOT/proc"
mount --bind /sys "$ROOT/sys"
chmod 1777 "$ROOT/tmp" "$ROOT/var/tmp" 2>/dev/null || true

[ -e "$ROOT/usr/sbin/policy-rc.d" ] && POLICY_EXISTED=1 || POLICY_EXISTED=0

echo "[2/8] Installation des paquets"
cat > "$ROOT/usr/sbin/policy-rc.d" <<'EOF'
#!/bin/sh
exit 101
EOF
chmod 755 "$ROOT/usr/sbin/policy-rc.d"

# Le DNS de l'image de base (9.9.9.9) n'est pas toujours joignable depuis le
# réseau de construction. Utiliser le DNS de l'hôte pendant l'installation,
# puis restaurer la configuration d'origine dans l'image.
if [ -e "$ROOT/etc/resolv.conf" ]; then
  cp -a "$ROOT/etc/resolv.conf" "$WORK/resolv.conf.orig"
  rm -f "$ROOT/etc/resolv.conf"
  cp -L /etc/resolv.conf "$ROOT/etc/resolv.conf"
  chmod 644 "$ROOT/etc/resolv.conf"
fi
if ! chroot "$ROOT" getent hosts deb.debian.org >/dev/null 2>&1; then
  echo "Résolution DNS impossible dans le chroot ; vérifiez /etc/resolv.conf de l'hôte." >&2
  exit 1
fi

chroot "$ROOT" env DEBIAN_FRONTEND=noninteractive apt-get update
chroot "$ROOT" env DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
  avahi-daemon avahi-utils libnss-mdns \
  pulseaudio pulseaudio-utils \
  python3 \
  ffmpeg \
  fuse3 fuse \
  libatomic1 libasound2t64 libpulse0 libhidapi-hidraw0 libusb-1.0-0 \
  alsa-utils

echo "[3/8] Copie des fichiers de l'image"
mkdir -p "$ROOT/opt/shackcore" "$ROOT/usr/local/bin" "$ROOT/usr/local/lib/shackcore"
install -m 755 "$APPIMAGE_SRC" "$ROOT/opt/shackcore/$APPIMAGE_NAME"
( cd "$ROOT/opt/shackcore" && sha256sum "$APPIMAGE_NAME" > SHA256SUMS )
install -m 755 "$FRPC_SRC" "$ROOT/usr/local/bin/frpc"

if [ -d "$OVERLAY" ]; then
  cp -a "$OVERLAY/." "$ROOT/"
fi

# Permissions des fichiers ajoutés.
for f in \
  "$ROOT/usr/local/bin/shackcore-headless" \
  "$ROOT/usr/local/bin/shackcore-setup" \
  "$ROOT/usr/local/sbin/shackcore-update" \
  "$ROOT/usr/local/lib/shackcore/run-server" \
  "$ROOT/usr/local/lib/shackcore/apply-hostname"
do
  [ -e "$f" ] && chmod 755 "$f"
done
for f in \
  "$ROOT/etc/default/dropbear" \
  "$ROOT/etc/network/interfaces.d/eth0.conf" \
  "$ROOT/etc/profile.d/zz-shackcore-firstlogin.sh" \
  "$ROOT/etc/systemd/system/shackcore-headless.service" \
  "$ROOT/etc/systemd/system/shackcore-update.service" \
  "$ROOT/etc/systemd/system/shackcore-hostname.service" \
  "$ROOT/etc/systemd/system/shackcore-pulseaudio-system.service" \
  "$ROOT/etc/systemd/system/frpc.service" \
  "$ROOT/etc/pulse/client.conf.d/50-shackcore.conf" \
  "$ROOT/etc/modules-load.d/dietpi-zram-swap.conf" \
  "$ROOT/etc/udev/rules.d/98-dietpi-zram-swap.rules" \
  "$ROOT/etc/sysctl.d/98-dietpi-zram-swap.conf" \
  "$ROOT/etc/systemd/system/systemd-udevd.service.d/dietpi-zram.conf"
do
  [ -e "$f" ] && chmod 644 "$f"
done
[ -e "$ROOT/etc/frp/frpc.toml" ] && chmod 660 "$ROOT/etc/frp/frpc.toml"
[ -d "$ROOT/etc/frp" ] && chmod 755 "$ROOT/etc/frp"
chmod 440 "$ROOT/etc/sudoers.d/shackcore" 2>/dev/null || true
chmod 644 "$ROOT"/usr/local/lib/shackcore/lang/*.sh 2>/dev/null || true
chown -R root:root "$ROOT/usr/local/bin" "$ROOT/usr/local/sbin" "$ROOT/usr/local/lib/shackcore" "$ROOT/etc/systemd/system" "$ROOT/etc/profile.d" "$ROOT/etc/network/interfaces.d" "$ROOT/etc/default" "$ROOT/etc/sudoers.d" "$ROOT/etc/modules-load.d" "$ROOT/etc/udev/rules.d" "$ROOT/etc/sysctl.d" "$ROOT/etc/frp" 2>/dev/null || true
chown root:root "$ROOT/etc/pulse" "$ROOT/etc/pulse/client.conf.d" 2>/dev/null || true
chmod 755 "$ROOT/etc/pulse" "$ROOT/etc/pulse/client.conf.d" 2>/dev/null || true

echo "[4/8] Configuration du système"
cat > "$ROOT/tmp/shackcore-configure.sh" <<'EOF'
#!/bin/bash
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

# --- Utilisateur principal ---
if ! getent group shackcore >/dev/null; then
  groupadd -g 1001 shackcore
fi
if ! id -u shackcore >/dev/null 2>&1; then
  useradd -m -u 1001 -g shackcore -G audio,dialout,plugdev,sudo,pulse-access -s /bin/bash shackcore
fi
usermod -aG audio,dialout,plugdev,sudo,pulse-access shackcore
printf 'shackcore:shackcore\n' | chpasswd

# --- Anciens comptes : plus de login direct ---
rm -f /etc/sudoers.d/dietpi
passwd -l root >/dev/null 2>&1 || true
passwd -l dietpi >/dev/null 2>&1 || true
usermod -s /usr/sbin/nologin dietpi >/dev/null 2>&1 || true
gpasswd -d dietpi sudo >/dev/null 2>&1 || true

# --- Sudoers ---
chown root:root /etc/sudoers.d/shackcore
chmod 440 /etc/sudoers.d/shackcore
visudo -cf /etc/sudoers.d/shackcore >/dev/null

# --- Compte système frp ---
if ! getent group frp >/dev/null; then
  groupadd --system frp
fi
if ! id -u frp >/dev/null 2>&1; then
  useradd --system --gid frp --home-dir /etc/frp --shell /usr/sbin/nologin --no-create-home frp
fi
if [ -f /etc/frp/frpc.toml ]; then
  chown root:frp /etc/frp/frpc.toml
  chmod 660 /etc/frp/frpc.toml
fi
chmod 755 /etc/frp 2>/dev/null || true

# --- Réseau, mDNS, IPv6 ---
printf 'shackcore\n' > /etc/hostname
if grep -q '^127\.0\.1\.1' /etc/hosts; then
  sed -i -E 's/^127\.0\.1\.1[[:space:]].*/127.0.1.1\tshackcore/' /etc/hosts
else
  printf '\n127.0.1.1\tshackcore\n' >> /etc/hosts
fi
if grep -q '^hosts:' /etc/nsswitch.conf; then
  sed -i -E 's/^hosts:.*/hosts: files mdns4_minimal [NOTFOUND=return] dns/' /etc/nsswitch.conf
fi
if [ -f /etc/avahi/avahi-daemon.conf ]; then
  sed -i 's/^use-ipv6=.*/use-ipv6=no/' /etc/avahi/avahi-daemon.conf
fi

# --- Fuseau horaire, locale, clavier par défaut ---
ln -snf /usr/share/zoneinfo/Europe/Paris /etc/localtime
printf 'Europe/Paris\n' > /etc/timezone
if [ -f /etc/default/locale ]; then
  sed -i 's/^LANG=.*/LANG=C.UTF-8/' /etc/default/locale
else
  printf 'LANG=C.UTF-8\n' > /etc/default/locale
fi
cat > /etc/default/keyboard <<'KEYBOARD'
XKBMODEL="pc105"
XKBLAYOUT="fr"
XKBVARIANT="latin9"
XKBOPTIONS=""
BACKSPACE="guess"
KEYBOARD
printf '%s\n' \
  'keyboard-configuration keyboard-configuration/modelcode string pc105' \
  'keyboard-configuration keyboard-configuration/layoutcode string fr' \
  'keyboard-configuration keyboard-configuration/variantcode string latin9' \
  | debconf-set-selections
dpkg-reconfigure -f noninteractive keyboard-configuration >/dev/null 2>&1 || true
setupcon >/dev/null 2>&1 || true

# --- Dropbear : root interdit, clés d'hôte uniques ---
rm -f /etc/dropbear/dropbear_*_host_key /etc/dropbear/dropbear_*_host_key.pub
mkdir -p /etc/dropbear

# --- Pas de secrets d'hôte partagés ---
rm -f /etc/ssh/ssh_host_* 2>/dev/null || true
: > /etc/machine-id
: > /var/lib/dbus/machine-id 2>/dev/null || true
rm -f /etc/dropbear/log/* 2>/dev/null || true

# --- Pas de lancement interactif DietPi au login ---
if [ -f /etc/bashrc.d/dietpi.bash ]; then
  sed -i '/\/boot\/dietpi\/dietpi-login/s/^/# /' /etc/bashrc.d/dietpi.bash
fi
printf '2\n' > /boot/dietpi/.install_stage
chmod 644 /boot/dietpi/.install_stage
rm -f /var/lib/dietpi/.check_user_passwords /var/lib/dietpi/dietpi-software/.GLOBAL_PW.bin

chown -R shackcore:shackcore /home/shackcore

# --- Nettoyage de l'identité et des historiques ---
rm -f /root/.bash_history /home/dietpi/.bash_history /home/shackcore/.bash_history
rm -rf /root/.ssh /home/dietpi/.ssh /home/shackcore/.ssh
rm -rf /home/shackcore/.cache /home/dietpi/.cache
rm -rf /home/shackcore/.config/shackcore-headless /home/shackcore/.local/share/shackcore-headless
rm -f /home/shackcore/.config/shackcore/onboarding.done
rm -f /var/swap 2>/dev/null || true
rm -f /var/lib/dhcp/* 2>/dev/null || true
rm -rf /tmp/* 2>/dev/null || true
rm -rf /var/lib/apt/lists/* /var/cache/apt/archives/* 2>/dev/null || true

# Vérification du compte principal.
getent passwd shackcore >/dev/null
test -x /usr/local/bin/shackcore-setup
EOF
chmod 700 "$ROOT/tmp/shackcore-configure.sh"
chroot "$ROOT" /bin/bash /tmp/shackcore-configure.sh
rm -f "$ROOT/tmp/shackcore-configure.sh"

echo "[5/8] Fichiers de démarrage"
# Le service de redimensionnement DietPi reste actif ; le premier démarrage
# agrandit la partition à la taille de la carte SD.
mkdir -p "$ROOT/etc/systemd/system/multi-user.target.wants"
ln -sf /etc/systemd/system/shackcore-headless.service \
  "$ROOT/etc/systemd/system/multi-user.target.wants/shackcore-headless.service"
ln -sf /etc/systemd/system/shackcore-update.service \
  "$ROOT/etc/systemd/system/multi-user.target.wants/shackcore-update.service"
ln -sf /etc/systemd/system/shackcore-hostname.service \
  "$ROOT/etc/systemd/system/multi-user.target.wants/shackcore-hostname.service"
ln -sf /etc/systemd/system/shackcore-pulseaudio-system.service \
  "$ROOT/etc/systemd/system/multi-user.target.wants/shackcore-pulseaudio-system.service"
rm -f "$ROOT/etc/systemd/system/multi-user.target.wants/dietpi-firstboot.service"

# Avahi activé (le paquet est installé mais policy-rc.d a empêché le démarrage).
for unit in usr/lib/systemd/system lib/systemd/system; do
  if [ -f "$ROOT/$unit/avahi-daemon.service" ]; then
    ln -sf "/$unit/avahi-daemon.service" \
      "$ROOT/etc/systemd/system/multi-user.target.wants/avahi-daemon.service"
    break
  fi
done

# Le service frpc reste volontairement désactivé.
rm -f "$ROOT/etc/systemd/system/multi-user.target.wants/frpc.service"

# Le service de partitionnement DietPi reste activé.
if [ -f "$ROOT/etc/systemd/system/dietpi-fs_partition_resize.service" ]; then
  mkdir -p "$ROOT/etc/systemd/system/local-fs.target.wants"
  ln -sf /etc/systemd/system/dietpi-fs_partition_resize.service \
    "$ROOT/etc/systemd/system/local-fs.target.wants/dietpi-fs_partition_resize.service"
fi

# Nom d'hôte et documentation sur la partition de démarrage.
cp "$BOOT_OVERLAY/shackcore-hostname" "$BOOT/shackcore-hostname"
cp "$BOOT_OVERLAY/README-SHACKCORE.txt" "$BOOT/README-SHACKCORE.txt"

# --ipv6.disable=1 sur la ligne de commande du noyau.
add_ipv6_disable() {
  local f="$1"
  [ -f "$f" ] || return 0
  if grep -q '\(^\|[[:space:]]\)ipv6\.disable=1\([[:space:]]\|$\)' "$f"; then
    return 0
  fi
  local line
  line="$(cat "$f")"
  printf '%s ipv6.disable=1\n' "$line" > "$f"
}
add_ipv6_disable "$BOOT/cmdline.txt"
if [ -f "$ROOT/boot/cmdline.txt" ]; then
  add_ipv6_disable "$ROOT/boot/cmdline.txt"
fi

set_dietpi() {
  local f="$1" key="$2" value="$3"
  [ -f "$f" ] || return 0
  if grep -q "^${key}=" "$f"; then
    sed -i -E "s|^${key}=.*|${key}=${value}|" "$f"
  else
    printf '%s=%s\n' "$key" "$value" >> "$f"
  fi
}
for f in "$BOOT/dietpi.txt" "$ROOT/boot/dietpi.txt"; do
  set_dietpi "$f" AUTO_SETUP_GLOBAL_PASSWORD ""
  set_dietpi "$f" AUTO_SETUP_NET_HOSTNAME shackcore
  set_dietpi "$f" AUTO_SETUP_KEYBOARD_LAYOUT fr
  set_dietpi "$f" AUTO_SETUP_TIMEZONE Europe/Paris
  set_dietpi "$f" AUTO_SETUP_LOCALE C.UTF-8
  set_dietpi "$f" AUTO_SETUP_AUTOMATED 0
  set_dietpi "$f" AUTO_SETUP_SSH_SERVER_INDEX -1
  set_dietpi "$f" AUTO_SETUP_SWAPFILE_SIZE 1922
  set_dietpi "$f" AUTO_SETUP_SWAPFILE_LOCATION zram
  set_dietpi "$f" AUTO_SETUP_NET_WIFI_ENABLED 0
  set_dietpi "$f" AUTO_SETUP_NET_ETHERNET_ENABLED 1
  set_dietpi "$f" AUTO_SETUP_BOOT_WAIT_FOR_NETWORK 1
  set_dietpi "$f" AUTO_SETUP_CUSTOM_SCRIPT_EXEC 0
  set_dietpi "$f" CONFIG_CHECK_DIETPI_UPDATES 0
  set_dietpi "$f" CONFIG_ENABLE_IPV6 0
  set_dietpi "$f" SOFTWARE_DISABLE_SSH_PASSWORD_LOGINS 0
done

echo "[6/8] Nettoyage final"
if [ -e "$WORK/resolv.conf.orig" ]; then
  rm -f "$ROOT/etc/resolv.conf"
  cp -a "$WORK/resolv.conf.orig" "$ROOT/etc/resolv.conf"
fi
if [ "$POLICY_EXISTED" -eq 0 ]; then
  rm -f "$ROOT/usr/sbin/policy-rc.d"
fi
rm -f "$ROOT/etc/dropbear/dropbear_*_host_key" "$ROOT/etc/dropbear/dropbear_*_host_key.pub"
rm -f "$ROOT/etc/machine-id" "$ROOT/var/lib/dbus/machine-id"
touch "$ROOT/etc/machine-id"
rm -f "$ROOT/root/.bash_history" "$ROOT/home/dietpi/.bash_history" "$ROOT/home/shackcore/.bash_history"
rm -rf "$ROOT/root/.cache" "$ROOT/home/dietpi/.cache" "$ROOT/home/shackcore/.cache"
rm -rf "$ROOT/home/shackcore/.config/shackcore-headless" "$ROOT/home/shackcore/.local/share/shackcore-headless"
rm -f "$ROOT/home/shackcore/.config/shackcore/onboarding.done"
find "$ROOT/var/log" -type f -delete 2>/dev/null || true
rm -rf "$ROOT/tmp"/* 2>/dev/null || true
sync

echo "[7/8] Démontage"
umount "$ROOT/dev" "$ROOT/proc" "$ROOT/sys" "$ROOT/boot/firmware" "$BOOT" "$ROOT"
LOOP_DEV="$LOOP"
LOOP=""
losetup -d "$LOOP_DEV" 2>/dev/null || true
rm -rf "$WORK"

echo "[8/8] Compression de l'image"
OUT_XZ="${OUT_IMG}.xz"
if [ -e "$OUT_XZ" ]; then
  rm -f "$OUT_XZ"
fi
xz -T0 -6 -c "$OUT_IMG" > "$OUT_XZ"
sha256sum "$OUT_XZ" > "${OUT_XZ}.sha256"
ls -lh "$OUT_IMG" "$OUT_XZ"
