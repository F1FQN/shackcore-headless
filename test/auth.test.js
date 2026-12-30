'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');
const {
  validatePassword, hashPassword, verifyPassword,
  isTrustedLanAddress, primaryLanInfo, normalizeIp,
} = require('../lib/auth');

const ROOT = path.resolve(__dirname, '..');
const VERSION = require('../package.json').version;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

test('mot de passe : politique, scrypt et vérification', () => {
  assert.equal(validatePassword('Abcdef1!'), '');
  assert.equal(validatePassword('short1!'), 'password_too_short');
  assert.equal(validatePassword('abcdefg1!'), 'password_uppercase');
  assert.equal(validatePassword('ABCDEFG1!'), 'password_lowercase');
  assert.equal(validatePassword('Abcdefgh!'), 'password_digit');
  assert.equal(validatePassword('Abcdefg1'), 'password_special');
  assert.equal(validatePassword('A'.repeat(129) + 'a1!'), 'password_too_long');

  const stored = hashPassword('Abcdef1!');
  assert.equal(stored.algo, 'scrypt');
  assert.notEqual(stored.hash, 'Abcdef1!');
  assert.notEqual(stored.salt, '');
  assert.equal(verifyPassword('Abcdef1!', stored), true);
  assert.equal(verifyPassword('Abcdef1?', stored), false);
  assert.equal(verifyPassword('Abcdef1!', { ...stored, hash: '00' }), false);
});

test('LAN fiable : boucle locale, IPv4, pas de faux positif IPv6', () => {
  assert.equal(normalizeIp('::ffff:127.0.0.1'), '127.0.0.1');
  assert.equal(isTrustedLanAddress('127.0.0.1'), true);
  assert.equal(isTrustedLanAddress('127.42.42.42'), true);
  assert.equal(isTrustedLanAddress('2001:db8::1'), false);
  assert.equal(isTrustedLanAddress('198.51.100.1'), false);
  assert.equal(isTrustedLanAddress('not-an-ip'), false);
  const info = primaryLanInfo();
  if (info) {
    assert.equal(isTrustedLanAddress(info.address), true, 'adresse de l’interface principale');
  }
});

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

function findRemoteAddress() {
  const primary = primaryLanInfo();
  const privateAddress = primary?.network;
  const out = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries || []) {
      if (!entry || entry.internal || entry.family !== 'IPv4' || !entry.address) continue;
      // Ne pas confondre le LAN fiable avec une adresse d'une autre interface.
      const [a, b, c, d] = entry.address.split('.').map(Number);
      const addr = (((a * 256 + b) * 256 + c) * 256 + d) >>> 0;
      const [na, nb, nc, nd] = entry.netmask.split('.').map(Number);
      const mask = (((na * 256 + nb) * 256 + nc) * 256 + nd) >>> 0;
      const network = (addr & mask) >>> 0;
      if (privateAddress !== undefined && network === privateAddress) continue;
      out.push(entry.address);
    }
  }
  return out;
}

function cookieOf(res) {
  const raw = res.headers.get('set-cookie') || '';
  const match = raw.match(/shackcore_auth=([^;]+)/);
  return match ? match[1] : '';
}

async function request(base, pathname, options = {}) {
  const headers = {};
  if (options.tab) headers['X-ShackCore-Tab'] = options.tab;
  if (options.cookie) headers.Cookie = `shackcore_auth=${options.cookie}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const res = await fetch(base + pathname, {
    method: options.method || (options.body === undefined ? 'GET' : 'POST'),
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: 'no-store',
  });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch (_) {}
  return { status: res.status, data, cookie: cookieOf(res), text };
}

test('serveur : LAN automatique, onglet unique, SWL, cooldown et snapshot propriétaire', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shack-auth-'));
  const port = await freePort();
  const configFile = path.join(dir, 'config.json');
  fs.writeFileSync(configFile, JSON.stringify({
    language: 'fr',
    station: { callsign: 'F1FQN', operator: 'Patrick', nationality: 'Français', country: 'France', timezone: 'Europe/Paris', qra: 'JN25KT' },
    setupComplete: true,
    rig: { mode: 'external', model: 3073, port: '/dev/ttyUSB0', tcpHost: '127.0.0.1', tcpPort: 4599, baud: 115200, civAddr: 148 },
    scope: {}, filters: {}, ui: { pttOnSpace: true, scanStep: 100 }, audio: {},
  }), { mode: 0o600 });

  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: {
      ...process.env,
      HOST: '0.0.0.0',
      PORT: String(port),
      SHACKCORE_HTTPS_PORT: '0',
      SHACKCORE_CONFIG: configFile,
      SHACKCORE_AUTH_STATE: path.join(dir, 'auth-state.json'),
      SHACKCORE_AUTH_LOG: path.join(dir, 'connections.log'),
      SHACKCORE_MEDIA_DIR: path.join(dir, 'media'),
      SHACKCORE_SSTV_DIR: path.join(dir, 'legacy-sstv-absent'),
    },
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  t.after(async () => {
    child.kill('SIGTERM');
    await Promise.race([new Promise((r) => child.once('exit', r)), sleep(1500)]);
    if (!child.killed) child.kill('SIGKILL');
    fs.rmSync(dir, { recursive: true, force: true });
  });

  const base = `http://127.0.0.1:${port}`;
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try { const res = await fetch(base + '/'); if (res.ok) { ready = true; break; } } catch (_) {}
    await sleep(100);
  }
  assert.equal(ready, true, 'serveur de test disponible');

  // Le lanceur Headless utilise /api/health sans session ; les autres APIs
  // restent protégées. La route health est limitée au PC serveur.
  const health = await request(base, '/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.version, VERSION);
  const statusNoAuth = await request(base, '/api/status');
  assert.equal(statusNoAuth.status, 401);

  // 1. LAN : propriétaire automatique, une seule session.
  const lan = await request(base, '/api/auth/session', { tab: 'lan-1', body: {} });
  assert.equal(lan.status, 200);
  assert.equal(lan.data.role, 'owner');
  assert.equal(lan.data.origin, 'lan');
  assert.equal(lan.data.swlEnabled, true);
  assert.match(lan.cookie, /^[a-f0-9]{64}$/);
  const lanCookie = lan.cookie;

  const stateNoAuth = await request(base, '/api/state');
  assert.equal(stateNoAuth.status, 401);
  const stateOwner = await request(base, '/api/state', { tab: 'lan-1', cookie: lanCookie });
  assert.equal(stateOwner.status, 200);

  const systemOwner = await request(base, '/api/system', { tab: 'lan-1', cookie: lanCookie });
  assert.equal(systemOwner.status, 200);
  assert.equal(systemOwner.data.ok, true);
  assert.ok(systemOwner.data.ramTotalBytes > 0);
  assert.ok(systemOwner.data.diskTotalBytes > 0);
  assert.ok(['sd', 'usb', 'disk'].includes(systemOwner.data.mediaKind));
  assert.ok(systemOwner.data.cpuPercent == null || (systemOwner.data.cpuPercent >= 0 && systemOwner.data.cpuPercent <= 100));

  const second = await request(base, '/api/auth/session', { tab: 'lan-2', body: {} });
  assert.equal(second.status, 409);
  assert.equal(second.data.error, 'owner_present');

  // 2. Déconnexion : capture des réglages du propriétaire.
  const logout = await request(base, '/api/auth/logout', { tab: 'lan-1', cookie: lanCookie, body: {} });
  assert.equal(logout.status, 200);
  assert.equal(logout.data.ownerPresent, false);
  const saved = JSON.parse(fs.readFileSync(path.join(dir, 'auth-state.json'), 'utf8'));
  assert.ok(saved.ownerState, 'snapshot propriétaire écrit');
  for (const key of ['freqA', 'freqB', 'mode', 'filter', 'width', 'af', 'rf', 'sql', 'power', 'micGain', 'preamp', 'att', 'agc', 'nb', 'nr', 'anf', 'mn', 'nbLevel', 'nrLevel', 'notchFreq', 'pbtIn', 'pbtOut', 'tuneStep', 'meterMode']) {
    assert.ok(Object.hasOwn(saved.ownerState, key), `snapshot ${key}`);
  }

  // 3. Sans mot de passe, le distant ne peut être que SWL.
  let remoteBase = '';
  for (const addr of findRemoteAddress()) {
    const candidate = `http://${addr}:${port}`;
    try {
      const st = await request(candidate, '/api/auth/status', { tab: 'remote-probe' });
      if (st.status === 200 && st.data.lan === false) {
        remoteBase = candidate;
        break;
      }
    } catch (_) {}
  }
  if (remoteBase) {
    const remoteStatus = await request(remoteBase, '/api/auth/status', { tab: 'remote-1' });
    assert.equal(remoteStatus.status, 200);
    assert.equal(remoteStatus.data.passwordConfigured, false);
    assert.equal(remoteStatus.data.guestAvailable, true);

    const remoteOwner = await request(remoteBase, '/api/auth/login', {
      tab: 'remote-1', body: { password: 'x' },
    });
    assert.equal(remoteOwner.status, 403);
    assert.equal(remoteOwner.data.error, 'password_not_configured');

    const guest = await request(remoteBase, '/api/auth/guest', { tab: 'remote-1', body: {} });
    assert.equal(guest.status, 200);
    assert.equal(guest.data.role, 'guest');
    assert.equal(guest.data.origin, 'remote');

    // Le même cookie SWL peut être partagé par plusieurs onglets du même
    // navigateur (iframe de démonstration + nouvel onglet).
    const guestSystem = await request(remoteBase, '/api/system', {
      tab: 'remote-1', cookie: guest.cookie,
    });
    assert.equal(guestSystem.status, 403);
    assert.equal(guestSystem.data.error, 'guest_forbidden');

    const guestSameBrowser = await request(remoteBase, '/api/auth/session', {
      tab: 'remote-2', cookie: guest.cookie, body: {},
    });
    assert.equal(guestSameBrowser.status, 200);
    assert.equal(guestSameBrowser.data.role, 'guest');
    const guestSameBrowserState = await request(remoteBase, '/api/state', {
      tab: 'remote-2', cookie: guest.cookie,
    });
    assert.equal(guestSameBrowserState.status, 200, 'un onglet SWL peut réutiliser la session');

    const guestSecond = await request(remoteBase, '/api/auth/guest', { tab: 'remote-2', body: {} });
    assert.equal(guestSecond.status, 409);

    const guestPtt = await request(remoteBase, '/api/ptt', {
      tab: 'remote-1', cookie: guest.cookie, body: { on: true },
    });
    assert.equal(guestPtt.status, 403);
    assert.equal(guestPtt.data.error, 'guest_forbidden');

    const guestPower = await request(remoteBase, '/api/command', {
      tab: 'remote-1', cookie: guest.cookie, body: { action: 'setLevel', name: 'RFPOWER', value: 1 },
    });
    assert.equal(guestPower.status, 403);
    const guestAf = await request(remoteBase, '/api/command', {
      tab: 'remote-1', cookie: guest.cookie, body: { action: 'setLevel', name: 'AF', value: 0.5 },
    });
    assert.equal(guestAf.status, 403, 'AF du transceiver verrouillé pour SWL');

    // Filtres et amplification : réglages de réception autorisés en SWL.
    const rxFilterCommands = [
      { action: 'setLevel', name: 'PREAMP', value: 10 },
      { action: 'setLevel', name: 'ATT', value: 20 },
      { action: 'setLevel', name: 'PBT_IN', value: 0.25 },
      { action: 'setLevel', name: 'PBT_OUT', value: 0.75 },
      { action: 'setLevel', name: 'NB', value: 3 },
      { action: 'setLevel', name: 'NR', value: 0.5 },
      { action: 'setLevel', name: 'NOTCHF_RAW', value: 1000 },
      { action: 'setAgc', value: 2 },
      { action: 'setFunc', name: 'NB', value: true },
      { action: 'setFunc', name: 'NR', value: true },
      { action: 'setFunc', name: 'ANF', value: true },
      { action: 'setFunc', name: 'MN', value: true },
      { action: 'setFunc', name: 'APF', value: true },
    ];
    for (const payload of rxFilterCommands) {
      const r = await request(remoteBase, '/api/command', {
        tab: 'remote-1', cookie: guest.cookie, body: payload,
      });
      assert.notEqual(r.status, 403, `${payload.action} ${payload.name || ''} autorisé en SWL`);
    }
    // Ce qui touche à l'émission reste interdit.
    for (const payload of [
      { action: 'setLevel', name: 'MICGAIN', value: 0.5 },
      { action: 'setFunc', name: 'COMP', value: true },
      { action: 'setFunc', name: 'TUNER', value: true },
      { action: 'setFunc', name: 'RIT', value: true },
    ]) {
      const r = await request(remoteBase, '/api/command', {
        tab: 'remote-1', cookie: guest.cookie, body: payload,
      });
      assert.equal(r.status, 403, `${payload.action} ${payload.name} refusé en SWL`);
    }
    for (const action of ['meterMode', 'setTuneStep']) {
      const r = await request(remoteBase, '/api/command', {
        tab: 'remote-1', cookie: guest.cookie, body: { action, value: action === 'meterMode' ? 'PO' : 1000 },
      });
      assert.notEqual(r.status, 403, `${action} reste actif pour SWL`);
    }
    const guestVfoSwap = await request(remoteBase, '/api/command', {
      tab: 'remote-1', cookie: guest.cookie, body: { action: 'vfoSwap' },
    });
    assert.notEqual(guestVfoSwap.status, 403, 'la permutation VFO A/B reste active pour SWL');
    const guestReporterRegister = await request(remoteBase, '/api/reporter/register', {
      tab: 'remote-1', cookie: guest.cookie,
      body: { callsign: 'SWL', grid: 'JN25KT', freq: 14236000, mode: 'RADEV1', rxOnly: true },
    });
    assert.equal(guestReporterRegister.status, 403, 'SWL ne s’enregistre pas comme station FreeDV Reporter');

    const guestFreq = await request(remoteBase, '/api/command', {
      tab: 'remote-1', cookie: guest.cookie, body: { action: 'setFreq', value: 14074000 },
    });
    assert.notEqual(guestFreq.status, 403, 'SWL peut accorder la fréquence');

    const guestLogout = await request(remoteBase, '/api/auth/logout', {
      tab: 'remote-1', cookie: guest.cookie, body: {},
    });
    assert.equal(guestLogout.status, 200);
    const afterGuest = await request(remoteBase, '/api/auth/status', { tab: 'remote-2' });
    assert.ok(afterGuest.data.cooldownSeconds > 0, 'blocage SWL de 5 minutes');

    const blocked = await request(remoteBase, '/api/auth/guest', { tab: 'remote-2', body: {} });
    assert.equal(blocked.status, 429);
    assert.equal(blocked.data.error, 'guest_cooldown');
  }

  // 4. Le mot de passe initial se configure uniquement depuis le LAN.
  const owner2 = await request(base, '/api/auth/session', { tab: 'lan-3', body: {} });
  assert.equal(owner2.status, 200);
  const weak = await request(base, '/api/auth/password', {
    tab: 'lan-3', cookie: owner2.cookie, body: { action: 'init', next: 'weak' },
  });
  assert.equal(weak.status, 400);
  assert.equal(weak.data.error, 'password_too_short');
  const init = await request(base, '/api/auth/password', {
    tab: 'lan-3', cookie: owner2.cookie, body: { action: 'init', next: 'Str0ng!Passw0rd' },
  });
  assert.equal(init.status, 200);
  assert.equal(init.data.passwordConfigured, true);

  // Interrupteur SWL : coupure, refus distant et réactivation.
  const swlOff = await request(base, '/api/auth/swl', {
    tab: 'lan-3', cookie: owner2.cookie, body: { enabled: false },
  });
  assert.equal(swlOff.status, 200);
  assert.equal(swlOff.data.swlEnabled, false);
  assert.equal(swlOff.data.guestAvailable, false);
  assert.equal(JSON.parse(fs.readFileSync(configFile, 'utf8')).swlEnabled, false);
  if (remoteBase) {
    const remoteSwitch = await request(remoteBase, '/api/auth/swl', {
      tab: 'remote-switch', body: { enabled: true },
    });
    assert.equal(remoteSwitch.status, 403);
    const remoteGuestOff = await request(remoteBase, '/api/auth/guest', {
      tab: 'remote-switch-guest', body: {},
    });
    assert.equal(remoteGuestOff.status, 403);
    assert.equal(remoteGuestOff.data.error, 'swl_disabled');
  }
  const swlOn = await request(base, '/api/auth/swl', {
    tab: 'lan-3', cookie: owner2.cookie, body: { enabled: true },
  });
  assert.equal(swlOn.status, 200);
  assert.equal(swlOn.data.swlEnabled, true);

  // La gestion du mot de passe n’est pas accessible à distance.
  if (remoteBase) {
    const remotePwd = await request(remoteBase, '/api/auth/password', {
      tab: 'remote-pwd', body: { action: 'reset' },
    });
    assert.equal(remotePwd.status, 403);
    const remoteLogin = await request(remoteBase, '/api/auth/login', {
      tab: 'remote-owner', body: { password: 'Str0ng!Passw0rd' },
    });
    assert.equal(remoteLogin.status, 403);
    assert.equal(remoteLogin.data.error, 'https_required');
  }

  // Le journal est horodaté avec l’IP et conserve les profils.
  const log = fs.readFileSync(path.join(dir, 'connections.log'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.ok(log.length > 0);
  for (const line of log) {
    assert.ok(line.ts && line.ip && line.event && line.profile);
  }
});
