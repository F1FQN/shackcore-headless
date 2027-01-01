#!/usr/bin/env node
'use strict';

/**
 * ShackCore Headless — terminal setup and background server.
 *
 * No browser is opened. Required fields are entered in the terminal, the
 * USB/CAT link is tested with Hamlib, the serial device is released first,
 * and the server is then detached so the shell prompt returns immediately.
 */

const { spawn, spawnSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const os = require('os');
const path = require('path');
const readline = require('readline');

const APP_ROOT = path.resolve(__dirname, '..');
const VERSION = require(path.join(APP_ROOT, 'package.json')).version;
const PORT = Number(process.env.SHACKCORE_PORT || 7300);
const HTTPS_PORT = Number(process.env.SHACKCORE_HTTPS_PORT || 7388);
const { resolveBindHost, probeHost, urlHost } = require(path.join(APP_ROOT, 'lib', 'bind-host'));
const { ICOM_MODELS } = require(path.join(APP_ROOT, 'lib', 'icom-models'));
const BIND = resolveBindHost();
const HOST = BIND.host;
const IGNORED_HOST = BIND.ignored;
const URL = `http://${urlHost(probeHost(HOST))}:${PORT}/`;
const DEBUG = /^(1|true|yes|on)$/i.test(String(process.env.SHACKCORE_DEBUG || '').trim());
const configHome = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
const dataHome = process.env.XDG_DATA_HOME || path.join(os.homedir(), '.local', 'share');
const { portableProfileRoot, migrateLegacyProfile } = require(path.join(APP_ROOT, 'lib', 'media-store'));
const portableRoot = portableProfileRoot();
const dataDir = process.env.SHACKCORE_DATA_DIR
  || (portableRoot ? path.join(portableRoot, 'config') : path.join(configHome, 'shackcore-headless'));
const runtimeDir = process.env.SHACKCORE_RUNTIME_DIR
  || (portableRoot ? path.join(portableRoot, 'runtime') : path.join(dataHome, 'shackcore-headless', 'runtime'));
if (portableRoot && !process.env.SHACKCORE_MEDIA_DIR) process.env.SHACKCORE_MEDIA_DIR = portableRoot;
const configFile = process.env.SHACKCORE_CONFIG || path.join(dataDir, 'config.json');
const pidFile = path.join(dataDir, 'server.pid');
const logFile = path.join(dataDir, 'server.log');
process.env.SHACKCORE_CONFIG = configFile;

const { loadConfig, saveConfig } = require(path.join(APP_ROOT, 'lib', 'config'));
const { validatePassword, hashPassword } = require(path.join(APP_ROOT, 'lib', 'auth'));

// Modèles strictement compatibles : CI-V USB + audio USB.
// Les adresses CI-V par défaut viennent de lib/icom-models.js, aligné sur Hamlib.
const MODELS = ICOM_MODELS.map((m) => ({ label: m.name, value: m.id, civ: m.civ }));

fs.mkdirSync(dataDir, { recursive: true });

function log(text = '') { console.log(text); }

if (portableRoot) {
  // Première ouverture portable : reprendre la configuration de l'installation
  // précédente (AppImage/desktop) pour ne pas repartir de zéro.
  migrateLegacyProfile({
    targetDataDir: dataDir,
    legacyDataDir: path.join(configHome, 'shackcore-headless'),
    log,
  });
}

function banner() {
  log('');
  log('  +----------------------------------------------------------+');
  log('  |  ShackCore Headless - no-window server                   |');
  log(`  |  Version ${VERSION.padEnd(48)}|`);
  log('  +----------------------------------------------------------+');
  log('');
}

function askText(label, defaultValue, validate) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error(`Terminal input required for "${label}".`);
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    const suffix = defaultValue ? ` [${defaultValue}]` : '';
    rl.question(`${label}${suffix}: `, (answer) => {
      rl.close();
      const value = String(answer || defaultValue || '').trim();
      const error = validate ? validate(value) : '';
      if (error) {
        log(`  x ${error}`);
        resolve(askText(label, defaultValue, validate));
        return;
      }
      resolve(value);
    });
  });
}

function askMasked(label) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error('Terminal input required.');
  }
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const stdout = process.stdout;
    const previousRaw = stdin.isRaw;
    let value = '';

    const cleanup = () => {
      stdin.removeListener('keypress', onKey);
      if (stdin.isTTY) stdin.setRawMode(previousRaw || false);
      stdin.pause();
      stdout.write('\x1b[?25h');
    };

    const onKey = (str, key) => {
      if (!key) return;
      if (key.ctrl && key.name === 'c') {
        cleanup();
        stdout.write('\n');
        reject(new Error('Cancelled.'));
        return;
      }
      if (key.name === 'return' || key.name === 'enter') {
        cleanup();
        stdout.write('\n');
        resolve(value);
        return;
      }
      if (key.name === 'backspace') {
        if (value) {
          value = value.slice(0, -1);
          stdout.write('\b \b');
        }
        return;
      }
      if (key.ctrl && key.name === 'u') {
        value = '';
        stdout.write(`\r\x1b[2K${label}: `);
        return;
      }
      // Some keyboards send special characters (AltGr, dead keys) with
      // ctrl/meta flags. Accept any printable text; only control sequences
      // are ignored.
      if (str && !/[\x00-\x1f\x7f]/.test(str)) {
        value += str;
        stdout.write('*'.repeat(str.length));
        return;
      }
      if (key.ctrl || key.meta || key.name === 'tab') return;
    };

    // Raw mode and hidden echo are set before the label is printed, so the
    // typed password can never be echoed to the terminal.
    readline.emitKeypressEvents(stdin);
    stdin.setRawMode(true);
    stdin.resume();
    stdout.write('\x1b[?25l');
    stdout.write(`${label}: `);
    stdin.on('keypress', onKey);
  });
}

function selectMenu(title, items, options = {}) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error(`Interactive terminal required for "${title}".`);
  }
  const searchable = !!options.searchable;
  const defaultIndex = Math.max(0, Math.min(items.length - 1, options.defaultIndex || 0));
  return new Promise((resolve, reject) => {
    let index = defaultIndex;
    let query = '';
    let lines = 0;
    const stdin = process.stdin;
    const stdout = process.stdout;
    const previousRaw = stdin.isRaw;
    let filtered = items.slice();

    const refresh = () => {
      filtered = searchable && query
        ? items.filter((item) => item.label.toLowerCase().includes(query.toLowerCase()))
        : items.slice();
      if (!filtered.length) { index = 0; return; }
      index = Math.max(0, Math.min(index, filtered.length - 1));
    };

    const draw = () => {
      const height = Math.min(9, Math.max(1, filtered.length));
      const start = Math.max(0, Math.min(index - Math.floor(height / 2), filtered.length - height));
      const visible = filtered.slice(start, start + height);
      const out = [];
      out.push(`\x1b[2K${title}`);
      for (let i = 0; i < visible.length; i++) {
        const selected = start + i === index;
        out.push(`\x1b[2K${selected ? '  \x1b[36m> ' : '    '}${selected ? '\x1b[1m' : ''}${visible[i].label}\x1b[0m`);
      }
      if (searchable) out.push(`\x1b[2K  Filter: ${query || 'type to search'}  |  Up/Down then Enter`);
      else out.push('\x1b[2K  Up/Down then Enter');
      if (lines) stdout.write(`\x1b[${lines}A`);
      stdout.write(out.join('\n') + '\n');
      lines = out.length;
    };

    const cleanup = () => {
      stdin.removeListener('keypress', onKey);
      if (stdin.isTTY) stdin.setRawMode(previousRaw || false);
      stdin.pause();
      stdout.write('\x1b[?25h');
    };

    const finish = (value) => {
      cleanup();
      resolve(value);
    };

    const onKey = (str, key) => {
      if (!key) return;
      if (key.ctrl && key.name === 'c') {
        cleanup();
        reject(new Error('Cancelled.'));
        return;
      }
      if (key.name === 'up') index = Math.max(0, index - 1);
      else if (key.name === 'down') index = Math.min(filtered.length - 1, index + 1);
      else if (key.name === 'pageup') index = Math.max(0, index - 9);
      else if (key.name === 'pagedown') index = Math.min(filtered.length - 1, index + 9);
      else if (key.name === 'return' || key.name === 'enter') {
        if (filtered[index]) { finish(filtered[index]); return; }
      } else if (key.name === 'backspace' && searchable) {
        query = query.slice(0, -1); refresh();
      } else if (searchable && str && !key.ctrl && !key.meta && str.length === 1) {
        query += str; refresh();
      }
      if (!filtered.length) index = 0;
      draw();
    };

    readline.emitKeypressEvents(stdin);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('keypress', onKey);
    stdout.write('\x1b[?25l');
    draw();
  });
}

function usbPorts(current) {
  const found = [];
  try {
    for (const name of fs.readdirSync('/dev')) {
      if (/^tty(USB|ACM)\d+$/.test(name)) found.push(`/dev/${name}`);
    }
  } catch (_) {}
  found.sort();
  const values = Array.from(new Set([...found, current || '/dev/ttyUSB0'])).filter(Boolean);
  return values.map((v) => ({ label: v, value: v }));
}

function timeZoneItems() {
  let zones = [];
  try { zones = Intl.supportedValuesOf('timeZone'); } catch (_) {}
  if (!zones.length) zones = ['Europe/Paris', 'UTC', 'America/New_York', 'Asia/Tokyo'];
  const system = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris';
  return { items: zones.map((z) => ({ label: z, value: z })), defaultIndex: Math.max(0, zones.indexOf(system)) };
}

function readProcessCommand(pid) {
  try {
    return fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').replace(/\0/g, ' ').trim();
  } catch (_) { return ''; }
}

function ancestorPids() {
  const out = new Set();
  let pid = process.ppid;
  for (let i = 0; i < 8 && pid > 1; i++) {
    out.add(pid);
    try {
      const stat = fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
      const end = stat.lastIndexOf(')');
      const fields = stat.slice(end + 2).split(/\s+/);
      pid = Number(fields[1]) || 0;
    } catch (_) { break; }
  }
  return out;
}

function processUid(pid) {
  try {
    const status = fs.readFileSync(`/proc/${pid}/status`, 'utf8');
    const match = status.match(/^Uid:\s+(\d+)/m);
    return match ? Number(match[1]) : -1;
  } catch (_) { return -1; }
}

function pidsHolding(device) {
  const pids = new Set();
  let entries = [];
  try { entries = fs.readdirSync('/proc'); } catch (_) { return []; }
  for (const name of entries) {
    if (!/^\d+$/.test(name)) continue;
    const pid = Number(name);
    if (pid <= 1 || pid === process.pid) continue;
    try {
      for (const fd of fs.readdirSync(`/proc/${pid}/fd`)) {
        let target = '';
        try { target = fs.readlinkSync(`/proc/${pid}/fd/${fd}`); } catch (_) { continue; }
        if (target === device) { pids.add(pid); break; }
      }
    } catch (_) {}
  }
  // A stale rigctld may not have opened the port yet, but still be configured
  // for this serial device. Include it as well.
  for (const name of entries) {
    if (!/^\d+$/.test(name)) continue;
    const pid = Number(name);
    if (pid <= 1 || pid === process.pid || pids.has(pid)) continue;
    const cmd = readProcessCommand(pid);
    if (/\brigctld\b|\brigctl\b/.test(cmd) && cmd.includes(device)) pids.add(pid);
  }
  return Array.from(pids);
}

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (_) { return false; }
}

function terminatePid(pid, signal = 'SIGTERM') {
  try { process.kill(pid, signal); return true; } catch (_) { return false; }
}

function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }

async function stopPidAndWait(pid) {
  if (!pidAlive(pid)) return;
  terminatePid(pid, 'SIGTERM');
  for (let i = 0; i < 20; i++) {
    if (!pidAlive(pid)) return;
    await sleep(100);
  }
  terminatePid(pid, 'SIGKILL');
}

async function releaseSerial(device) {
  const previous = readPid();
  if (pidAlive(previous)) {
    const previousCmd = readProcessCommand(previous);
    if (previousCmd.includes('server.js') || previousCmd.includes(runtimeDir) || previousCmd.includes(APP_ROOT)) {
      log(`  Stopping previous ShackCore server (PID ${previous})...`);
      await stopPidAndWait(previous);
    } else {
      log(`  Ignoring stale PID file (PID ${previous} is not the ShackCore server).`);
    }
    try { fs.unlinkSync(pidFile); } catch (_) {}
  }

  const protectedPids = ancestorPids();
  const holders = pidsHolding(device);
  const killable = [];
  for (const pid of holders) {
    if (protectedPids.has(pid)) {
      log(`  WARNING: PID ${pid} is an ancestor of this launcher and still holds ${device}. Close it manually.`);
      continue;
    }
    if (processUid(pid) !== process.getuid()) {
      log(`  WARNING: PID ${pid} holds ${device} but belongs to another user; use sudo or stop it manually.`);
      continue;
    }
    killable.push(pid);
  }
  if (killable.length) {
    log(`  Releasing serial device ${device}...`);
    for (const pid of killable) {
      const cmd = readProcessCommand(pid) || '(unknown process)';
      log(`  Stopping PID ${pid}: ${cmd.slice(0, 120)}`);
      terminatePid(pid, 'SIGTERM');
    }
    for (let i = 0; i < 15; i++) {
      if (!pidsHolding(device).some((pid) => killable.includes(pid))) break;
      await sleep(100);
    }
    for (const pid of pidsHolding(device).filter((pid) => killable.includes(pid))) {
      log(`  Force-stopping PID ${pid} (SIGKILL)`);
      terminatePid(pid, 'SIGKILL');
    }
    await sleep(200);
  }

  // Remove stale serial lock files left by a killed rigctld.
  const lockNames = [`/var/lock/LCK..${path.basename(device)}`, `/run/lock/LCK..${path.basename(device)}`];
  for (const lock of lockNames) {
    try {
      if (fs.existsSync(lock) && !pidsHolding(device).length) {
        fs.unlinkSync(lock);
        log(`  Removed stale lock ${lock}`);
      }
    } catch (_) {}
  }
}

async function wakeRig(rig) {
  // Écriture CI-V directe : rigctl échoue à l'ouverture quand l'IC-7300 est
  // complètement en veille ("Unable to determine Icom echo status").
  // La trame 18 01 est envoyée sans passer par l'ouverture Hamlib.
  const port = String(rig.port || '');
  if (!port.startsWith('/dev/')) return { ok: false, error: 'port série direct indisponible' };
  const baud = Number(rig.baud) || 115200;
  let feCount = 150;
  if (baud === 57600) feCount = 75;
  else if (baud === 38400) feCount = 50;
  else if (baud === 19200) feCount = 25;
  else if (baud === 9600) feCount = 13;
  else if (baud === 4800) feCount = 7;
  log(`  Waking transceiver directly on ${port} @ ${baud} (CI-V 18 01)`);
  const stty = spawnSync('stty', ['-F', port, String(baud), 'raw', '-echo', '-ixon', '-crtscts'], { encoding: 'utf8', timeout: 5000 });
  if (stty.error || stty.status !== 0) {
    return { ok: false, error: String(stty.stderr || stty.error?.message || 'stty failed').trim() };
  }
  const civ = Number(rig.civAddr) || 0x94;
  const frame = Buffer.alloc(feCount + 7);
  frame.fill(0xfe, 0, feCount + 2);
  frame[feCount + 2] = civ & 0xff;
  frame[feCount + 3] = 0xe0;
  frame[feCount + 4] = 0x18;
  frame[feCount + 5] = 0x01;
  frame[feCount + 6] = 0xfd;
  try {
    const fd = fs.openSync(port, 'w');
    try {
      fs.writeSync(fd, frame);
      await sleep(1200);
      fs.writeSync(fd, frame);
    } finally { fs.closeSync(fd); }
    await sleep(4500);
    log('  Direct CI-V wake frame sent.');
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}
function testRig(rig) {
  const args = ['-m', String(rig.model), '-r', String(rig.port), '-s', String(rig.baud)];
  if (rig.civAddr) args.push('-c', String(rig.civAddr));
  args.push('f');
  const res = spawnSync('rigctl', args, { encoding: 'utf8', timeout: 8000 });
  if (res.error) return { ok: false, error: `rigctl: ${res.error.message}` };
  if (res.status !== 0) {
    return { ok: false, error: (res.stderr || res.stdout || `rigctl exit code ${res.status}`).trim() };
  }
  const out = String(res.stdout || '').trim();
  if (!/^\d{4,}/.test(out)) return { ok: false, error: `Unexpected CAT response: ${out || '(empty)'}` };
  return { ok: true, frequency: Number(out), output: out };
}

async function choosePort(current) {
  const items = usbPorts(current);
  const index = Math.max(0, items.findIndex((p) => p.value === current));
  const selected = await selectMenu('USB port', items, { defaultIndex: index });
  return selected.value;
}

async function setupProfile(config) {
  while (true) {
    banner();
    log('  First-time setup: enter the required fields below.');
    log('  No browser will be opened.\n');

    const language = await selectMenu('Interface language / Langue de l’interface', [
      { label: 'Français', value: 'fr' },
      { label: 'English', value: 'en' },
      { label: 'Español', value: 'es' },
      { label: 'Italiano', value: 'it' },
      { label: 'Português', value: 'pt' },
    ], { defaultIndex: ['fr','en','es','it','pt'].indexOf(config.language) >= 0 ? ['fr','en','es','it','pt'].indexOf(config.language) : 0 });

    const modelIndex = Math.max(0, MODELS.findIndex((m) => m.value === Number(config.rig.model)));
    const model = await selectMenu('Model', MODELS.map((m) => ({ label: `${m.label} (Hamlib ${m.value})`, value: m.value })), { defaultIndex: modelIndex });
    const modelInfo = MODELS.find((m) => m.value === model.value);
    // L'adresse usine dépend du modèle (94h pour l'IC-7300, 8Eh pour
    // l'IC-7851…). On propose l'adresse déjà validée pour ce modèle si elle
    // existe, sinon l'adresse usine, et on laisse la corriger.
    const civDefault = Number(config.rig?.model) === model.value && Number(config.rig?.civAddr)
      ? Number(config.rig.civAddr)
      : modelInfo.civ;
    const civAnswer = await askText('CI-V address (hex)', civDefault.toString(16).toUpperCase(), (v) => {
      const raw = String(v).trim().replace(/^0x/i, '');
      if (!/^[0-9a-fA-F]{1,2}$/.test(raw)) return 'Invalid CI-V address (hexadecimal, for example 8E).';
      const n = parseInt(raw, 16);
      if (!(n >= 1 && n <= 0xdf)) return 'CI-V address must be between 01 and DF.';
      return '';
    });
    const civAddr = parseInt(civAnswer.replace(/^0x/i, ''), 16);

    const callsign = (await askText('Callsign', config.station?.callsign || '', (v) => (
      /^[A-Za-z0-9/]{3,20}$/.test(v) ? '' : 'Invalid callsign (3-20 characters: A-Z, 0-9 or /).'
    ))).toUpperCase();
    const operator = await askText('Name or Surname', config.station?.operator || '', (v) => (v ? '' : 'Name or surname required.'));
    const country = await askText('Country', config.station?.country || 'France', (v) => (v ? '' : 'Country required.'));
    const tz = timeZoneItems();
    const timezone = await selectMenu('Timezone (type to filter)', tz.items, { defaultIndex: tz.defaultIndex, searchable: true });
    const qra = (await askText('QRA locator', config.station?.qra || '', (v) => (
      /^[A-Za-z]{2}[0-9]{2}([A-Za-z]{2})?$/.test(v) ? '' : 'Invalid QRA locator (for example JN25KT or JN25).'
    ))).toUpperCase();

    const port = await choosePort(config.rig?.port);

    log('');
    log('  Remote access password');
    log('  Type the password and press Enter, or leave empty and press Enter for SWL-only remote access.');
    log('  Minimum 8 characters, with uppercase, lowercase, digit and special character.');
    log('');
    let initialPassword = '';
    while (true) {
      const candidate = await askMasked('Password');
      if (!candidate) {
        if (!config.auth) log('  No password: remote access will be SWL-only.');
        break;
      }
      const policy = validatePassword(candidate);
      if (policy) {
        log('  x Password must be at least 8 characters and include uppercase, lowercase, digit and special character.');
        continue;
      }
      const confirm = await askMasked('Confirm password');
      if (confirm !== candidate) { log('  x Passwords do not match.'); continue; }
      initialPassword = candidate;
      break;
    }

    log('');
    log('  Configuration summary');
    log('  ---------------------');
    log(`  Language     : ${({fr:'Français',en:'English',es:'Español',it:'Italiano',pt:'Português'})[language.value] || 'Français'}`);
    log(`  Model        : ${modelInfo.label} (Hamlib ${modelInfo.value})`);
    log(`  Callsign     : ${callsign}`);
    log(`  Name/Surname : ${operator}`);
    log(`  Country      : ${country}`);
    log(`  Timezone     : ${timezone.value}`);
    log(`  QRA locator  : ${qra}`);
    log(`  USB port     : ${port}`);
    log(`  Remote pass  : ${initialPassword || config.auth ? 'configured (hidden)' : 'not configured (SWL only)'}`);
    log('  Baud rate    : 115200 (fixed)');
    log(`  CI-V address : ${civAddr} (${civAddr.toString(16).toUpperCase()}h)`);
    log('');
    const confirm = await selectMenu('Use these settings?', [
      { label: 'Yes, continue', value: 'yes' },
      { label: 'No, start over', value: 'no' },
    ], { defaultIndex: 0 });
    if (confirm.value === 'no') continue;

    config.language = ['fr','en','es','it','pt'].includes(language.value) ? language.value : 'fr';
    config.station = {
      ...config.station,
      callsign,
      operator,
      nationality: 'Français',
      country,
      timezone: timezone.value,
      qra,
    };
    config.rig = {
      ...config.rig,
      mode: 'hamlib',
      model: modelInfo.value,
      civAddr,
      port,
      baud: 115200,
    };
    if (initialPassword) config.auth = hashPassword(initialPassword);
    config.setupComplete = true;
    return;
  }
}

async function validateConnection(config) {
  config.rig.baud = 115200;
  while (true) {
    await releaseSerial(config.rig.port);
    log(`  Testing USB/CAT link on ${config.rig.port}...`);
    let result = testRig(config.rig);
    if (!result.ok) {
      // Un poste alimenté mais en veille répond parfois au CI-V tout en
      // refusant la lecture de fréquence. On rejoue alors la commande de
      // réveil validée avant de refaire le test.
      log('  CAT read failed - checking whether the transceiver is in standby...');
      const woke = await wakeRig(config.rig);
      if (woke.ok) result = testRig(config.rig);
    }
    if (result.ok) {
      log(`  OK: CAT link validated - frequency read: ${result.frequency} Hz`);
      return true;
    }
    log(`  FAILED: ${result.error.split('\n')[0]}`);
    if (!process.stdin.isTTY) return false;
    const choice = await selectMenu('USB/CAT test failed. What do you want to do?', [
      { label: 'Retry the USB/CAT test', value: 'retry' },
      { label: 'Change the USB port', value: 'port' },
      { label: 'Start over with all settings', value: 'restart' },
      { label: 'Quit without starting', value: 'quit' },
    ], { defaultIndex: 0 });
    if (choice.value === 'quit') return false;
    if (choice.value === 'restart') {
      await setupProfile(config);
      continue;
    }
    if (choice.value === 'port') config.rig.port = await choosePort(config.rig.port);
  }
}

function ensureTls() {
  if (!HTTPS_PORT) return null;
  const tlsDir = path.join(dataDir, 'tls');
  const certFile = path.join(tlsDir, 'shackcore-cert.pem');
  const keyFile = path.join(tlsDir, 'shackcore-key.pem');
  const ipFile = path.join(tlsDir, 'lan-ip');
  const lan = lanAddress();
  try {
    if (fs.existsSync(certFile) && fs.existsSync(keyFile) &&
        fs.readFileSync(ipFile, 'utf8').trim() === lan) {
      return { cert: certFile, key: keyFile, lan };
    }
  } catch (_) {}
  fs.mkdirSync(tlsDir, { recursive: true });
  const args = [
    'req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '3650',
    '-keyout', keyFile, '-out', certFile,
    '-subj', '/CN=ShackCore',
    '-addext', `subjectAltName=DNS:localhost,IP:127.0.0.1,IP:${lan}`,
  ];
  const result = spawnSync('openssl', args, { encoding: 'utf8', timeout: 15000 });
  if (result.error || result.status !== 0) {
    log('  WARNING: could not create the HTTPS certificate; use http://127.0.0.1 for audio.');
    return null;
  }
  try { fs.chmodSync(keyFile, 0o600); } catch (_) {}
  try { fs.chmodSync(certFile, 0o644); } catch (_) {}
  fs.writeFileSync(ipFile, lan + '\n');
  log(`  HTTPS certificate created for ${lan}`);
  return { cert: certFile, key: keyFile, lan };
}

function runtimeFingerprint() {
  const hash = crypto.createHash('sha256');
  // Le marqueur doit changer dès qu'un fichier servi au navigateur change :
  // sinon un rebuild avec le même numéro de version réutilise l'ancien
  // runtime installé dans ~/.local/share et le navigateur garde l'ancienne UI.
  for (const name of [
    'server.js', 'package.json',
    'public/app.js', 'public/rtty-codec.js', 'public/index.html', 'public/styles.css',
    'public/audio-devices.js', 'public/index.css',
    'lib/audio-bridge.js', 'lib/js8-server-rx.js', 'lib/js8-inbox.js', 'lib/rtty-server-rx.js', 'lib/cw-server-rx.js', 'lib/cw-rx/hamfist.js', 'lib/cw-rx/fft.js', 'lib/cw-rx/hamfist-data.json', 'public/cw-decoder.js', 'lib/decimator.js', 'lib/resample.js',
    'lib/js8-rx/worker.js', 'lib/js8-rx/js8-decoder.js', 'lib/js8-rx/js8-codec.js',
    'lib/js8-rx/js8-varicode.js', 'lib/js8-rx/js8-jsc.js', 'lib/js8-rx/jsc-words.txt.br',
    'lib/sstv-worker-rx.js', 'lib/sstv-wfweb-worker.mjs',
    'lib/wfweb-sstv/sstv-worker.mjs', 'lib/wfweb-sstv/wasm/sstv-codec.mjs',
    'lib/wfweb-sstv/wasm/asyncify.mjs', 'lib/wfweb-sstv/wasm/sstv.wasm',
    'lib/config.js', 'lib/hamlib-rig.js',
    'lib/mercury-bridge.js', 'vendor/mercury/mercury', 'vendor/mercury/VERSION.txt',
    // These files change independently of server.js and must invalidate the
    // installed background runtime. Without them, a rebuild with the same
    // version could keep old models, old ORT or old worker code.
    'headless/launcher.js',
    'public/cw-deep-worker.js', 'public/rtty-wf-worker.js',
    'public/models/deepcw.onnx', 'public/models/deepcw.onnx.json',
    'public/models/deeprtty.onnx', 'public/models/deeprtty.onnx.json',
    'public/ort/ort.wasm.min.mjs', 'public/ort/ort-wasm-simd-threaded.mjs',
    'public/ort/ort-wasm-simd-threaded.wasm',
    'public/rade.mjs', 'public/rade.wasm', 'public/rade-v2.mjs', 'public/rade-v2.wasm',
  ]) {
    try { hash.update(name); hash.update(fs.readFileSync(path.join(APP_ROOT, name))); } catch (_) {}
  }
  // In the AppImage, rigctl/rigctld and the Hamlib shared library live next
  // to the bundled node binary, outside APP_ROOT. Include them so a new
  // Hamlib build with the same ShackCore version forces a runtime reinstall.
  const bundledBin = path.dirname(process.execPath);
  const bundledLib = path.join(path.dirname(bundledBin), 'lib');
  for (const file of [
    path.join(bundledBin, 'rigctl'), path.join(bundledBin, 'rigctld'),
    path.join(bundledLib, 'libhamlib.so.5'),
  ]) {
    try { hash.update(file); hash.update(fs.readFileSync(file)); } catch (_) {}
  }
  return hash.digest('hex');
}

function runtimeIsCurrent() {
  const marker = path.join(runtimeDir, '.version');
  const appDir = path.join(runtimeDir, 'app');
  try {
    const bundledRigctl = path.join(path.dirname(process.execPath), 'rigctl');
    const runtimeRigctl = path.join(runtimeDir, 'bin', 'rigctl');
    return fs.readFileSync(marker, 'utf8').trim() === `${VERSION}:${runtimeFingerprint()}`
      && fs.existsSync(path.join(appDir, 'server.js'))
      && (!fs.existsSync(bundledRigctl) || fs.existsSync(runtimeRigctl));
  } catch (_) { return false; }
}

function installRuntime() {
  const marker = path.join(runtimeDir, '.version');
  const appDir = path.join(runtimeDir, 'app');
  const expected = `${VERSION}:${runtimeFingerprint()}`;
  try {
    if (fs.readFileSync(marker, 'utf8').trim() === expected && fs.existsSync(path.join(appDir, 'server.js'))) return;
  } catch (_) {}
  log('  Installing background runtime (first run)...');
  fs.rmSync(runtimeDir, { recursive: true, force: true });
  fs.mkdirSync(runtimeDir, { recursive: true });
  const runtimeNode = path.join(runtimeDir, 'node');
  fs.copyFileSync(process.execPath, runtimeNode);
  fs.chmodSync(runtimeNode, 0o755);
  fs.mkdirSync(appDir, { recursive: true });
  for (const name of ['server.js', 'package.json', 'lib', 'public', 'vendor']) {
    fs.cpSync(path.join(APP_ROOT, name), path.join(appDir, name), { recursive: true });
  }
  try { fs.chmodSync(path.join(appDir, 'vendor', 'mercury', 'mercury'), 0o755); } catch (_) {}
  // The AppImage carries rigctl/rigctld at usr/bin and their libraries at
  // usr/lib. The background server runs from this installed runtime after the
  // AppImage mount has gone away, so those files must be copied explicitly.
  // Otherwise the server silently falls back to the system Hamlib.
  const bundledBin = path.dirname(process.execPath);
  const bundledLib = path.join(path.dirname(bundledBin), 'lib');
  if (fs.existsSync(path.join(bundledBin, 'rigctl')) || fs.existsSync(path.join(bundledBin, 'rigctld'))) {
    const runtimeBin = path.join(runtimeDir, 'bin');
    fs.mkdirSync(runtimeBin, { recursive: true });
    for (const name of ['rigctl', 'rigctld']) {
      const src = path.join(bundledBin, name);
      if (!fs.existsSync(src)) continue;
      const dst = path.join(runtimeBin, name);
      fs.copyFileSync(src, dst);
      fs.chmodSync(dst, 0o755);
    }
    if (fs.existsSync(bundledLib)) {
      fs.cpSync(bundledLib, path.join(runtimeDir, 'lib'), { recursive: true });
    }
  }
  fs.writeFileSync(marker, `${VERSION}:${runtimeFingerprint()}\n`);
}

let lastHealth = 'no response yet';

function getStatus() {
  return new Promise((resolve) => {
    const req = http.get(`${URL}api/health`, { timeout: 900 }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => { body += chunk; });
      res.on('end', () => {
        let parsed = null;
        try { parsed = JSON.parse(body); } catch (_) {}
        if (!parsed) lastHealth = `HTTP ${res.statusCode}, invalid response`;
        else if (parsed.version) lastHealth = `HTTP ${res.statusCode}, version ${parsed.version}`;
        else lastHealth = `HTTP ${res.statusCode}, no version`;
        resolve(parsed);
      });
    });
    req.on('timeout', () => { lastHealth = 'timeout'; req.destroy(); resolve(null); });
    req.on('error', (err) => { lastHealth = err.code || err.message || 'network error'; resolve(null); });
  });
}

function readPid() {
  try { return Number(fs.readFileSync(pidFile, 'utf8').trim()); } catch (_) { return 0; }
}

function lanAddress() {
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries || []) {
      if (entry.family === 'IPv4' && !entry.internal) return entry.address;
    }
  }
  return '127.0.0.1';
}

function listeningPids(port) {
  const wanted = `:${port.toString(16).toUpperCase().padStart(4, '0')}`;
  const inodes = new Set();
  for (const file of ['/proc/net/tcp', '/proc/net/tcp6']) {
    try {
      for (const line of fs.readFileSync(file, 'utf8').split('\n').slice(1)) {
        const fields = line.trim().split(/\s+/);
        if (fields.length < 10) continue;
        if (fields[3] !== '0A') continue;
        if (!fields[1].toUpperCase().endsWith(wanted)) continue;
        inodes.add(fields[9]);
      }
    } catch (_) {}
  }
  if (!inodes.size) return [];
  const pids = new Set();
  let entries = [];
  try { entries = fs.readdirSync('/proc'); } catch (_) { return []; }
  for (const name of entries) {
    if (!/^\d+$/.test(name)) continue;
    const pid = Number(name);
    if (pid <= 1 || pid === process.pid) continue;
    try {
      for (const fd of fs.readdirSync(`/proc/${pid}/fd`)) {
        let target = '';
        try { target = fs.readlinkSync(`/proc/${pid}/fd/${fd}`); } catch (_) { continue; }
        const match = target.match(/^socket:\[(\d+)\]$/);
        if (match && inodes.has(match[1])) { pids.add(pid); break; }
      }
    } catch (_) {}
  }
  return Array.from(pids);
}

async function releaseLegacyPorts() {
  for (const port of [7343, 7373, 7443]) {
    for (const pid of listeningPids(port)) {
      if (processUid(pid) !== process.getuid()) continue;
      const cmd = readProcessCommand(pid);
      if (!/node|shackcore|server\.js/i.test(cmd)) {
        log(`  WARNING: port ${port} is used by PID ${pid}; not a ShackCore process.`);
        continue;
      }
      log(`  Releasing legacy HTTPS port ${port} (PID ${pid})...`);
      await stopPidAndWait(pid);
    }
  }
}

function httpsStatus(timeoutMs = 900) {
  if (!HTTPS_PORT) return Promise.resolve(false);
  return new Promise((resolve) => {
    const req = https.get(`https://${urlHost(probeHost(HOST))}:${HTTPS_PORT}/api/health`, {
      rejectUnauthorized: false,
      timeout: timeoutMs,
    }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

async function startBackground() {
  const tls = ensureTls();
  const running = readPid();
  if (pidAlive(running) && !runtimeIsCurrent()) {
    log('  New version of the application detected; restarting the background server...');
    await stopPidAndWait(running);
    try { fs.unlinkSync(pidFile); } catch (_) {}
  }
  if (pidAlive(running) && runtimeIsCurrent()) {
    const status = await getStatus();
    const secure = await httpsStatus();
    if (status && status.version === VERSION && secure) {
      log(`ShackCore Headless is already running (PID ${running}).`);
      log(`Interface: ${URL}`);
      if (tls) log(`Audio LAN: https://${tls.lan}:${HTTPS_PORT}/`);
      return;
    }
    log(`Existing ShackCore server (PID ${running}) does not provide HTTPS audio; restarting it...`);
    await stopPidAndWait(running);
    try { fs.unlinkSync(pidFile); } catch (_) {}
  }
  try { fs.unlinkSync(pidFile); } catch (_) {}
  installRuntime();
  const runtimeNode = path.join(runtimeDir, 'node');
  const appDir = path.join(runtimeDir, 'app');
  const out = fs.openSync(logFile, 'a');
  const child = spawn(runtimeNode, [path.join(appDir, 'server.js')], {
    cwd: appDir,
    env: {
      ...process.env,
      PORT: String(PORT),
      HOST,
      SHACKCORE_HOST: HOST,
      SHACKCORE_CONFIG: configFile,
      SHACKCORE_HEADLESS: '1',
      SHACKCORE_VERSION: VERSION,
      SHACKCORE_HTTPS_PORT: String(HTTPS_PORT),
      PATH: `${path.join(runtimeDir, 'bin')}:${process.env.PATH || ''}`,
      LD_LIBRARY_PATH: `${path.join(runtimeDir, 'lib')}${process.env.LD_LIBRARY_PATH ? ':' + process.env.LD_LIBRARY_PATH : ''}`,
      ...(tls ? { SHACKCORE_TLS_CERT: tls.cert, SHACKCORE_TLS_KEY: tls.key } : {}),
    },
    detached: true,
    stdio: ['ignore', out, out],
  });
  fs.writeFileSync(pidFile, `${child.pid}\n`);
  child.unref();
  try { fs.closeSync(out); } catch (_) {}
  let status = null;
  let loggedHealth = '';
  for (let i = 0; i < 60; i++) {
    const candidate = await getStatus();
    if (candidate && candidate.version === VERSION) { status = candidate; break; }
    if (DEBUG && lastHealth !== loggedHealth) {
      loggedHealth = lastHealth;
      log(`  Debug: health probe ${URL}api/health -> ${lastHealth}`);
    }
    await sleep(250);
  }
  if (!status) {
    log(`  FAILED: the server did not start. Last health check ${URL}api/health: ${lastHealth}; listening host: ${HOST}.`);
    log(`    See: ${logFile}`);
    try { process.kill(child.pid, 'SIGTERM'); } catch (_) {}
    try { fs.unlinkSync(pidFile); } catch (_) {}
    process.exitCode = 1;
    return;
  }
  const lan = lanAddress();
  const secure = await httpsStatus();
  log('');
  log('  OK: ShackCore Headless started in the background.');
  log(`    PID       : ${child.pid}`);
  log(`    Interface : ${URL}`);
  if (lan !== '127.0.0.1') log(`    Network   : http://${lan}:${PORT}/`);
  if (tls && lan !== '127.0.0.1') {
    log(`    Audio LAN : https://${lan}:${HTTPS_PORT}/  (accept the self-signed certificate)`);
    if (!secure) log('    WARNING   : HTTPS audio is not listening; use http://127.0.0.1 for audio.');
  }
  log(`    Audio local: http://127.0.0.1:${PORT}/`);
  log(`    Log       : ${logFile}`);
  log(`    Stop      : ShackCore_Headless_${VERSION}.AppImage --stop`);
  log('');
  log('  You can close this window. The server continues in the background.');
  log('');
}

function stopBackground() {
  const pid = readPid();
  if (!pidAlive(pid)) {
    log('ShackCore Headless is not running.');
    try { fs.unlinkSync(pidFile); } catch (_) {}
    return;
  }
  terminatePid(pid, 'SIGTERM');
  log(`Stop signal sent to PID ${pid}.`);
  try { fs.unlinkSync(pidFile); } catch (_) {}
}

async function pauseTerminalWindow() {
  if (process.env.SHACKCORE_TERMINAL_LAUNCH !== '1') return;
  if (!process.stdin.isTTY || !process.stdout.isTTY) return;
  log('');
  log('Press Enter to close this window.');
  await new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question('', () => { rl.close(); resolve(); });
  });
}

async function main() {
  if (process.argv.includes('--stop')) { await releaseLegacyPorts(); stopBackground(); return; }
  if (IGNORED_HOST) {
    log(`  Note: HOST=${IGNORED_HOST} comes from the shell and is ignored; listening on ${HOST}. Use SHACKCORE_HOST to choose an address.`);
  }
  if (DEBUG) {
    const https = HTTPS_PORT ? `https://${urlHost(probeHost(HOST))}:${HTTPS_PORT}/api/health` : 'disabled';
    log(`  Debug: bind=${HOST}, HTTP probe=${URL}api/health, HTTPS probe=${https}, version=${VERSION}`);
  }
  await releaseLegacyPorts();
  const running = readPid();
  if (pidAlive(running)) {
    ensureTls();
    const status = await getStatus();
    const secure = await httpsStatus();
    if (status && status.version === VERSION && secure && runtimeIsCurrent()) {
      log(`ShackCore Headless is already running (PID ${running}): ${URL}`);
      log(`Audio LAN: https://${lanAddress()}:${HTTPS_PORT}/`);
      return;
    }
    log(`Existing ShackCore server (PID ${running}) needs a runtime update or lacks HTTPS audio; restarting it...`);
    await stopPidAndWait(running);
    try { fs.unlinkSync(pidFile); } catch (_) {}
  } else {
    const listeners = listeningPids(PORT);
    if (listeners.length) {
      const status = await getStatus();
      if (status && status.version === VERSION) {
        const secure = await httpsStatus();
        if (secure && runtimeIsCurrent()) {
          try { fs.writeFileSync(pidFile, `${listeners[0]}\n`); } catch (_) {}
          log(`ShackCore Headless is already running (PID ${listeners[0]}): ${URL}`);
          log(`Audio LAN: https://${lanAddress()}:${HTTPS_PORT}/`);
          return;
        }
        log(`Port ${PORT} is held by a ShackCore server needing a runtime update or HTTPS; stopping it...`);
        for (const pid of listeners) {
          if (processUid(pid) === process.getuid()) await stopPidAndWait(pid);
        }
        try { fs.unlinkSync(pidFile); } catch (_) {}
      }
    }
  }
  const config = loadConfig();
  if (config.setupComplete !== true) {
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
      log('First-time setup requires an interactive terminal. Run the AppImage from a terminal.');
      process.exitCode = 1;
      return;
    }
    await setupProfile(config);
    const ok = await validateConnection(config);
    if (!ok) {
      log('Configuration was not saved: USB/CAT link was not validated.');
      process.exitCode = 1;
      return;
    }
    saveConfig(config);
    log('  Configuration saved.');
  } else {
    config.rig.baud = 115200;
    log(`ShackCore Headless ${VERSION} - ${config.station.callsign || 'station'} - ${config.rig.port} @ 115200`);
    log('  Profile already configured. Checking the USB/CAT link...');
    const ok = await validateConnection(config);
    if (!ok) {
      log('USB/CAT link was not validated: server not started.');
      process.exitCode = 1;
      return;
    }
    saveConfig(config);
  }
  await startBackground();
  if (process.stdin.isTTY) process.stdin.pause();
}

main().catch((err) => {
  log(`Error: ${err.message}`);
  process.exitCode = 1;
}).finally(async () => {
  await pauseTerminalWindow();
});
