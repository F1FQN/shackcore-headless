'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const fs = require('fs');
const path = require('path');

function fakeChild() {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.kill = () => {
    try { child.stdout.end(); } catch (_) {}
    try { child.stderr.end(); } catch (_) {}
    child.emit('exit', 0, 'SIGTERM');
  };
  return child;
}

const {
  BluetoothPtt,
  PttTokenParser,
  parseConnectedDevices,
  parseDeviceInfo,
  parseHfpLogLine,
  isHfpDisconnectLine,
  parseWirePlumberClientId,
  parseLogLevelValue,
  mergeBlueZLogLevel,
  hasBlueZLogPattern,
  TARGET_NAME,
} = require('../lib/bluetooth-ptt');

test('les appareils Bluetooth connectés sont reconnus', () => {
  const devices = parseConnectedDevices('Device 08:21:05:05:0B:13 B02PTT-0B13\nDevice AA:BB:CC:DD:EE:FF Téléphone\n');
  assert.deepEqual(devices, [
    { mac: '08:21:05:05:0B:13', name: 'B02PTT-0B13' },
    { mac: 'AA:BB:CC:DD:EE:FF', name: 'Téléphone' },
  ]);
  assert.ok(TARGET_NAME.test('B02PTT-0B13'));
  assert.ok(TARGET_NAME.test('INRICO B01'));
  assert.ok(!TARGET_NAME.test('Téléphone'));
});

test('l’info Bluetooth signale le service Serial Port', () => {
  const info = parseDeviceInfo(`Device 08:21:05:05:0B:13 (public)
	Name: B02PTT-0B13
	Connected: yes
	Paired: yes
	UUID: Serial Port               (00001101-0000-1000-8000-00805f9b34fb)
	UUID: Handsfree                 (0000111e-0000-1000-8000-00805f9b34fb)
`);
  assert.equal(info.name, 'B02PTT-0B13');
  assert.equal(info.connected, true);
  assert.equal(info.serialPort, true);
  const other = parseDeviceInfo('Name: Casque\nConnected: yes\nUUID: Audio Sink (0000110b)');
  assert.equal(other.serialPort, false);
});

test('le parseur PTT gère les jetons coupés, concaténés et le bruit', () => {
  const parser = new PttTokenParser();
  assert.deepEqual(parser.push(Buffer.from('bruit+PT')), []);
  assert.deepEqual(parser.push(Buffer.from('T=P+PTT=RC:GP*')), [true, false]);
  assert.deepEqual(parser.push(Buffer.from('+PTT=P\0+PTT=R\0')), [true, false]);
  assert.deepEqual(parser.push(Buffer.from('C:GP*+PTT=')), []);
  assert.deepEqual(parser.push(Buffer.from('R')), [false]);
});

test('un appui PTT n’est émis qu’une fois et le relâchement après tous les appareils', async () => {
  const events = [];
  const ptt = new BluetoothPtt({ onPtt: (on) => events.push(on), enabled: false });
  ptt.handlePtt('A', true);
  ptt.handlePtt('A', true);
  ptt.handlePtt('B', true);
  ptt.handlePtt('A', false);
  ptt.handlePtt('B', false);
  ptt.handlePtt('B', false);
  await ptt.queue;
  assert.deepEqual(events, [true, false]);
  assert.equal(ptt.status().ptt, false);
});

test('une déconnexion relâche un PTT encore appuyé', async () => {
  const events = [];
  const ptt = new BluetoothPtt({ onPtt: (on) => events.push(on), enabled: false });
  ptt.handlePtt('A', true);
  await ptt.queue;
  ptt.releaseDevice('A', 'déconnexion');
  await ptt.queue;
  assert.deepEqual(events, [true, false]);
});

test('le relais démarre un appareil SPP et transforme les jetons en PTT', async () => {
  const events = [];
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.kill = () => child.emit('exit', 0, 'SIGTERM');
  let spawned = null;
  const ptt = new BluetoothPtt({
    onPtt: (on) => events.push(on),
    pollMs: 60000,
    canMonitorHci: () => false,
    runCommand: async () => ({ ok: false, error: 'test' }),
    runBluetoothctl: async (args) => {
      if (args[0] === 'devices') return { ok: true, stdout: 'Device AA:BB:CC:DD:EE:FF B01PTT\n' };
      if (args[0] === 'info') {
        return { ok: true, stdout: 'Name: B01PTT\nConnected: yes\nUUID: Serial Port (00001101-0000-1000-8000-00805f9b34fb)\n' };
      }
      return { ok: true, stdout: '' };
    },
    spawnProcess: (command, args) => {
      spawned = { command, args };
      return child;
    },
  });
  await ptt.start();
  assert.ok(spawned);
  assert.equal(spawned.args[0], '-u');
  child.stdout.write(Buffer.from('+PTT=P'));
  await ptt.queue;
  assert.deepEqual(events, [true]);
  child.stdout.write(Buffer.from('+PTT=R'));
  await ptt.queue;
  assert.deepEqual(events, [true, false]);
  await ptt.stop();
  assert.equal(ptt.status().devices.length, 0);
});

test('les lignes HFP AT+XEVENT=TALK sont reconnues', () => {
  assert.deepEqual(parseHfpLogLine('D spa.bluez5.native [backend-native.c:2595:rfcomm_event]: RFCOMM << AT+XEVENT=TALK,1'), { on: true });
  assert.deepEqual(parseHfpLogLine('\x1b[1mD spa.bluez5.native: RFCOMM << AT+XEVENT=TALK,0\x1b[0m'), { on: false });
  assert.equal(parseHfpLogLine('RFCOMM << AT+BRSF=63'), null);
  assert.equal(isHfpDisconnectLine('I spa.bluez5.native [x]: lost RFCOMM connection.'), true);
});

test('les niveaux de log HFP sont fusionnés sans perdre le réglage existant', () => {
  assert.equal(mergeBlueZLogLevel(null), 'spa.bluez5.native:4');
  assert.equal(mergeBlueZLogLevel('2'), 'spa.bluez5.native:4,2');
  assert.equal(mergeBlueZLogLevel('2,wp-*:4'), 'spa.bluez5.native:4,2,wp-*:4');
  assert.equal(parseWirePlumberClientId(' 33. WirePlumber [1.6.10]\n 48. WirePlumber [client]\n'), 33);
  assert.equal(parseWirePlumberClientId(' 48. WirePlumber [client]\n'), null);
  assert.equal(parseLogLevelValue("update: id:33 key:'log.level' value:'2' type:''"), '2');
  assert.equal(parseLogLevelValue('Found settings metadata'), null);
  assert.equal(hasBlueZLogPattern('spa.bluez5.native:4,2'), true);
  assert.equal(hasBlueZLogPattern('2,spa.bluez5.native:D'), true);
  assert.equal(hasBlueZLogPattern('2,wp-*:4'), false);
});

test('les journaux HFP AT+XEVENT=TALK pilotent le relais PTT', async () => {
  const events = [];
  const calls = [];
  const children = [];
  const runCommand = async (command, args) => {
    calls.push([command, ...args]);
    if (command === 'wpctl' && args[0] === 'status') {
      return { ok: true, stdout: ' 33. WirePlumber [1.6.10]\n' };
    }
    if (command === 'wpctl' && args[0] === 'set-log-level') return { ok: true, stdout: '' };
    if (command === 'pw-metadata' && args[3] === 'log.level') {
      if (args[2] === '33') return { ok: true, stdout: '' };
      if (args.length === 4) return { ok: true, stdout: "update: id:0 key:'log.level' value:'2' type:''\n" };
      return { ok: true, stdout: '' };
    }
    if (command === 'journalctl') return { ok: true, stdout: '' };
    return { ok: true, stdout: '' };
  };
  const ptt = new BluetoothPtt({
    onPtt: (on) => events.push(on),
    pollMs: 60000,
    canMonitorHci: () => false,
    runCommand,
    runBluetoothctl: async () => ({ ok: true, stdout: '' }),
    spawnProcess: (command, args) => {
      const child = fakeChild();
      children.push({ command, args, child });
      return child;
    },
  });
  await ptt.start();
  const wire = children.find((entry) => entry.command === 'journalctl' && entry.args.includes('wireplumber'));
  assert.ok(wire, 'journal WirePlumber non lancé');
  wire.child.stdout.write('D spa.bluez5.native [backend-native.c:2595:rfcomm_event]: RFCOMM << AT+XEVENT=TALK,1\n');
  await ptt.queue;
  assert.deepEqual(events, [true]);
  wire.child.stdout.write('D spa.bluez5.native [backend-native.c:2595:rfcomm_event]: RFCOMM << AT+XEVENT=TALK,0\n');
  await ptt.queue;
  assert.deepEqual(events, [true, false]);
  await ptt.stop();
  assert.ok(calls.some((args) => args[0] === 'wpctl' && args[1] === 'set-log-level' && args[2] === '33' && args[3] === '-'));
  assert.ok(calls.some((args) => args[0] === 'pw-metadata' && args.includes('log.level') && args.includes('2')));
});

test('la pause du relais conserve les niveaux HFP du serveur local', async () => {
  const events = [];
  const calls = [];
  const runCommand = async (command, args) => {
    calls.push([command, ...args]);
    if (command === 'wpctl' && args[0] === 'status') {
      return { ok: true, stdout: ' 33. WirePlumber [1.6.10]\n' };
    }
    if (command === 'wpctl' && args[0] === 'set-log-level') return { ok: true, stdout: '' };
    if (command === 'pw-metadata' && args[3] === 'log.level') {
      if (args[2] === '33') return { ok: true, stdout: '' };
      if (args.length === 4) return { ok: true, stdout: "update: id:0 key:'log.level' value:'2' type:''\n" };
      return { ok: true, stdout: '' };
    }
    return { ok: true, stdout: '' };
  };
  const ptt = new BluetoothPtt({
    onPtt: (on) => events.push(on),
    pollMs: 60000,
    canMonitorHci: () => false,
    runCommand,
    runBluetoothctl: async () => ({ ok: true, stdout: '' }),
    spawnProcess: () => fakeChild(),
  });
  const isRestore = (args) => (args[0] === 'wpctl' && args[1] === 'set-log-level' && args[2] === '33' && args[3] === '-')
    || (args[0] === 'pw-metadata' && args.includes('log.level') && args.includes('2'));
  await ptt.start();
  const levelsBefore = ptt.hfp.levels.length;
  assert.ok(levelsBefore > 0, 'niveaux HFP non mémorisés');
  const restoresBefore = calls.filter(isRestore).length;
  await ptt.pause();
  assert.equal(ptt.started, false);
  assert.equal(ptt.paused, true);
  assert.equal(ptt.hfp.active, false);
  assert.equal(ptt.hfp.levels.length, levelsBefore);
  assert.equal(calls.filter(isRestore).length, restoresBefore, 'la pause ne doit pas restaurer les niveaux');
  await ptt.stop();
  assert.equal(ptt.paused, false);
  assert.ok(calls.filter(isRestore).length > restoresBefore, 'l’arrêt doit restaurer les niveaux');
});

test('le moniteur HCI transforme les commandes HFP en PTT', async () => {
  const events = [];
  const spawned = [];
  const ptt = new BluetoothPtt({
    onPtt: (on) => events.push(on),
    pollMs: 60000,
    canMonitorHci: () => true,
    runBluetoothctl: async () => ({ ok: true, stdout: '' }),
    runCommand: async () => ({ ok: false, error: 'HFP logs indisponibles en test' }),
    spawnProcess: (command, args) => {
      const child = fakeChild();
      spawned.push({ command, args, child });
      return child;
    },
  });
  await ptt.start();
  const hci = spawned.find((entry) => entry.args.some((arg) => /bluetooth-hci-ptt\.py$/.test(arg)));
  assert.ok(hci, 'relais HCI non lancé');
  hci.child.stdout.write('+PTT=P\n');
  await ptt.queue;
  assert.deepEqual(events, [true]);
  hci.child.stdout.write('+PTT=R\n');
  await ptt.queue;
  assert.deepEqual(events, [true, false]);
  assert.equal(ptt.status().hci.active, true);
  await ptt.stop();
  assert.equal(ptt.status().hci.active, false);
});

test('le serveur démarre le relais Bluetooth et le relié au PTT', () => {
  const root = path.join(__dirname, '..');
  const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
  const helper = fs.readFileSync(path.join(root, 'lib', 'bluetooth-ptt.py'), 'utf8');
  assert.match(server, /new BluetoothPtt\(/);
  assert.match(server, /onPtt: \(on\) => manager\.setPtt\(on\)/);
  assert.match(server, /bluetoothPtt\.start\(\)/);
  assert.match(server, /bluetoothPtt\.stop\(\)/);
  assert.match(fs.readFileSync(path.join(root, 'lib', 'bluetooth-ptt.js'), 'utf8'), /AT\+XEVENT/);
  const hci = fs.readFileSync(path.join(root, 'lib', 'bluetooth-hci-ptt.py'), 'utf8');
  assert.match(hci, /HCI_CHANNEL_MONITOR/);
  assert.match(hci, /AT\+XEVENT=TALK/);
  const service = fs.readFileSync(path.join(root, 'image', 'overlay', 'etc', 'systemd', 'system', 'shackcore-headless.service'), 'utf8');
  assert.match(service, /AmbientCapabilities=CAP_NET_RAW/);
  assert.match(helper, /org\.bluez\.Profile1/);
  assert.match(helper, /00001101-0000-1000-8000-00805f9b34fb/);
  assert.match(helper, /\+PTT/);
});

test('les manuels décrivent le PTT SPP des INRICO B01/B02', () => {
  const root = path.join(__dirname, '..');
  for (const name of ['manual.md', 'manual.en.md', 'manual.es.md', 'manual.it.md', 'manual.pt.md']) {
    const text = fs.readFileSync(path.join(root, 'docs', 'manual', name), 'utf8');
    assert.match(text, /\+PTT=P/, name);
    assert.match(text, /\+PTT=R/, name);
    assert.match(text, /SHACKCORE_BT_PTT/, name);
    assert.match(text, /SPP/, name);
    assert.match(text, /AT\+XEVENT=TALK/, name);
  }
});
