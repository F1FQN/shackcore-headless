#!/usr/bin/env python3
"""Écoute passive des commandes HFP PTT via le moniteur Bluetooth du noyau.

Le bouton PTT des INRICO B01/B02 est annoncé par les commandes HFP
`AT+XEVENT=TALK,1` (appui) et `AT+XEVENT=TALK,0` (relâchement) dans le flux
ACL. Le backend audio (PulseAudio ou PipeWire) consomme ce flux ; ce relais le
lit en copie via le canal HCI monitor du noyau, comme `btmon`, sans perturber
l'audio. Il nécessite CAP_NET_RAW. Les jetons +PTT=P / +PTT=R sont recopiés
sur la sortie standard pour le serveur Node.

Sous Linux, le service systemd de ShackCore reçoit CAP_NET_RAW. Sur un poste
sans cette capacité, le serveur utilise le journal WirePlumber/PipeWire.
"""
import ctypes
import errno
import os
import signal
import socket
import struct
import sys

AF_BLUETOOTH = 31
SOCK_RAW = 3
BTPROTO_HCI = 1
HCI_DEV_NONE = 0xFFFF
HCI_CHANNEL_MONITOR = 2
OP_ACL_RX = 5

TOKENS = [
    (b'AT+XEVENT=TALK,1', b'+PTT=P'),
    (b'AT+XEVENT=TALK,0', b'+PTT=R'),
]
LOG_PREFIX = '[BT-PTT]'


def log(message):
    sys.stderr.write('%s %s\n' % (LOG_PREFIX, message))
    sys.stderr.flush()


def arm_parent_death_signal():
    try:
        libc = ctypes.CDLL('libc.so.6', use_errno=True)
        libc.prctl(1, signal.SIGTERM)  # PR_SET_PDEATHSIG
    except Exception:
        pass


def open_monitor():
    sock = socket.socket(AF_BLUETOOTH, SOCK_RAW, BTPROTO_HCI)
    # La liaison Python standard ne sait pas choisir HCI_CHANNEL_MONITOR :
    # on passe par bind(2) de libc avec sockaddr_hci.
    addr = struct.pack('<HHH', AF_BLUETOOTH, HCI_DEV_NONE, HCI_CHANNEL_MONITOR)
    libc = ctypes.CDLL(None, use_errno=True)
    if libc.bind(sock.fileno(), addr, len(addr)) != 0:
        err = ctypes.get_errno()
        sock.close()
        raise OSError(err, 'ouverture du moniteur Bluetooth impossible')
    sock.settimeout(0.5)
    return sock


def handle_frame(frame):
    if len(frame) < 6 or struct.unpack_from('<H', frame)[0] != OP_ACL_RX:
        return
    if b'AT+' not in frame:
        return
    for needle, token in TOKENS:
        if needle in frame:
            sys.stdout.buffer.write(token + b'\n')
            sys.stdout.buffer.flush()
            return


def main():
    arm_parent_death_signal()
    running = True

    def stop(_signum, _frame):
        nonlocal running
        running = False

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    try:
        sock = open_monitor()
    except OSError as exc:
        log('moniteur HCI indisponible (CAP_NET_RAW requis) : %s' % exc)
        return 2
    log('moniteur HCI ouvert (commandes HFP AT)')
    try:
        while running:
            try:
                frame = sock.recv(4096)
            except socket.timeout:
                continue
            except OSError as exc:
                if not running or exc.errno in (errno.EINTR, errno.EAGAIN):
                    continue
                log('moniteur HCI arrêté : %s' % exc)
                return 0
            if not frame:
                continue
            try:
                handle_frame(frame)
            except Exception as exc:
                log('trame HCI invalide : %s' % exc)
    finally:
        try:
            sock.close()
        except OSError:
            pass
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
