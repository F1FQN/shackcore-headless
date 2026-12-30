#!/usr/bin/env python3
"""Relais SPP/RFCOMM des boutons PTT d'un micro-casque Bluetooth.

Usage : bluetooth-ptt.py <adresse-MAC> [canal-de-secours]

Sur Linux, le relais enregistre un petit profil client SPP auprès de BlueZ
(org.bluez.Profile1) : BlueZ découvre le canal RFCOMM du service « Serial
Port » (GAIA sur les INRICO B01/B02) et nous remet la socket. Si Python
dbus/GLib n'est pas disponible, le relais retombe sur une connexion RFCOMM
directe au canal indiqué (1 par défaut). Les octets reçus sont recopiés sur
la sortie standard ; le serveur Node interprète les jetons +PTT=P / +PTT=R.
Les journaux passent par la sortie d'erreur.
"""
import errno
import os
import signal
import socket
import sys
import threading
import time

SPP_UUID = '00001101-0000-1000-8000-00805f9b34fb'
LOG_PREFIX = '[BT-PTT]'


def log(message):
    sys.stderr.write('%s %s\n' % (LOG_PREFIX, message))
    sys.stderr.flush()


def emit(data):
    try:
        sys.stdout.buffer.write(data)
        sys.stdout.buffer.flush()
    except (BrokenPipeError, OSError):
        pass


def run_raw(mac, channel):
    running = True

    def stop(_signum, _frame):
        nonlocal running
        running = False

    signal.signal(signal.SIGTERM, stop)
    signal.signal(signal.SIGINT, stop)
    if not hasattr(socket, 'AF_BLUETOOTH') or not hasattr(socket, 'BTPROTO_RFCOMM'):
        log('support Bluetooth RFCOMM absent de Python')
        return 2
    last_error = ''
    while running:
        sock = None
        try:
            sock = socket.socket(socket.AF_BLUETOOTH, socket.SOCK_STREAM, socket.BTPROTO_RFCOMM)
            sock.settimeout(6)
            sock.connect((mac, channel))
            sock.settimeout(1)
            log('connecté (RFCOMM direct %s canal %s)' % (mac, channel))
            last_error = ''
            while running:
                try:
                    data = sock.recv(4096)
                except socket.timeout:
                    continue
                if not data:
                    break
                emit(data)
        except OSError as exc:
            message = str(exc) or exc.__class__.__name__
            if message != last_error:
                log('%s canal %s : %s' % (mac, channel, message))
                last_error = message
        finally:
            try:
                if sock is not None:
                    sock.close()
            except OSError:
                pass
        if running:
            time.sleep(1)
    return 0


def run_dbus(mac):
    """Retourne 2 si le profil SPP n'a pas pu être mis en place."""
    try:
        import dbus
        import dbus.service
        import dbus.mainloop.glib
        from gi.repository import GLib
    except Exception as exc:
        log('dbus/GLib indisponible : %s' % exc)
        return 2

    try:
        dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
        bus = dbus.SystemBus()
    except Exception as exc:
        log('bus système D-Bus indisponible : %s' % exc)
        return 2
    loop = GLib.MainLoop()
    profile_path = '/org/shackcore/btptt/p%d' % os.getpid()
    running = True
    state = {
        'connected': False,
        'connecting': False,
        'retry': None,
        'conn_seq': 0,
        'fd': None,
    }

    class Profile(dbus.service.Object):
        def __init__(self, connection, path):
            super().__init__(connection, path)

        @dbus.service.method('org.bluez.Profile1', in_signature='oha{sv}', out_signature='')
        def NewConnection(self, device, fd, properties):
            try:
                raw_fd = fd.take()
            except Exception as exc:
                log('descripteur SPP invalide : %s' % exc)
                return
            state['connected'] = True
            state['connecting'] = False
            state['conn_seq'] += 1
            state['fd'] = raw_fd
            seq = state['conn_seq']
            if state.get('retry') is not None:
                GLib.source_remove(state['retry'])
                state['retry'] = None
            log('profil SPP connecté (%s)' % mac)
            thread = threading.Thread(target=read_stream, args=(raw_fd, seq), daemon=True)
            thread.start()

        @dbus.service.method('org.bluez.Profile1', in_signature='o', out_signature='')
        def RequestDisconnection(self, device):
            drop_connection()

        @dbus.service.method('org.bluez.Profile1', in_signature='', out_signature='')
        def Release(self):
            drop_connection()

        @dbus.service.method('org.bluez.Profile1', in_signature='', out_signature='a{sv}')
        def GetProperties(self):
            return {}

    profile = Profile(bus, profile_path)
    manager = dbus.Interface(
        bus.get_object('org.bluez', '/org/bluez'),
        'org.bluez.ProfileManager1',
    )

    def schedule_retry():
        if state.get('retry') is not None or not running:
            return
        state['retry'] = GLib.timeout_add_seconds(2, retry_connect)

    def retry_connect():
        state['retry'] = None
        connect()
        return False

    def drop_connection():
        was_connected = state.get('connected') or state.get('connecting')
        state['connected'] = False
        state['connecting'] = False
        state['conn_seq'] += 1
        raw_fd = state.get('fd')
        state['fd'] = None
        if raw_fd is not None:
            try:
                os.close(raw_fd)
            except OSError:
                pass
        if was_connected and state.get('retry') is None and running:
            schedule_retry()

    def read_stream(raw_fd, seq):
        try:
            while running:
                try:
                    data = os.read(raw_fd, 4096)
                except OSError as exc:
                    if exc.errno in (errno.EINTR, errno.EAGAIN):
                        continue
                    break
                if not data:
                    break
                emit(data)
        finally:
            if state.get('conn_seq') == seq:
                GLib.idle_add(drop_connection)
            else:
                try:
                    os.close(raw_fd)
                except OSError:
                    pass

    def connect():
        if not running or state['connected'] or state['connecting']:
            return
        state['connecting'] = True
        try:
            om = dbus.Interface(
                bus.get_object('org.bluez', '/'),
                'org.freedesktop.DBus.ObjectManager',
            )
            path = None
            for candidate, interfaces in om.GetManagedObjects().items():
                device = interfaces.get('org.bluez.Device1')
                if device and str(device.get('Address', '')).upper() == mac.upper():
                    path = candidate
                    break
            if not path:
                log('appareil %s introuvable' % mac)
                state['connecting'] = False
                schedule_retry()
                return
            device = bus.get_object('org.bluez', path)
            devif = dbus.Interface(device, 'org.bluez.Device1')
            devif.ConnectProfile(
                SPP_UUID,
                reply_handler=lambda *_args: None,
                error_handler=connect_failed,
                timeout=20,
            )
        except Exception as exc:
            state['connecting'] = False
            log('connexion SPP impossible (%s)' % exc)
            schedule_retry()

    def connect_failed(exc):
        state['connecting'] = False
        log('connexion SPP refusée (%s)' % exc)
        schedule_retry()

    def stop(*_args):
        nonlocal running
        running = False
        if state.get('retry') is not None:
            try:
                GLib.source_remove(state['retry'])
            except Exception:
                pass
            state['retry'] = None
        loop.quit()

    GLib.unix_signal_add(GLib.PRIORITY_HIGH, signal.SIGTERM, stop)
    GLib.unix_signal_add(GLib.PRIORITY_HIGH, signal.SIGINT, stop)

    try:
        options = dbus.Dictionary({
            'Role': 'client',
            'AutoConnect': False,
            'RequireAuthentication': False,
            'RequireAuthorization': False,
            'Name': 'ShackCore Bluetooth PTT',
        }, signature='sv')
        manager.RegisterProfile(profile_path, SPP_UUID, options)
    except Exception as exc:
        log('profil SPP BlueZ refusé (%s)' % exc)
        return 2

    log('profil SPP BlueZ enregistré (%s)' % mac)
    connect()
    loop.run()
    try:
        manager.UnregisterProfile(profile_path)
    except Exception:
        pass
    return 0


def arm_parent_death_signal():
    """Évite qu'un relais reste orphelin si le serveur Node disparaît."""
    try:
        import ctypes
        libc = ctypes.CDLL('libc.so.6', use_errno=True)
        libc.prctl(1, signal.SIGTERM)  # PR_SET_PDEATHSIG
    except Exception:
        pass


def main():
    arm_parent_death_signal()
    if len(sys.argv) < 2:
        sys.stderr.write('usage: bluetooth-ptt.py <mac> [channel]\n')
        return 2
    mac = sys.argv[1].strip().upper()
    try:
        channel = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    except ValueError:
        channel = 1
    if not mac:
        return 2
    code = run_dbus(mac)
    if code == 2:
        log('passage en RFCOMM direct')
        return run_raw(mac, channel)
    return code


if __name__ == '__main__':
    raise SystemExit(main())
