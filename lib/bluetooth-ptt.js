'use strict';

/**
 * PTT Bluetooth par Serial Port Profile (RFCOMM).
 *
 * Les micros-casques INRICO B01/B02 exposent leur bouton PTT sur leur service
 * SPP (« GAIA ») sous forme de jetons texte `+PTT=P` / `+PTT=R`. Le petit
 * relais Python ouvre le canal RFCOMM et recopie les octets ; ce module
 * interprète les jetons, se reconnecte et pilote le PTT du serveur.
 *
 * Le bouton agit ainsi comme un vrai alternat matériel, sans dépendre du focus
 * du navigateur ni d'une émulation de barre d'espace.
 */

const { execFile, execFileSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const readline = require('readline');

const SPP_UUID = '00001101-0000-1000-8000-00805f9b34fb';
const TARGET_NAME = /B0[12]|INRICO|PTT|RSM/i;
const PTT_TOKENS = [
  { text: '+PTT=P', on: true },
  { text: '+PTT=R', on: false },
];

function runBluetoothctl(args) {
  return new Promise((resolve) => {
    execFile('bluetoothctl', args, {
      timeout: 4000,
      env: { ...process.env, LC_ALL: 'C', NO_COLOR: '1' },
    }, (err, stdout, stderr) => {
      if (err) resolve({ ok: false, error: String(stderr || err.message || '').trim() || 'bluetoothctl indisponible' });
      else resolve({ ok: true, stdout: String(stdout || '') });
    });
  });
}

function runCommand(command, args, timeout = 5000) {
  return new Promise((resolve) => {
    execFile(command, args, {
      timeout,
      env: { ...process.env, LC_ALL: 'C', NO_COLOR: '1' },
    }, (err, stdout, stderr) => {
      if (err) resolve({ ok: false, error: String(stderr || err.message || '').trim() });
      else resolve({ ok: true, stdout: String(stdout || '') });
    });
  });
}

// Les boutons PTT INRICO sont annoncés par un AT+XEVENT HFP. WirePlumber/PipeWire
// les journalisent au niveau debug du topic bluez5 natif.
function parseHfpLogLine(line) {
  const text = String(line || '').replace(/\x1b\[[0-9;]*m/g, '');
  const match = text.match(/RFCOMM\s*<<\s*AT\+XEVENT\s*=\s*TALK\s*,\s*([01])/i);
  if (!match) return null;
  return { on: match[1] === '1' };
}

function isHfpDisconnectLine(line) {
  return /lost RFCOMM connection/i.test(String(line || ''));
}

function parseWirePlumberClientId(stdout) {
  const match = String(stdout || '').match(/^\s*(\d+)\.\s+WirePlumber\s+(?!\[client\])/m);
  return match ? Number(match[1]) : null;
}

function parseLogLevelValue(stdout) {
  const match = String(stdout || '').match(/value:'([^']*)'/);
  return match ? match[1] : null;
}

// Préfixe le topic natif en debug sans élever le niveau global du démon.
function mergeBlueZLogLevel(current) {
  const base = String(current ?? '').trim();
  return base ? `spa.bluez5.native:4,${base}` : 'spa.bluez5.native:4';
}

function hasBlueZLogPattern(value) {
  return /(?:^|,)\s*spa\.bluez5\.native\s*:\s*(?:[DT]|[45])\b/i.test(String(value || ''));
}

// CAP_NET_RAW permet d'ouvrir le canal HCI monitor et de lire passivement les
// commandes HFP, y compris sous PulseAudio (image Raspberry Pi).
function hasNetRawCapability() {
  try {
    const status = fs.readFileSync('/proc/self/status', 'utf8');
    const match = status.match(/^CapEff:\s*([0-9a-f]+)/m);
    if (!match) return false;
    return (BigInt('0x' + match[1]) & (1n << 13n)) !== 0n;
  } catch (_) {
    return false;
  }
}

function parseConnectedDevices(stdout) {
  const devices = [];
  for (const line of String(stdout || '').split('\n')) {
    const match = line.trim().match(/^Device\s+([0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2}){5})\s+(.+)$/);
    if (!match) continue;
    devices.push({ mac: match[1].toUpperCase(), name: match[2].trim() });
  }
  return devices;
}

function parseDeviceInfo(stdout) {
  const text = String(stdout || '');
  const name = (text.match(/^\s*Name:\s*(.+)$/m) || [])[1] || '';
  return {
    name: name.trim(),
    connected: /^\s*Connected:\s*yes\s*$/mi.test(text),
    serialPort: /^\s*UUID:\s*Serial Port\b/mi.test(text) || text.includes(SPP_UUID),
  };
}

// Analyse incrémentale des jetons PTT : gère un jeton coupé entre deux
// lectures, plusieurs jetons concaténés, les octets nuls et le bruit.
class PttTokenParser {
  constructor() {
    this.buffer = '';
  }

  push(chunk) {
    const text = Buffer.isBuffer(chunk) ? chunk.toString('latin1') : String(chunk ?? '');
    this.buffer += text;
    const events = [];
    for (;;) {
      let best = -1;
      let token = null;
      for (const candidate of PTT_TOKENS) {
        const index = this.buffer.indexOf(candidate.text);
        if (index >= 0 && (best < 0 || index < best)) {
          best = index;
          token = candidate;
        }
      }
      if (token) {
        events.push(token.on);
        this.buffer = this.buffer.slice(best + token.text.length);
        continue;
      }
      // Ne conserver qu'un éventuel début de jeton arrivé en fin de lecture.
      let keep = 0;
      for (const candidate of PTT_TOKENS) {
        for (let length = Math.min(candidate.text.length - 1, this.buffer.length); length > 0; length--) {
          if (this.buffer.endsWith(candidate.text.slice(0, length))) {
            if (length > keep) keep = length;
            break;
          }
        }
      }
      this.buffer = this.buffer.slice(this.buffer.length - keep);
      break;
    }
    return events;
  }
}

class BluetoothPtt {
  constructor(options = {}) {
    this.onPtt = typeof options.onPtt === 'function' ? options.onPtt : () => {};
    this.log = typeof options.log === 'function' ? options.log : () => {};
    this.runBluetoothctl = typeof options.runBluetoothctl === 'function' ? options.runBluetoothctl : runBluetoothctl;
    this.spawnProcess = typeof options.spawnProcess === 'function' ? options.spawnProcess : spawn;
    this.runCommand = typeof options.runCommand === 'function' ? options.runCommand : runCommand;
    this.canMonitorHci = typeof options.canMonitorHci === 'function' ? options.canMonitorHci : hasNetRawCapability;
    this.enabled = options.enabled !== false && process.env.SHACKCORE_BT_PTT !== '0';
    this.python = options.python || process.env.SHACKCORE_PYTHON
      || (fs.existsSync('/usr/bin/python3') ? '/usr/bin/python3' : 'python3');
    this.script = options.script || path.join(__dirname, 'bluetooth-ptt.py');
    this.hciScript = options.hciScript || path.join(__dirname, 'bluetooth-hci-ptt.py');
    this.channel = Math.max(1, Number(options.channel || process.env.SHACKCORE_BT_PTT_CHANNEL || 1) || 1);
    this.pollMs = Math.max(1000, Number(options.pollMs || 5000) || 5000);
    this.forcedMac = String(options.mac ?? process.env.SHACKCORE_BT_PTT_MAC ?? '').trim().toUpperCase();
    this.children = new Map();
    this.parsers = new Map();
    this.pressed = new Set();
    this.overallPressed = false;
    this.queue = Promise.resolve();
    this.retryAt = new Map();
    this.timer = null;
    this.started = false;
    this.stopping = false;
    this.lastMessage = '';
    this.lastMessageAt = 0;
    this.hfp = {
      active: false,
      starting: false,
      exitHook: false,
      children: new Map(),
      levels: [],
      available: 0,
    };
    this.hci = {
      child: null,
      parser: null,
      unavailable: false,
      retryAt: 0,
    };
  }

  emitPtt(on) {
    this.queue = this.queue
      .then(() => this.onPtt(!!on))
      .catch((err) => this.log(`[BT-PTT] commande PTT impossible : ${err.message}`));
  }

  handlePtt(mac, on) {
    if (on) {
      this.pressed.add(mac);
      if (this.overallPressed) return;
      this.overallPressed = true;
      this.log(`[BT-PTT] appui PTT (${mac})`);
      this.emitPtt(true);
      return;
    }
    this.pressed.delete(mac);
    if (!this.overallPressed || this.pressed.size) return;
    this.overallPressed = false;
    this.log(`[BT-PTT] relâchement PTT (${mac})`);
    this.emitPtt(false);
  }

  releaseDevice(mac, reason) {
    const wasPressed = this.pressed.delete(mac);
    if (wasPressed) this.log(`[BT-PTT] relâchement PTT (${reason})`);
    if (this.overallPressed && !this.pressed.size) {
      this.overallPressed = false;
      this.emitPtt(false);
    }
  }

  logThrottled(message) {
    if (message === this.lastMessage && Date.now() - this.lastMessageAt < 60000) return;
    this.lastMessage = message;
    this.lastMessageAt = Date.now();
    this.log(message);
  }

  async setHfpLogLevels() {
    this.hfp.available = 0;
    // WirePlumber (version actuelle) porte le backend HFP natif.
    const status = await this.runCommand('wpctl', ['status']);
    if (status.ok) {
      const id = parseWirePlumberClientId(status.stdout);
      if (id != null) {
        const current = await this.runCommand('pw-metadata', ['-n', 'settings', String(id), 'log.level']);
        const original = current.ok ? parseLogLevelValue(current.stdout) : null;
        if (hasBlueZLogPattern(original)) {
          this.hfp.available++;
        } else {
          const set = await this.runCommand('wpctl', ['set-log-level', String(id), mergeBlueZLogLevel(original)]);
          if (set.ok) {
            this.hfp.levels.push({ kind: 'wireplumber', id, original });
            this.hfp.available++;
          } else {
            this.logThrottled(`[BT-PTT] journal WirePlumber non activé : ${set.error}`);
          }
        }
      } else {
        this.logThrottled('[BT-PTT] client WirePlumber introuvable');
      }
    } else {
      this.logThrottled(`[BT-PTT] wpctl indisponible : ${status.error}`);
    }
    // PipeWire (anciennes versions, ou backend chargé dans le démon PipeWire).
    const current = await this.runCommand('pw-metadata', ['-n', 'settings', '0', 'log.level']);
    if (current.ok) {
      const original = parseLogLevelValue(current.stdout);
      if (hasBlueZLogPattern(original)) {
        this.hfp.available++;
      } else {
        const set = await this.runCommand('pw-metadata', [
          '-n', 'settings', '0', 'log.level', mergeBlueZLogLevel(original), '',
        ]);
        if (set.ok) {
          this.hfp.levels.push({ kind: 'pipewire', id: 0, original });
          this.hfp.available++;
        } else {
          this.logThrottled(`[BT-PTT] journal PipeWire non activé : ${set.error}`);
        }
      }
    } else {
      this.logThrottled(`[BT-PTT] pw-metadata indisponible : ${current.error}`);
    }
  }

  async startJournalMonitor(unit) {
    if (this.hfp.children.has(unit) || this.stopping) return;
    const checkArgs = ['-u', unit, '-n', '0', '-o', 'cat', '--no-pager'];
    const userCheck = await this.runCommand('journalctl', ['--user', ...checkArgs]);
    let mode = userCheck.ok ? 'user' : '';
    if (!mode) {
      const systemCheck = await this.runCommand('journalctl', checkArgs);
      if (systemCheck.ok) mode = 'system';
    }
    if (!mode) {
      this.logThrottled(`[BT-PTT] journal ${unit} indisponible`);
      return;
    }
    const args = [...(mode === 'user' ? ['--user'] : []), '-u', unit, '-f', '-o', 'cat', '-n', '0', '--no-pager'];
    const child = this.spawnProcess('journalctl', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    this.hfp.children.set(unit, child);
    const lines = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
    lines.on('line', (line) => this.handleHfpLine(line));
    child.stderr.on('data', (chunk) => {
      const text = String(chunk || '').trim();
      if (!text) return;
      this.logThrottled(/^\[BT-PTT\]/.test(text) ? text.slice(0, 240) : `[BT-PTT] ${text.slice(0, 240)}`);
    });
    child.on('error', (err) => {
      if (this.hfp.children.get(unit) === child) this.hfp.children.delete(unit);
      this.logThrottled(`[BT-PTT] journal ${unit} : ${err.message}`);
    });
    child.on('exit', (code, signal) => {
      if (this.hfp.children.get(unit) === child) this.hfp.children.delete(unit);
      if (!this.stopping && code) this.logThrottled(`[BT-PTT] journal ${unit} arrêté (${code ?? signal})`);
    });
  }

  handleHfpLine(line) {
    const parsed = parseHfpLogLine(line);
    if (parsed) {
      this.handlePtt('hfp', parsed.on);
      return;
    }
    if (isHfpDisconnectLine(line)) this.releaseDevice('hfp', 'déconnexion HFP');
  }

  startHciMonitor() {
    if (!this.enabled || this.stopping || this.hci.child || this.hci.unavailable) return Promise.resolve(false);
    if (!this.canMonitorHci()) {
      this.hci.unavailable = true;
      return Promise.resolve(false);
    }
    if (Date.now() < this.hci.retryAt) return Promise.resolve(false);
    const child = this.spawnProcess(this.python, ['-u', this.hciScript], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PYTHONUNBUFFERED: '1' },
    });
    const parser = new PttTokenParser();
    this.hci.child = child;
    this.hci.parser = parser;
    let timer = null;
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve(ok);
    };
    let resolve;
    const probe = new Promise((settledFn) => { resolve = settledFn; });
    child.stdout.on('data', (chunk) => {
      for (const on of parser.push(chunk)) this.handlePtt('hfp', on);
    });
    child.stderr.on('data', (chunk) => {
      const text = String(chunk || '').trim();
      if (!text) return;
      this.logThrottled(/^\[BT-PTT\]/.test(text) ? text.slice(0, 300) : `[BT-PTT] ${text.slice(0, 300)}`);
    });
    child.on('error', (err) => {
      if (this.hci.child === child) {
        this.hci.child = null;
        this.hci.parser = null;
      }
      this.hci.retryAt = Date.now() + 30000;
      if (!this.hfp.active) this.releaseDevice('hfp', 'moniteur HCI indisponible');
      this.logThrottled(`[BT-PTT] moniteur HCI : ${err.message}`);
      finish(false);
    });
    child.on('exit', (code, signal) => {
      if (this.hci.child === child) {
        this.hci.child = null;
        this.hci.parser = null;
      }
      if (!this.hfp.active) this.releaseDevice('hfp', 'moniteur HCI arrêté');
      if (this.stopping) {
        finish(false);
        return;
      }
      if (code === 2) this.hci.unavailable = true;
      else this.hci.retryAt = Date.now() + 15000;
      if (code) this.logThrottled(`[BT-PTT] moniteur HCI arrêté (${code ?? signal})`);
      finish(false);
      // Si le moniteur HCI tombe, tenter le journal WirePlumber/PipeWire.
      if (!this.hfp.active) {
        setTimeout(() => {
          if (!this.stopping && !this.hci.child && !this.hfp.active) {
            this.startHfpMonitor().catch((err) => this.logThrottled(`[BT-PTT] ${err.message}`));
          }
        }, 500).unref?.();
      }
    });
    timer = setTimeout(() => finish(!!this.hci.child), 300);
    timer.unref?.();
    return probe;
  }

  stopHciMonitor() {
    const child = this.hci.child;
    if (child) {
      this.hci.child = null;
      this.hci.parser = null;
      try { child.kill('SIGTERM'); } catch (_) {}
    }
    if (!this.hfp.active) this.releaseDevice('hfp', 'arrêt');
  }

  registerHfpExitHook() {
    if (this.hfp.exitHook) return;
    this.hfp.exitHook = true;
    process.once('exit', () => {
      for (const level of this.hfp.levels) {
        try {
          if (level.kind === 'wireplumber') {
            execFileSync('wpctl', ['set-log-level', String(level.id), level.original != null ? level.original : '-'], { timeout: 2000, stdio: 'ignore' });
          } else if (level.kind === 'pipewire') {
            if (level.original != null) {
              execFileSync('pw-metadata', ['-n', 'settings', '0', 'log.level', level.original, ''], { timeout: 2000, stdio: 'ignore' });
            } else {
              execFileSync('pw-metadata', ['-n', 'settings', '-d', '0', 'log.level'], { timeout: 2000, stdio: 'ignore' });
            }
          }
        } catch (_) {}
      }
      this.hfp.levels = [];
      for (const child of this.hfp.children.values()) {
        try { child.kill('SIGKILL'); } catch (_) {}
      }
      this.hfp.children.clear();
      if (this.hci.child) {
        try { this.hci.child.kill('SIGKILL'); } catch (_) {}
        this.hci.child = null;
        this.hci.parser = null;
      }
    });
  }

  async startHfpMonitor() {
    if (!this.enabled || this.stopping || this.hfp.active || this.hfp.starting) return;
    this.hfp.starting = true;
    this.registerHfpExitHook();
    try {
      await this.setHfpLogLevels();
      if (this.stopping) return;
      if (this.hfp.available === 0) {
        this.logThrottled('[BT-PTT] écoute HFP indisponible : journal WirePlumber/PipeWire inaccessible');
        return;
      }
      await this.startJournalMonitor('wireplumber');
      if (this.stopping) return;
      await this.startJournalMonitor('pipewire');
      if (this.stopping) return;
      this.hfp.active = this.hfp.children.size > 0;
      if (!this.hfp.active) {
        await this.restoreHfpLogLevels();
        this.hfp.available = 0;
        this.logThrottled('[BT-PTT] écoute HFP indisponible : journal WirePlumber/PipeWire introuvable');
        return;
      }
      this.log('[BT-PTT] écoute HFP AT+XEVENT (journal WirePlumber/PipeWire)');
    } catch (err) {
      this.logThrottled(`[BT-PTT] écoute HFP indisponible : ${err.message}`);
    } finally {
      this.hfp.starting = false;
    }
  }

  async restoreHfpLogLevels() {
    for (const level of [...this.hfp.levels].reverse()) {
      if (level.kind === 'wireplumber') {
        const args = ['set-log-level', String(level.id)];
        if (level.original != null) await this.runCommand('wpctl', [...args, level.original]);
        else await this.runCommand('wpctl', [...args, '-']);
      } else if (level.kind === 'pipewire') {
        if (level.original != null) {
          await this.runCommand('pw-metadata', ['-n', 'settings', '0', 'log.level', level.original, '']);
        } else {
          await this.runCommand('pw-metadata', ['-n', 'settings', '-d', '0', 'log.level']);
        }
      }
    }
    this.hfp.levels = [];
  }

  async stopHfpMonitor({ keepLevels = false } = {}) {
    // Laisser finir un démarrage en cours : il vérifie `stopping` et nous
    // laisse ainsi récupérer les niveaux de log qu'il vient de modifier.
    for (let i = 0; i < 12 && this.hfp.starting; i++) {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    for (const [unit, child] of [...this.hfp.children]) {
      this.hfp.children.delete(unit);
      try { child.kill('SIGTERM'); } catch (_) {}
    }
    this.releaseDevice('hfp', keepLevels ? 'pause' : 'arrêt');
    if (!keepLevels) {
      await this.restoreHfpLogLevels();
      this.hfp.available = 0;
    }
    this.hfp.active = false;
  }

  async deviceInfo(mac) {
    const result = await this.runBluetoothctl(['info', mac]);
    if (!result.ok) return { name: '', connected: false, serialPort: false };
    return parseDeviceInfo(result.stdout);
  }

  startDevice(device) {
    if (this.stopping || this.children.has(device.mac)) return;
    const child = this.spawnProcess(this.python, ['-u', this.script, device.mac, String(this.channel)], {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PYTHONUNBUFFERED: '1' },
    });
    const parser = new PttTokenParser();
    this.children.set(device.mac, child);
    this.parsers.set(device.mac, parser);
    child.stdout.on('data', (chunk) => {
      for (const on of parser.push(chunk)) this.handlePtt(device.mac, on);
    });
    child.stderr.on('data', (chunk) => {
      const text = String(chunk || '').trim();
      if (!text) return;
      this.logThrottled(/^\[BT-PTT\]/.test(text) ? text.slice(0, 300) : `[BT-PTT] ${text.slice(0, 300)}`);
    });
    child.on('error', (err) => {
      if (this.children.get(device.mac) === child) {
        this.children.delete(device.mac);
        this.parsers.delete(device.mac);
      }
      this.releaseDevice(device.mac, 'processus indisponible');
      this.retryAt.set(device.mac, Date.now() + 30000);
      this.log(`[BT-PTT] ${device.name || device.mac} : ${err.message}`);
    });
    child.on('exit', (code, signal) => {
      if (this.children.get(device.mac) === child) {
        this.children.delete(device.mac);
        this.parsers.delete(device.mac);
      }
      this.releaseDevice(device.mac, 'déconnexion');
      if (!this.stopping) {
        this.retryAt.set(device.mac, Date.now() + 10000);
        if (code) this.logThrottled(`[BT-PTT] relais arrêté (${code ?? signal})`);
      }
    });
  }

  stopDevice(mac, reason) {
    const child = this.children.get(mac);
    if (child) {
      this.children.delete(mac);
      this.parsers.delete(mac);
      try { child.kill('SIGTERM'); } catch (_) {}
    }
    this.releaseDevice(mac, reason);
  }

  async refresh() {
    if (!this.started || this.stopping) return;
    if (this.forcedMac) {
      const info = await this.deviceInfo(this.forcedMac);
      if (info.connected && info.serialPort) this.startDevice({ mac: this.forcedMac, name: info.name || this.forcedMac });
      else this.stopDevice(this.forcedMac, 'déconnecté');
      if (!info.connected) this.releaseDevice('hfp', 'déconnecté');
      return;
    }
    const listed = await this.runBluetoothctl(['devices', 'Connected']);
    if (!listed.ok) {
      this.logThrottled(`[BT-PTT] ${listed.error || 'bluetoothctl indisponible'}`);
      return;
    }
    const devices = parseConnectedDevices(listed.stdout).filter((device) => TARGET_NAME.test(device.name));
    if (!devices.length) this.releaseDevice('hfp', 'déconnecté');
    const connected = new Set(devices.map((device) => device.mac));
    for (const mac of [...this.children.keys()]) {
      if (!connected.has(mac)) this.stopDevice(mac, 'déconnecté');
    }
    // Un seul profil SPP client est enregistré à la fois : garder le premier
    // relais actif et ne démarrer un autre appareil que s'il n'y en a aucun.
    if (this.children.size) {
      const keep = this.children.keys().next().value;
      for (const mac of [...this.children.keys()]) {
        if (mac !== keep) this.stopDevice(mac, 'doublon');
      }
      return;
    }
    for (const device of devices) {
      if ((this.retryAt.get(device.mac) || 0) > Date.now()) continue;
      const info = await this.deviceInfo(device.mac);
      if (!info.connected || !info.serialPort) continue;
      this.startDevice({ mac: device.mac, name: info.name || device.name });
      break;
    }
  }

  async start() {
    if (this.started) return;
    if (!this.enabled) {
      this.log('[BT-PTT] désactivé');
      return;
    }
    this.started = true;
    this.stopping = false;
    this.paused = false;
    const hciStarted = await this.startHciMonitor();
    if (!hciStarted) await this.startHfpMonitor();
    await this.refresh();
    if (!this.hci.child && !this.hfp.active) {
      this.logThrottled('[BT-PTT] aucun canal PTT HFP actif : accorder CAP_NET_RAW au service ou vérifier WirePlumber/PipeWire');
    }
    this.timer = setInterval(() => {
      this.startHciMonitor();
      if (!this.hci.child && !this.hfp.active) this.startHfpMonitor().catch((err) => this.logThrottled(`[BT-PTT] ${err.message}`));
      this.refresh().catch((err) => this.logThrottled(`[BT-PTT] ${err.message}`));
    }, this.pollMs);
    if (typeof this.timer.unref === 'function') this.timer.unref();
  }

  // Suspend l'écoute locale sans rendre les niveaux de log HFP : un serveur
  // ShackCore local peut avoir besoin du journal debug que nous avons activé.
  // Un appel ultérieur à start() reprend l'écoute avec ces mêmes niveaux.
  async pause() {
    if (!this.started) return;
    this.stopping = true;
    this.started = false;
    this.paused = true;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.stopHciMonitor();
    await this.stopHfpMonitor({ keepLevels: true });
    for (const mac of [...this.children.keys()]) this.stopDevice(mac, 'pause');
    if (this.overallPressed) {
      this.overallPressed = false;
      this.pressed.clear();
      this.emitPtt(false);
    }
    await this.queue;
  }

  async stop() {
    this.stopping = true;
    this.started = false;
    this.paused = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.stopHciMonitor();
    await this.stopHfpMonitor();
    for (const mac of [...this.children.keys()]) this.stopDevice(mac, 'arrêt');
    if (this.overallPressed) {
      this.overallPressed = false;
      this.pressed.clear();
      this.emitPtt(false);
    }
    await this.queue;
  }

  status() {
    return {
      enabled: this.enabled,
      started: this.started,
      paused: this.paused,
      channel: this.channel,
      devices: [...this.children.keys()],
      pressed: [...this.pressed],
      ptt: this.overallPressed,
      mac: this.forcedMac,
      hfp: {
        active: this.hfp.active,
        starting: this.hfp.starting,
        journals: [...this.hfp.children.keys()],
      },
      hci: {
        active: !!this.hci.child,
        unavailable: this.hci.unavailable,
      },
    };
  }
}

module.exports = {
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
  hasNetRawCapability,
  TARGET_NAME,
  SPP_UUID,
};
