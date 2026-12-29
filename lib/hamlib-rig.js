'use strict';

const net = require('net');
const fs = require('fs');
const dgram = require('dgram');
const { spawn, execFile } = require('child_process');
const { EventEmitter } = require('events');
const { parseCaps, fallbackCaps } = require('./caps');
const { BAND_PLAN, MODE_LABEL, bandFor, TUNE_STEPS } = require('./radio');
const { clone } = require('./config');
const { CwTxController } = require('./cw-tx');
const { icomClockFrames } = require('./rig-clock');

const IS_WINDOWS = process.platform === 'win32';
const AGC_NAMES = { 0: 'OFF', 2: 'FAST', 5: 'MID', 3: 'SLOW', 1: 'FAST', 6: 'AUTO' };
const FAST_METER_LEVELS = ['STRENGTH'];
const SLOW_METER_LEVELS = ['SWR', 'ALC', 'RFPOWER_METER_WATTS', 'COMP_METER'];
const TX_METER_HOT_LEVELS = ['RFPOWER_METER_WATTS', 'SWR', 'ALC'];
const TX_METER_POLL_MS = 50;
const AGC_VALUES = { OFF: 0, FAST: 2, MID: 5, SLOW: 3, AUTO: 6 };

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const LEVEL_LABELS = {
  AF: 'GAIN AF', RF: 'GAIN RF', SQL: 'SQUELCH', RFPOWER: 'PUISSANCE TX',
  MICGAIN: 'GAIN MICRO', COMP: 'COMPRESSEUR', NR: 'NOISE REDUCTION',
  NB: 'NOISE BLANKER', PBT_IN: 'PBT IN', PBT_OUT: 'PBT OUT', CWPITCH: 'PITCH CW',
  KEYSPD: 'VITESSE CW', MONITOR_GAIN: 'MONITEUR', VOXGAIN: 'GAIN VOX',
  ANTIVOX: 'ANTI-VOX', PREAMP: 'PRÉAMPLI', ATT: 'ATTÉNUATEUR', AGC: 'AGC',
  STRENGTH: 'S-MÈTRE', SWR: 'SWR', ALC: 'ALC', COMP_METER: 'COMP',
  RFPOWER_METER: 'PUISSANCE', RFPOWER_METER_WATTS: 'PUISSANCE', VD_METER: 'TENSION',
  ID_METER: 'COURANT', TEMP_METER: 'TEMPÉRATURE', NOTCHF_RAW: 'NOTCH',
  AGC_TIME: 'TEMPS AGC', BKINDL: 'BREAK-IN',
};

function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

function friendlyRprt(err) {
  const s = String(err || '').trim();
  if (!s) return 'aucune réponse du poste';
  if (/rigctld non connect|ECONN|socket|closed|ferm/i.test(s)) return 'liaison rigctld interrompue';
  if (/RPRT\s+-6/.test(s)) return 'port série / communication CI-V inaccessible (RPRT -6)';
  if (/RPRT\s+-5/.test(s)) return 'poste non ouvert ou port occupé (RPRT -5)';
  if (/RPRT\s+-11/.test(s)) return 'fonction non supportée (RPRT -11)';
  if (/RPRT\s+-[0-9]+/.test(s)) return `le poste a refusé la commande (${s.match(/RPRT\s+-[0-9]+/)[0]})`;
  return s;
}
function num(v, fallback = 0) {
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? n : fallback;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const p = srv.address().port;
      srv.close(() => resolve(p));
    });
  });
}

function wait(ms) { return new Promise((r) => setTimeout(r, ms)); }

function connectOnce(host, port, timeout = 600) {
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host, port });
    let done = false;
    const timer = setTimeout(() => {
      if (done) return;
      done = true;
      sock.destroy();
      reject(new Error('timeout'));
    }, timeout);
    sock.once('connect', () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve(sock);
    });
    sock.once('error', (err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      reject(err);
    });
  });
}

/**
 * Client texte du protocole rigctld.
 * Les commandes sont sérialisées : rigctld ne sait pas mélanger les réponses.
 */
class RigctldClient extends EventEmitter {
  constructor(host, port) {
    super();
    this.host = host;
    this.port = port;
    this.socket = null;
    this.buffer = '';
    this.queue = [];
    this.current = null;
    this.closed = false;
    this.closing = false;
  }

  async connect(timeout = 5000) {
    const deadline = Date.now() + timeout;
    let lastErr;
    while (Date.now() < deadline) {
      try {
        this.socket = await connectOnce(this.host, this.port, 700);
        break;
      } catch (err) {
        lastErr = err;
        await wait(150);
      }
    }
    if (!this.socket) throw new Error(`Connexion à rigctld impossible (${this.host}:${this.port}) : ${lastErr?.message || 'inconnu'}`);
    this.closed = false;
    this.socket.setNoDelay(true);
    this.socket.setEncoding('utf8');
    this.socket.on('data', (chunk) => this._onData(chunk));
    this.socket.on('error', (err) => this._failAll(err));
    this.socket.on('close', () => {
      this.closed = true;
      this._failAll(new Error('Connexion rigctld fermée'));
      this.emit('close');
    });
    return this;
  }

  close() {
    this.closing = true;
    if (this.socket) this.socket.destroy();
    this.socket = null;
    this._failAll(new Error('Client fermé'));
  }

  _failAll(err) {
    if (this.current) {
      clearTimeout(this.current.timer);
      this.current.reject(err);
      this.current = null;
    }
    for (const req of this.queue) req.reject(err);
    this.queue = [];
  }

  _onData(chunk) {
    this.buffer += chunk;
    let idx;
    while ((idx = this.buffer.indexOf('\n')) >= 0) {
      let line = this.buffer.slice(0, idx);
      this.buffer = this.buffer.slice(idx + 1);
      if (line.endsWith('\r')) line = line.slice(0, -1);
      const req = this.current;
      if (!req) continue;
      if (line === '' && req.lines.length === 0) continue;
      req.lines.push(line);
      const isErr = /^RPRT\s+-?\d+/.test(line);
      if (isErr || req.lines.length >= req.expected) {
        this._finish(req);
      }
    }
  }

  _finish(req) {
    clearTimeout(req.timer);
    this.current = null;
    const errLine = req.lines.find((l) => /^RPRT\s+-?\d+/.test(l));
    if (errLine && !/^RPRT\s+0/.test(errLine)) {
      req.resolve({ ok: false, lines: req.lines, error: errLine });
    } else {
      req.resolve({ ok: true, lines: req.lines, error: null });
    }
    this._pump();
  }

  _pump() {
    if (this.current || !this.socket || this.closed) return;
    const req = this.queue.shift();
    if (!req) return;
    this.current = req;
    req.timer = setTimeout(() => {
      const err = new Error(`Timeout CAT : ${req.cmd}`);
      this._failAll(err);
      try { this.socket.destroy(); } catch (_) {}
    }, req.timeout);
    try {
      this.socket.write(req.cmd + '\n');
    } catch (err) {
      clearTimeout(req.timer);
      this.current = null;
      req.reject(err);
      this._pump();
    }
  }

  request(cmd, expected = 1, timeout = 5000) {
    return new Promise((resolve, reject) => {
      if (!this.socket || this.closed) {
        reject(new Error('rigctld non connecté'));
        return;
      }
      this.queue.push({ cmd, expected, timeout, resolve, reject, lines: [] });
      this._pump();
    });
  }
}

function defaultRadio() {
  return {
    freqA: 14_074_000, freqB: 7_074_000, vfo: 'A', mode: 'USB', filter: 1,
    width: 2400, split: false, txVfo: 'B', rit: 0, ritOn: false, xit: 0,
    xitOn: false, preamp: 0, att: 0, agc: 'FAST', af: 0.42, rf: 0.78,
    sql: 0.08, power: 0.5, micGain: 0.35, nb: false, nbLevel: 5, nr: false,
    nrLevel: 0.35, anf: false, mn: false, notchFreq: 0,
    comp: false, compLevel: 0.3, monitor: false, monitorGain: 0.2,
    vox: false, voxGain: 0.2, antiVox: 0.1, voxDelay: 0.5, keyerSpeed: 25,
    cwPitch: 600, breakIn: false, apf: false, tuner: false, tuning: false,
    tuningUntil: 0, ptt: false, pttSince: null, tuneStep: 100,
    meterMode: 'S', locked: false,
  };
}

class HamlibRig extends EventEmitter {
  constructor(config) {
    super();
    this.config = config;
    this.caps = fallbackCaps();
    this.client = null;
    this.child = null;
    this.pollTimer = null;
    this.reconnectTimer = null;
    this.stopping = false;
    this.running = false;
    this.starting = false;
    this.polling = false;
    this.pollCount = 0;
    this.catSeq = 0;
    this.catLog = [];
    this.lastCat = null;
    this.startedAt = Date.now();
    this.lastError = null;
    this.connected = false;
    this.powered = true;
    this.radio = defaultRadio();
    this.levels = {
      PREAMP: 0, ATT: 0, AF: 0.42, RF: 0.78, SQL: 0.08, RFPOWER: 0.5,
      MICGAIN: 0.35, COMP: 0.3, NR: 0.35, NB: 5, PBT_IN: 0.5, PBT_OUT: 0.5,
      CWPITCH: 600, KEYSPD: 25, MONITOR_GAIN: 0.2, VOXGAIN: 0.2,
      ANTIVOX: 0.1, VOXDELAY: 0.5, BKINDL: 300, AGC: 2, AGC_TIME: 2,
      STRENGTH: -54, RAWSTR: 0, SWR: 1.1, ALC: 0, RFPOWER_METER: 0,
      RFPOWER_METER_WATTS: 0, COMP_METER: 0, VD_METER: 0, ID_METER: 0,
      NOTCHF_RAW: 0, USB_AF: 0.42, SPECTRUM_SPEED: 2, SPECTRUM_REF: -10,
      SPECTRUM_AVG: 2,
    };
    this.funcs = {};
    this.tempFine = false;
    this.meter = {
      s: 0, raw: 0, dbm: -127, over: null, power: 0, swr: 1, alc: 0,
      comp: 0, vd: 0, id: 0, temp: null,
    };
    this.scope = {
      center: this.radio.freqA, span: config.scope.span || 50000,
      bins: [], source: 'none', trueData: false, error: null,
      minStrength: -80, maxStrength: 0, dataLength: 0,
      updatedAt: 0, stale: false,
      speed: config.scope.speed, avg: config.scope.avg, ref: config.scope.ref,
      modeSetting: String(config.scope.mode || 'FIX').toUpperCase() === 'CENTER' ? 'CENTER' : 'FIX',
      displayMode: String(config.scope.displayMode || 'FLUID').toUpperCase() === 'BRUT' ? 'BRUT' : 'FLUID',
      spectrum3d: config.scope.spectrum3d === true,
      hold: config.scope.hold, palette: config.scope.palette,
      peak: config.scope.peak, waterfallSpeed: config.scope.waterfallSpeed ?? 6,
      waterfallAvg: config.scope.waterfallAvg ?? 4, marker: null,
    };
    this.scopeSocket = null;
    this.scopePackets = 0;
    this._scopeEnableTried = false;
    this.scopeSupported = null;
    this.audio = { level: 0.06, peak: 0.1, source: 'none', active: false };
    this.boot = { done: false, fields: [], progress: 0, startedAt: Date.now() };
    this.memories = clone(config.memories || []);
    this.cwTx = new CwTxController(this);
    this.rigctldCmd = '';
    this.lastRprt = null;
    this.lastTransportError = null;
    this.coreError = null;
    this.pollCoreOk = false;
    this.settingsLevelIndex = 0;
    this.settingsFuncIndex = 0;
    this.rigctldStderr = '';
    this._tick = this._pollLoop.bind(this);
  }

  // --------------------------------------------------------------- lifecycle
  _closeClient() {
    const client = this.client;
    this.client = null;
    if (client) { try { client.close(); } catch (_) {} }
  }

  _attachClient(client) {
    this.client = client;
    client.on('close', () => {
      if (this.client !== client) return;
      this._onClientClosed();
    });
  }

  async _terminateChild() {
    const child = this.child;
    this.child = null;
    if (!child || child.exitCode !== null || child.signalCode !== null) return;
    await new Promise((resolve) => {
      let settled = false;
      let killTimer = null;
      let giveUpTimer = null;
      const finish = () => {
        if (settled) return;
        settled = true;
        if (killTimer) clearTimeout(killTimer);
        if (giveUpTimer) clearTimeout(giveUpTimer);
        resolve();
      };
      killTimer = setTimeout(() => {
        try { child.kill('SIGKILL'); } catch (_) { finish(); }
      }, 1800);
      giveUpTimer = setTimeout(finish, 2600);
      child.once('exit', finish);
      child.once('error', finish);
      try { child.kill('SIGTERM'); } catch (_) { finish(); }
    });
  }

  async start() {
    if (this.running || this.starting) return;
    this.starting = true;
    // Nettoyage d'une éventuelle tentative précédente. On attend la sortie
    // effective de l'ancien rigctld avant de réveiller le poste ou d'en lancer
    // un nouveau, sinon les deux processus se disputent le port série.
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    if (this.pollTimer) { clearTimeout(this.pollTimer); this.pollTimer = null; }
    this._closeClient();
    await this._terminateChild();
    this.running = true;
    this.stopping = false;
    this.startedAt = Date.now();
    this.lastError = null;
    this._scopeEnableTried = false;
    this.scope.bins = [];
    this.scope.trueData = false;
    this.scope.source = 'none';
    this.scope.error = null;
    this.scope.updatedAt = 0;
    this.boot = { done: false, fields: [], progress: 0, startedAt: Date.now() };
    this.emit('boot', { done: false, progress: 0 });
    try {
      await this._loadCaps();
      if (this.config.rig.mode !== 'external' && this.config.rig.spectrum !== false
          && this.scopeSupported === false) {
        this.config.rig.spectrum = false;
        this.scope.error = 'Scope indisponible : cette version de Hamlib ne publie pas les spectres en multicast.';
      }
      this._startupRigctlWoke = false;
      if (this.config.rig.mode !== 'external') {
        await this.startupRigctlWake();
      }
      if (this.config.rig.mode === 'external') {
        await this._connectExternal();
      } else {
        await this._spawnRigctld();
      }
      if (this.config.rig.spectrum !== false) this._startScopeReceiver();
      this.connected = false;
      this.lastRprt = null;
      this.lastTransportError = null;
      this.coreError = null;
      this.emit('status', { connected: false, message: 'rigctld connecté — lecture du poste…' });
      // Même après la trame directe, on vérifie l'état réel et on utilise
      // set_powerstat en repli si le poste n'a pas répondu.
      await this._wakeRadioAtStartup();
      const ok = await this._initialDump();
      if (ok) {
        this.connected = true;
        this.lastError = null;
      }
      // Un IC-7300 en veille peut répondre au CI-V (fréquence, mode) tout en
      // restant éteint : le dump peut donc réussir alors que this.powered
      // vaut false. Dans ce cas aussi, on rejoue la séquence POWER.
      const needsPower = !ok || this.powered === false;
      if (!needsPower) {
        this._autoWakeTried = false;
      } else if (!this._autoWakeTried) {
        this._autoWakeTried = true;
        if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
        setTimeout(() => {
          if ((!this.connected || !this.powered) && this.running) {
            this.emit('status', { message: 'Poste en veille — réveil automatique (séquence POWER)…' });
            this.setPower(true).catch(() => {});
          }
        }, 300);
      }
      this._startPolling();
      if (ok) this._enableScope().catch(() => {});
    } catch (err) {
      this.connected = false;
      this.lastError = err.message;
      this.coreError = err.message;
      this.boot.done = true;
      this.boot.progress = 1;
      if (!this.boot.fields.some((f) => f.label === 'LIAISON')) {
        const field = { label: 'LIAISON', cmd: 'open', value: err.message, ok: false, t: Date.now() };
        this.boot.fields.push(field);
        this.emit('boot', { field, done: false, progress: 1 });
      }
      this.emit('boot', { done: true, progress: 1, fields: this.boot.fields });
      this.emit('error', err);
      this.emit('status', { connected: false, error: err.message });
      this._scheduleReconnect();
    } finally {
      this.starting = false;
    }
  }

  async stop() {
    this.running = false;
    this.stopping = true;
    if (this.cwTx?.active) await this.cwTx.stop('shutdown').catch(() => {});
    this._stopScopeReceiver();
    if (this.pollTimer) clearTimeout(this.pollTimer);
    this.pollTimer = null;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
    if (this.client && this.radio.ptt) {
      try { await this.client.request('T 0', 1, 800); } catch (_) {}
    }
    this._closeClient();
    // Attendre la sortie effective de rigctld : sinon le port série
    // peut encore être occupé quand directCivWake écrit la trame de
    // réveil, et cette première trame est perdue.
    await this._terminateChild();
    this.connected = false;
    this.emit('status', { connected: false, message: 'Déconnecté' });
  }

  _scheduleReconnect() {
    if (!this.running || this.stopping || !this.config.rig.autoReconnect) return;
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.running || this.connected || this.starting) return;
      this.emit('status', { message: 'Nouvelle tentative de connexion…' });
      this.running = false;
      this.start().catch(() => {});
    }, /introuvable/i.test(this.coreError || '') ? 4000 : 5000);
  }

  async _loadCaps() {
    const model = this.config.rig.model;
    this.emit('boot', { progress: 0.02, field: { label: 'HAMLIB', cmd: `rigctl -m ${model} -u`, value: 'lecture des capacités…', ok: true } });
    const text = await new Promise((resolve) => {
      execFile('rigctl', ['-m', String(model), '-u'], { timeout: 12000 }, (err, stdout) => {
        if (err && !stdout) resolve(null);
        else resolve(stdout);
      });
    });
    if (!text) {
      this.caps = fallbackCaps();
      this.caps.modelId = Number(model);
      this.emit('warning', 'Capacités Hamlib indisponibles : valeurs IC-7300 par défaut.');
      return;
    }
    this.caps = parseCaps(text);
    if (!this.caps.modes.length) this.caps = fallbackCaps();
    // Les options de publication du scope n'existent que dans Hamlib 5+.
    this.scopeSupported = await new Promise((resolve) => {
      execFile('rigctld', ['-L'], { timeout: 5000 }, (err, stdout) => {
        if (err && !stdout) return resolve(false);
        resolve(/multicast_data_addr/.test(String(stdout || '')));
      });
    });
  }

  async _connectExternal() {
    const client = new RigctldClient(this.config.rig.host, this.config.rig.tcpPort);
    this._attachClient(client);
    await client.connect(5000);
    this.rigctldCmd = `rigctld externe ${this.config.rig.host}:${this.config.rig.tcpPort}`;
  }

  _attachChild(child) {
    this.child = child;
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => {
      if (this.child !== child) return;
      this.rigctldStderr = (this.rigctldStderr + d).slice(-2000);
      if (/error|cannot|failed|permission|denied/i.test(d)) {
        this.lastError = d.trim().slice(0, 240);
      }
    });
    child.on('error', (err) => {
      if (this.child !== child) return;
      this.lastError = `rigctld introuvable : ${err.message}`;
    });
    child.on('exit', (code, signal) => {
      // Un ancien processus arrêté volontairement pendant start()/stop()
      // ne doit jamais remettre en cause la nouvelle liaison.
      if (this.child !== child) return;
      if (this.stopping) return;
      this.child = null;
      this.connected = false;
      this.lastError = `rigctld arrêté (${signal || code})${this.rigctldStderr ? ' : ' + this.rigctldStderr.split('\n').slice(-2).join(' ') : ''}`;
      this.emit('error', new Error(this.lastError));
      this._scheduleReconnect();
    });
  }

  async _spawnRigctld() {
    const rig = this.config.rig;
    if (!IS_WINDOWS && rig.port && rig.port.startsWith('/dev/') && !fs.existsSync(rig.port)) {
      throw new Error(`Port série introuvable : ${rig.port}. Vérifiez le câble USB et le nom du port.`);
    }
    const port = await freePort();
    this.tcpPort = port;
    const args = [
      '-m', String(rig.model),
      '-r', rig.port,
      '-s', String(rig.baud),
      '-t', String(port),
      '-T', '127.0.0.1',
    ];
    if (Number.isFinite(rig.civAddr) && rig.civAddr > 0) args.push('-c', String(rig.civAddr));
    if (rig.spectrum !== false) {
      const parts = [
        'async=1',
        `multicast_data_addr=${rig.multicastAddr || '239.255.73.73'}`,
        `multicast_data_port=${rig.multicastPort || 4534}`,
        'poll_interval=250',
      ];
      args.push('-C', parts.join(','));
    }
    this.rigctldCmd = `rigctld ${args.join(' ')}`;
    const child = spawn('rigctld', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    this.rigctldStderr = '';
    this._attachChild(child);
    if (!this.client) {
      const client = new RigctldClient('127.0.0.1', port);
      this._attachClient(client);
    }
    await this.client.connect(8000);
  }

  _onClientClosed() {
    if (this.stopping || this.starting) return;
    this.connected = false;
    this.lastError = this.coreError || 'Connexion CAT interrompue — reconnexion automatique…';
    this._scheduleReconnect();
  }

  // -------------------------------------------------------------- cat helpers
  pushCat(entry) {
    this.catSeq += 1;
    const item = { id: this.catSeq, t: Date.now(), ...entry };
    this.catLog.push(item);
    if (this.catLog.length > 300) this.catLog.splice(0, this.catLog.length - 300);
    this.lastCat = item;
    this.emit('cat', item);
  }

  async request(cmd, expected = 1, { log = false, timeout = 5000 } = {}) {
    const started = Date.now();
    if (!this.client || this.client.closed) {
      throw new Error('liaison rigctld interrompue');
    }
    if (log) this.pushCat({ dir: 'tx', cmd, kind: 'raw', ok: true });
    try {
      const res = await this.client.request(cmd, expected, timeout);
      if (log) {
        this.pushCat({
          dir: 'rx', cmd: res.lines.join(' / '), kind: 'raw',
          ok: res.ok, ms: Date.now() - started,
        });
      }
      if (!res.ok) {
        this.lastRprt = res.error;
        this.lastError = `${cmd} → ${friendlyRprt(res.error)}`;
      }
      return res;
    } catch (err) {
      this.lastTransportError = err.message;
      if (log) this.pushCat({ dir: 'rx', cmd: err.message, ok: false, kind: 'raw' });
      throw err;
    }
  }

  async setCmd(cmd, expected = 1) {
    const started = Date.now();
    if (!this.client || this.client.closed) {
      const msg = this.coreError || (this.config.rig.autoReconnect
        ? 'La liaison CAT est interrompue. Reconnexion automatique en cours…'
        : 'La liaison CAT est interrompue. Vérifiez le port série puis cliquez sur RECONNECTER.');
      this.pushCat({ dir: 'rx', cmd: msg, ok: false, kind: 'set' });
      this.lastError = msg;
      this.connected = false;
      return { ok: false, error: msg, lines: [] };
    }
    this.pushCat({ dir: 'tx', cmd, kind: 'set', ok: true });
    try {
      const res = await this.client.request(cmd, expected, 6000);
      this.pushCat({
        dir: 'rx', cmd: res.lines.join(' / ') || (res.ok ? 'OK' : 'ERREUR'),
        ok: res.ok, ms: Date.now() - started, kind: 'set',
      });
      if (!res.ok) {
        this.lastRprt = res.error;
        const msg = friendlyRprt(res.error);
        this.lastError = `${cmd} → ${msg}`;
        return { ...res, error: msg };
      }
      return res;
    } catch (err) {
      const msg = friendlyRprt(err.message);
      this.lastTransportError = err.message;
      this.pushCat({ dir: 'rx', cmd: msg, ok: false, kind: 'set' });
      this.lastError = msg;
      this.connected = false;
      return { ok: false, error: msg, lines: [] };
    }
  }

  async getLevel(name, log = false) {
    const res = await this.request(`l ${name}`, 1, { log }).catch(() => null);
    if (!res || !res.ok) return null;
    const v = Number.parseFloat(res.lines[0]);
    return Number.isFinite(v) ? v : null;
  }

  async getFunc(name, log = false) {
    const res = await this.request(`u ${name}`, 1, { log }).catch(() => null);
    if (!res || !res.ok) return null;
    const v = Number.parseInt(res.lines[0], 10);
    return Number.isFinite(v) ? v : null;
  }

  async startupRigctlWake() {
    // Reproduit exactement la commande validée en direct sur le poste :
    //   rigctl -m 3073 -r /dev/ttyUSB0 -s 115200 -c 0x94 \set_powerstat 1
    // On le fait AVANT de démarrer rigctld, quand le port est libre.
    if (this.config?.rig?.mode === 'external') return false;
    const port = String(this.config?.rig?.port || '');
    if (!port.startsWith('/dev/')) return false;
    const model = String(this.config?.rig?.model || 3073);
    const baud = String(Number(this.config?.rig?.baud) || 115200);
    const civ = `0x${(Number(this.config?.rig?.civAddr) || 0x94).toString(16).padStart(2, '0')}`;
    const field = {
      label: 'RÉVEIL CAT', cmd: `rigctl ... -c ${civ} \\set_powerstat 1`,
      value: 'envoi de la commande de réveil…', ok: true, t: Date.now(),
    };
    this.boot.fields.push(field);
    this.emit('boot', { field, done: false, progress: 0.03 });
    this.pushCat({ dir: 'tx', cmd: `rigctl -m ${model} -r ${port} -s ${baud} -c ${civ} \\set_powerstat 1`, kind: 'boot', ok: true });
    const result = await new Promise((resolve) => {
      execFile('rigctl', ['-m', model, '-r', port, '-s', baud, '-c', civ, '\\set_powerstat', '1'], { timeout: 15000 }, (err, stdout, stderr) => {
        resolve({ ok: !err, error: err ? (stderr || err.message) : '' });
      });
    });
    field.t = Date.now();
    field.ok = result.ok;
    field.value = result.ok ? 'commande de réveil acceptée' : `échec : ${String(result.error).trim().slice(0, 120)}`;
    this.emit('boot', { field, done: false, progress: result.ok ? 0.04 : 0.03 });
    this.pushCat({ dir: result.ok ? 'rx' : 'tx', cmd: `RÉVEIL CAT : ${field.value}`, kind: 'boot', ok: result.ok });
    if (result.ok) {
      this.powered = true;
      this._startupRigctlWoke = true;
      // Le CI-V du IC-7300 met plusieurs secondes à être pleinement prêt.
      await sleep(3800);
    }
    return result.ok;
  }

  async _wakeRadioAtStartup() {
    // Si la commande rigctl directe a réussi, le poste a déjà reçu 18 01.
    if (this._startupRigctlWoke) return true;
    const field = { label: 'RÉVEIL CAT', cmd: '\\set_powerstat 1', value: 'envoi de la commande de réveil…', ok: true, t: Date.now() };
    this.boot.fields.push(field);
    this.emit('boot', { field, done: false, progress: 0.035 });
    this.pushCat({ dir: 'tx', cmd: '\\set_powerstat 1 (réveil au démarrage)', kind: 'boot', ok: true });
    let lastError = '';
    for (let attempt = 1; attempt <= 3; attempt++) {
      const res = await this.request('\\set_powerstat 1', 1, { log: true, timeout: 12000 }).catch((err) => ({
        ok: false, error: err.message,
      }));
      if (res && res.ok) {
        this.powered = true;
        field.value = attempt === 1 ? 'réveil CAT envoyé' : `réveil CAT envoyé (essai ${attempt})`;
        field.ok = true;
        field.t = Date.now();
        this.emit('boot', { field, done: false, progress: 0.04 });
        this.pushCat({ dir: 'rx', cmd: 'RÉVEIL CAT : commande acceptée', kind: 'boot', ok: true });
        // Le CI-V du IC-7300 met plusieurs secondes à être pleinement prêt.
        await sleep(3800);
        return true;
      }
      lastError = res?.error || 'pas de réponse';
      this.pushCat({ dir: 'tx', cmd: `\\set_powerstat 1 : ${friendlyRprt(lastError)}`, kind: 'boot', ok: false });
      if (attempt < 3) await sleep(1500);
    }
    field.value = `échec : ${friendlyRprt(lastError)}`;
    field.ok = false;
    field.t = Date.now();
    this.emit('boot', { field, done: false, progress: 0.04 });
    // On laisse le dump tenter sa chance : certaines versions de Hamlib
    // répondent à la commande avec un RPRT non nul tout en réveillant le poste.
    return false;
  }

  async _initialDump() {
    // Conserve le champ RÉVEIL CAT ajouté avant le dump.
    const fields = this.boot.fields || [];
    this.boot.fields = fields;
    const push = (field) => {
      fields.push(field);
      this.boot.progress = Math.min(0.96, 0.05 + 0.9 * (fields.length / (this.caps.levels.length + this.caps.functions.length + 18)));
      this.emit('boot', { field, progress: this.boot.progress, done: false });
      this.pushCat({ dir: 'rx', cmd: `${field.label}: ${field.value}`, kind: 'boot', ok: field.ok });
    };
    let coreOk = false;
    const read = async (label, cmd, expected = 1) => {
      const res = await this.request(cmd, expected, { log: false }).catch((err) => ({
        ok: false, error: err.message, lines: [],
      }));
      const ok = !!res && res.ok;
      const value = ok
        ? res.lines.join(' / ')
        : res && res.error ? `erreur : ${friendlyRprt(res.error)}` : 'pas de réponse';
      push({ label, cmd, value, ok });
      if (!ok) this.pushCat({ dir: 'tx', cmd, kind: 'boot', ok: false });
      return ok ? res.lines : null;
    };

    this.pushCat({ dir: 'tx', cmd: '\\dump_state / initialisation CAT', kind: 'boot', ok: true });
    const powerLines = await this.request('\\get_powerstat', 1, { log: false }).catch(() => null);
    if (powerLines && powerLines.ok) {
      const powerStatus = Number(String(powerLines.lines[0] || '').trim());
      this.powered = powerStatus === 1 || powerStatus === 3 || powerStatus === 4;
      push({ label: 'ALIMENTATION', cmd: '\\get_powerstat', value: this.powered ? 'ON' : (powerStatus === 2 ? 'STANDBY' : 'OFF'), ok: true });
    }
    const freqLines = await read('FRÉQUENCE', 'f');
    let initialFreq = 0;
    if (freqLines) {
      const f = Math.round(num(freqLines[0]));
      if (f > 0) {
        initialFreq = f;
        this.scope.center = f;
        coreOk = true;
      }
    }
    const vfoLines = await read('VFO', 'v');
    if (vfoLines && /VFO/.test(vfoLines[0])) {
      const v = vfoLines[0].toUpperCase().endsWith('B') ? 'B' : 'A';
      this.radio.vfo = v;
    }
    if (initialFreq) {
      if (this.radio.vfo === 'A') this.radio.freqA = initialFreq;
      else this.radio.freqB = initialFreq;
    }
    if (coreOk) await this._syncVfoFrequencies();
    const modeLines = await read('MODE', 'm', 2);
    if (modeLines) {
      this.radio.mode = modeLines[0].trim();
      this.radio.width = Math.round(num(modeLines[1], 2400));
      this.radio.filter = this._filterForWidth(this.radio.mode, this.radio.width);
    }
    const splitLines = await read('SPLIT', 's', 2);
    if (splitLines) {
      this.radio.split = splitLines[0].trim() === '1';
      if (splitLines[1]) this.radio.txVfo = splitLines[1].replace(/^VFO/, '').slice(-1);
    }
    const pttLines = await read('PTT', 't');
    if (pttLines) this.radio.ptt = pttLines[0].trim() !== '0';
    const ritLines = await read('RIT', 'j');
    if (ritLines) this.radio.rit = Math.round(num(ritLines[0]));
    const xitLines = await read('XIT', 'z');
    if (xitLines) this.radio.xit = Math.round(num(xitLines[0]));

    // Si la fréquence ne répond pas, inutile d'interroger 60 champs :
    // on remonte immédiatement l'erreur de liaison à l'utilisateur.
    if (coreOk) {
      // Toutes les fonctions supportées.
      for (const fn of this.caps.functions) {
        const v = await this.getFunc(fn);
        this.funcs[fn] = v === null ? 0 : v;
        push({
          label: `FONCTION ${fn}`, cmd: `u ${fn}`,
          value: v === null ? 'non supporté' : (v ? 'ON' : 'OFF'), ok: v !== null,
        });
      }
      // Tous les niveaux supportés (le cœur du "dump CAT").
      for (const lv of this.caps.levels) {
        const v = await this.getLevel(lv.name);
        if (v !== null) this.levels[lv.name] = v;
        push({
          label: LEVEL_LABELS[lv.name] || `NIVEAU ${lv.name}`, cmd: `l ${lv.name}`,
          value: v === null ? 'non supporté' : String(v), ok: v !== null,
        });
      }
    }

    this._applyLevelsToRadio();
    this._applyFuncsToRadio();
    this._updateMeter();
    this.boot.done = true;
    this.boot.progress = 1;

    if (!coreOk) {
      this.connected = false;
      const port = this.config.rig.mode === 'external'
        ? `${this.config.rig.host}:${this.config.rig.tcpPort}`
        : this.config.rig.port;
      const detail = friendlyRprt(this.lastRprt || this.lastTransportError || '');
      const stderr = (this.rigctldStderr || '').trim().split('\n').filter(Boolean).slice(-1)[0];
      this.lastError = `Le poste ne répond pas sur ${port} — ${detail}${stderr ? ` (${stderr.slice(0, 160)})` : ''}. Vérifiez le câble USB, le port série et l'adresse CI-V.`;
      this.coreError = this.lastError;
      push({ label: 'LIAISON POSTE', cmd: 'open', value: detail, ok: false });
      this.emit('boot', { done: true, progress: 1, fields });
      this.emit('status', { connected: false, error: this.lastError });
      if (!this.client || this.client.closed) this._scheduleReconnect();
      return false;
    }

    this.connected = true;
    this.lastError = null;
    this.coreError = null;
    this.emit('boot', { done: true, progress: 1, fields });
    this.emit('status', { connected: true, message: `Données CAT lues (${fields.length} champs)` });
    return true;
  }

  _applyLevelsToRadio() {
    const r = this.radio;
    const L = this.levels;
    if (L.AF !== undefined) r.af = L.AF;
    if (L.RF !== undefined) r.rf = L.RF;
    if (L.SQL !== undefined) r.sql = L.SQL;
    if (L.RFPOWER !== undefined) r.power = L.RFPOWER;
    if (L.MICGAIN !== undefined) r.micGain = L.MICGAIN;
    if (L.COMP !== undefined) r.compLevel = L.COMP;
    if (L.NR !== undefined) r.nrLevel = L.NR;
    if (L.NB !== undefined) r.nbLevel = L.NB;
    if (L.MONITOR_GAIN !== undefined) r.monitorGain = L.MONITOR_GAIN;
    if (L.VOXGAIN !== undefined) r.voxGain = L.VOXGAIN;
    if (L.ANTIVOX !== undefined) r.antiVox = L.ANTIVOX;
    if (L.VOXDELAY !== undefined) r.voxDelay = L.VOXDELAY;
    if (L.KEYSPD !== undefined) r.keyerSpeed = L.KEYSPD;
    if (L.CWPITCH !== undefined) r.cwPitch = L.CWPITCH;
    if (L.NOTCHF_RAW !== undefined) r.notchFreq = L.NOTCHF_RAW;
    if (L.PREAMP !== undefined) {
      const raw = Number(L.PREAMP);
      // Hamlib/IC-7300 renvoie 1 ou 2 dB pour P.AMP1/P.AMP2, tandis que
      // d'autres modèles ou le mode simulation utilisent 10/20.
      r.preamp = clamp(raw > 2 ? Math.round(raw / 10) : Math.round(raw), 0, 2);
    }
    if (L.ATT !== undefined) r.att = Number(L.ATT) > 0 ? 20 : 0;
    if (L.AGC !== undefined) r.agc = AGC_NAMES[Math.round(L.AGC)] || 'FAST';
  }

  _applyFuncsToRadio() {
    const r = this.radio;
    const F = this.funcs;
    r.nb = !!F.NB;
    r.nr = !!F.NR;
    r.anf = !!F.ANF;
    r.mn = !!F.MN;
    r.comp = !!F.COMP;
    r.monitor = !!F.MON;
    r.vox = !!F.VOX;
    r.ritOn = !!F.RIT;
    r.xitOn = !!F.XIT;
    r.tuner = !!F.TUNER;
    r.locked = !!F.LOCK;
    if (!r.ritOn && !r.xitOn && r.tuneStep === 10 && !this.tempFine) r.tuneStep = 100;
  }

  _updateMeter() {
    const L = this.levels;
    // Convention Hamlib : RIG_LEVEL_STRENGTH est exprimé en dB RELATIF À S9.
    // 0 dB = S9 (-73 dBm), -6 dB = S8, +20 dB = S9+20, etc.
    const raw = Number.isFinite(L.STRENGTH) ? L.STRENGTH : -54;
    const sUnits = clamp(9 + raw / 6, 0, 19);
    this.meter.raw = Math.round(clamp((sUnits / 19) * 255, 0, 255));
    this.meter.s = Math.round(sUnits * 10) / 10;
    this.meter.dbm = Math.round(-73 + raw);
    this.meter.over = raw > 0.5 ? Math.round(raw / 5) * 5 : null;
    if (L.SWR !== undefined) this.meter.swr = L.SWR;
    if (L.ALC !== undefined) this.meter.alc = L.ALC;
    if (L.RFPOWER_METER_WATTS !== undefined) this.meter.power = L.RFPOWER_METER_WATTS;
    else if (L.RFPOWER_METER !== undefined) this.meter.power = L.RFPOWER_METER * 100;
    if (L.COMP_METER !== undefined) this.meter.comp = L.COMP_METER;
    if (L.VD_METER !== undefined) this.meter.vd = L.VD_METER > 2 ? L.VD_METER : L.VD_METER * 13.8;
    if (L.ID_METER !== undefined) this.meter.id = L.ID_METER > 2 ? L.ID_METER : L.ID_METER * 20;
    if (L.TEMP_METER !== undefined) this.meter.temp = L.TEMP_METER;
    if (this.radio.ptt) {
      this.audio.level = 0.12 + (this.levels.MICGAIN || 0) * 0.4;
    } else {
      this.audio.level = clamp(0.04 + sUnits / 25, 0.02, 0.5);
    }
    this.audio.peak = Math.max(this.audio.peak * 0.97, this.audio.level);
    if (!this.scope.trueData) {
      this.scope.center = this.frequency + (this.radio.ritOn ? this.radio.rit : 0);
    }
  }

  // ----------------------------------------------------------- scope RF réel
  _startScopeReceiver() {
    this._stopScopeReceiver();
    const group = this.config.rig.multicastAddr || '239.255.73.73';
    const port = Number(this.config.rig.multicastPort) || 4534;
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    this.scopeSocket = sock;
    sock.on('error', (err) => {
      this.scope.error = `Réception scope UDP impossible : ${err.message}`;
      this.scope.source = 'none';
      try { sock.close(); } catch (_) {}
      if (this.scopeSocket === sock) this.scopeSocket = null;
    });
    sock.on('message', (buf) => {
      this.scopePackets += 1;
      this._onScopePacket(buf);
    });
    sock.bind({ port, address: '0.0.0.0', exclusive: false }, () => {
      try {
        sock.addMembership(group);
        this.emit('status', { message: `Scope RF : écoute multicast ${group}:${port}` });
      } catch (err) {
        this.scope.error = `Multicast scope ${group}:${port} : ${err.message}`;
        this.scope.source = 'none';
      }
    });
  }

  _stopScopeReceiver() {
    if (!this.scopeSocket) return;
    const sock = this.scopeSocket;
    this.scopeSocket = null;
    try { sock.close(); } catch (_) {}
  }

  _onScopePacket(buf) {
    let msg;
    try { msg = JSON.parse(buf.toString('utf8')); } catch (_) { return; }
    if (!msg || !Array.isArray(msg.spectra) || !msg.spectra.length) return;
    const spec = msg.spectra[0];
    const hex = String(spec.data || '');
    if (!/^[0-9a-f]+$/i.test(hex) || hex.length < 16) return;
    const data = Buffer.from(hex, 'hex');
    if (!data.length) return;
    const minL = num(spec.minLevel, 0);
    const maxL = num(spec.maxLevel, 160);
    const minS = num(spec.minStrength, -80);
    const maxS = num(spec.maxStrength, 0);
    const scale = maxL > minL ? (maxS - minS) / (maxL - minL) : 1;
    const bins = new Array(data.length);
    for (let i = 0; i < data.length; i++) {
      bins[i] = Math.round((minS + (data[i] - minL) * scale) * 10) / 10;
    }
    const center = num(spec.centerFreq, this.scope.center);
    const span = num(spec.span, this.scope.span);
    this.scope.bins = bins;
    this.scope.center = center > 0 ? center : this.scope.center;
    this.scope.span = span > 0 ? span : this.scope.span;
    this.scope.minStrength = minS;
    this.scope.maxStrength = maxS;
    this.scope.dataLength = data.length;
    this.scope.source = 'civ';
    this.scope.trueData = true;
    this.scope.stale = false;
    this.scope.error = null;
    this.scope.updatedAt = Date.now();
    this.scope.mode = spec.type || 'CENTER';
    this.scope.lowFreq = num(spec.lowFreq, 0);
    this.scope.highFreq = num(spec.highFreq, 0);
  }

  async _enableScope() {
    if (this._scopeEnableTried || this.config.rig.spectrum === false) return;
    this._scopeEnableTried = true;
    if (!this.connected) return;
    try {
      const scopeOn = await this.setFunc('SCOPE', 1);
      const dataOn = await this.setFunc('SPECTRUM', 1);
      await this.setFunc('SPECTRUM_HOLD', this.scope.hold ? 1 : 0).catch(() => null);
      if (!scopeOn.ok || !dataOn.ok) {
        this.scope.error = 'Le poste refuse l’activation du scope CI-V.';
        this.scope.source = 'none';
        return;
      }
      await this._applyScopeSettings();
      this.emit('status', { message: 'Scope RF réel activé (CI-V 27 00)' });
    } catch (err) {
      this.scope.error = 'Activation scope : ' + err.message;
      this.scope.source = 'none';
    }
  }

  _scopeRadioMode() {
    // Sur 60 m, l'IC-7300 ne fournit plus de trames de scope en mode FIX
    // via Hamlib ; le mode CENTER est nécessaire pour retrouver le spectre.
    // On l'impose uniquement sur cette bande, sans écraser le choix de
    // l'utilisateur qui sera restauré en quittant 60 m.
    const on60 = bandFor(this.frequency).name === '60m';
    const configured = String(this.scope.modeSetting || 'FIX').toUpperCase() === 'CENTER';
    return on60 || configured ? 1 : 2;
  }

  async _applyScopeSettings() {
    if (!this.connected || this.config.rig.spectrum === false) return;
    // L'IC-7300 / rigctld attend la largeur TOTALE dans L SPECTRUM_SPAN :
    // 5, 10, 20, 50, 100, 200, 500 kHz et 1 MHz. Les demi-valeurs comme 25000
    // sont refusées (RPRT -9) et le span reste inchangé.
    const spans = [5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000];
    const span = spans.reduce((a, b) => Math.abs(b - this.scope.span) < Math.abs(a - this.scope.span) ? b : a, spans[0]);
    this.scope.span = span;
    // Hamlib 5 : 1 = Center, 2 = Fixed. Sur 60 m le mode effectif est
    // toujours CENTER ; ailleurs on applique le choix de l'utilisateur.
    const scopeMode = this._scopeRadioMode();
    await this.setCmd(`L SPECTRUM_MODE ${scopeMode}`).catch(() => null);
    await this.setCmd(`L SPECTRUM_SPAN ${span}`).catch(() => null);
    const speedMap = { slow: 0, mid: 1, fast: 2 };
    const speed = speedMap[String(this.scope.speed || '').toLowerCase()];
    if (speed !== undefined) await this.setCmd(`L SPECTRUM_SPEED ${speed}`).catch(() => null);
    await this.setCmd(`L SPECTRUM_REF ${Math.round(this.scope.ref)}`).catch(() => null);
    await this.setCmd(`U SPECTRUM_HOLD ${this.scope.hold ? 1 : 0}`).catch(() => null);
  }

  _markScopeStale() {
    if (!this.scope.trueData || this.scope.stale) return;
    if (Date.now() - this.scope.updatedAt > 5000) {
      this.scope.stale = true;
      this.scope.error = 'Aucune donnée de scope reçue du poste.';
    }
  }

  // ---------------------------------------------------------------- polling
  _startPolling() {
    if (this.pollTimer) clearTimeout(this.pollTimer);
    const base = Math.max(250, Number(this.config.rig.pollMs) || 500);
    const slow = this.config.rig.baud <= 9600 ? Math.max(1200, base * 2) : base;
    // À vitesse élevée, on interroge le S-mètre plus souvent (3–4 Hz) tout
    // en étalant les réglages secondaires par petits paquets.
    this.pollInterval = this.config.rig.baud >= 19200 ? Math.max(250, Math.min(slow, 350)) : slow;
    this.pollTimer = setTimeout(this._tick, 50);
  }

  _wakeFastMeterPoll() {
    if (!this.running || this.polling) return;
    if (this.pollTimer) { clearTimeout(this.pollTimer); this.pollTimer = null; }
    this.pollTimer = setTimeout(this._tick, 10);
  }

  async _getVfoInfo(vfo) {
    const res = await this.request(`\\get_vfo_info VFO${vfo}`, 5, { timeout: 2500 }).catch(() => null);
    if (!res || !res.ok) return null;
    const line = res.lines.find((l) => /^\s*Freq\s*:/i.test(l)) || res.lines.find((l) => /^\s*\d+\s*$/.test(l));
    if (!line) return null;
    const hz = Math.round(Number(String(line).includes(':') ? String(line).split(':')[1] : line));
    return Number.isFinite(hz) && hz > 0 ? hz : null;
  }

  async _syncVfoFrequencies() {
    const [a, b] = await Promise.all([this._getVfoInfo('A'), this._getVfoInfo('B')]);
    if (a) this.radio.freqA = a;
    if (b) this.radio.freqB = b;
    if (!this.scope.trueData) {
      this.scope.center = this.frequency + (this.radio.ritOn ? this.radio.rit : 0);
    }
  }

  async _pollRadioState() {
    const f = async (cmd, expected = 1) => this.request(cmd, expected, { timeout: 2500 }).catch(() => null);
    const power = await f('\\get_powerstat');
    if (power && power.ok) {
      const status = Number(String(power.lines[0] || '').trim());
      const on = status === 1 || status === 3 || status === 4;
      if (this.powered !== on) {
        this.powered = on;
        if (!on) { this.radio.ptt = false; this.radio.pttSince = null; }
        this.emit('status', { message: on ? 'Poste sous tension' : 'Poste en veille' });
      }
    }
    const vfo = await f('v');
    if (vfo && vfo.ok && /VFO/.test(vfo.lines[0])) {
      this.radio.vfo = vfo.lines[0].toUpperCase().endsWith('B') ? 'B' : 'A';
    }
    const mode = await f('m', 2);
    if (mode && mode.ok) {
      this.radio.mode = mode.lines[0].trim();
      this.radio.width = Math.round(num(mode.lines[1], this.radio.width));
      this.radio.filter = this._filterForWidth(this.radio.mode, this.radio.width);
    }
    const split = await f('s', 2);
    if (split && split.ok) {
      this.radio.split = split.lines[0].trim() === '1';
      if (split.lines[1]) this.radio.txVfo = split.lines[1].replace(/^VFO/, '').slice(-1);
    }
    for (const [cmd, key] of [['j', 'rit'], ['z', 'xit']]) {
      const r = await f(cmd);
      if (r && r.ok) this.radio[key] = Math.round(num(r.lines[0]));
    }
    // Ne pas interroger VFO A et VFO B à chaque cycle : certains postes
    // commutent brièvement de VFO pour répondre à get_vfo_info, ce qui
    // provoque un cliquetis de relais et fait vaciller l'affichage.
    // La synchronisation A/B reste faite à l'initialisation et lors des
    // commandes explicites de VFO.
  }

  async _pollLoop() {
    if (!this.running) return;
    if (this.polling) return;
    this.polling = true;
    const started = Date.now();
    this.pollCoreOk = false;
    try {
      if (this.radio.ptt) {
        await this._pollTxMeters();
        this.pollCount += 1;
      } else {
        await this._pollFast();
        this.pollCount += 1;
        // Si le PTT vient de s'activer pendant _pollFast, on ne lance pas les
        // réglages secondaires : le prochain cycle passe en lecture rapide.
        if (!this.radio.ptt) {
          if (this.pollCount % 6 === 0) await this._pollRadioState();
          // Petits paquets de réglages : évite de bloquer le S-mètre pendant
          // une longue rafale de 30 commandes CAT.
          await this._pollSettingsChunk();
        }
      }
      if (!this.client || this.client.closed) {
        this.connected = false;
        this.lastError = this.coreError || 'Liaison rigctld interrompue — reconnexion…';
        this._scheduleReconnect();
      } else if (this.pollCoreOk) {
        if (!this.connected) {
          this.connected = true;
          this.emit('status', { connected: true, message: 'Poste de nouveau joignable' });
        }
        this.lastError = null;
        this.coreError = null;
      } else {
        this.connected = false;
        const port = this.config.rig.mode === 'external'
          ? `${this.config.rig.host}:${this.config.rig.tcpPort}`
          : this.config.rig.port;
        this.lastError = `Le poste ne répond pas sur ${port} — ${friendlyRprt(this.lastRprt || this.lastTransportError || '')}.`;
      }
      this.serverLatency = Date.now() - started;
      this._markScopeStale();
    } catch (err) {
      this.lastError = err.message;
      this.connected = false;
    } finally {
      this.polling = false;
      if (this.running) {
        const tx = !!this.radio.ptt;
        const target = tx ? TX_METER_POLL_MS : this.pollInterval;
        const floor = tx ? 10 : 100;
        this.pollTimer = setTimeout(this._tick, Math.max(floor, target - (Date.now() - started)));
      }
    }
  }

  async _pollFast() {
    // La lecture de fréquence et l'état PTT sont les deux seules commandes
    // qui interrogent le poste à chaque cycle. Sur Raspberry Pi, une réponse
    // CI-V peut dépasser 3 s pendant une rafale de réglages : on laisse 5 s
    // avant de déclarer la liaison perdue, pour ne pas relancer tout le CAT
    // sur un simple retard.
    const f = await this.request('f', 1, { timeout: 5000 }).catch(() => null);
    if (f && f.ok) {
      const hz = Math.round(num(f.lines[0]));
      if (hz > 0) {
        this.pollCoreOk = true;
        this.lastRprt = null;
        if (this.radio.vfo === 'A') this.radio.freqA = hz;
        else this.radio.freqB = hz;
        if (!this.scope.trueData) this.scope.center = hz + (this.radio.ritOn ? this.radio.rit : 0);
      }
    } else if (f && f.error) {
      this.lastRprt = f.error;
    }
    const t = await this.request('t', 1, { timeout: 5000 }).catch(() => null);
    if (t && t.ok) this.radio.ptt = t.lines[0].trim() !== '0';
    for (const lv of FAST_METER_LEVELS) {
      const v = await this.getLevel(lv);
      if (v !== null) this.levels[lv] = v;
    }
    if (this.radio.ptt || this.pollCount % 4 === 0) {
      for (const lv of SLOW_METER_LEVELS) {
        const v = await this.getLevel(lv);
        if (v !== null) this.levels[lv] = v;
      }
    }
    this._updateMeter();
  }

  async _pollTxMeters() {
    // Pendant l'émission, seuls les mètres TX sont indispensables : le
    // S-mètre, la fréquence et les réglages secondaires attendent la fin du
    // PTT. La cadence est augmentée pour suivre le rythme des modulations.
    const t = await this.request('t', 1, { timeout: 2000 }).catch(() => null);
    if (t && t.ok) {
      this.pollCoreOk = true;
      this.radio.ptt = t.lines[0].trim() !== '0';
      if (!this.radio.ptt) { this._updateMeter(); return; }
    }
    for (const lv of TX_METER_HOT_LEVELS) {
      const v = await this.getLevel(lv);
      if (v !== null) this.levels[lv] = v;
    }
    // COMP est moins prioritaire que puissance/ROS/ALC : une lecture sur
    // quatre suffit, tout en suivant les deux couples du vu-mètre TX.
    if (this.pollCount % 4 === 0) {
      const v = await this.getLevel('COMP_METER');
      if (v !== null) this.levels.COMP_METER = v;
    }
    this._updateMeter();
  }

  async _pollSettingsChunk() {
    const levelNames = (this.caps.levels || [])
      .map((l) => l.name)
      .filter((n) => !FAST_METER_LEVELS.includes(n) && !SLOW_METER_LEVELS.includes(n));
    const funcNames = this.caps.functions || [];
    // 4 niveaux + 2 fonctions par cycle : le S-mètre reste fluide.
    const nLevels = this.config.rig.baud <= 9600 ? 2 : 4;
    const nFuncs = this.config.rig.baud <= 9600 ? 1 : 2;
    for (let i = 0; i < nLevels && levelNames.length; i++) {
      const name = levelNames[this.settingsLevelIndex++ % levelNames.length];
      const v = await this.getLevel(name);
      if (v !== null) this.levels[name] = v;
    }
    for (let i = 0; i < nFuncs && funcNames.length; i++) {
      const name = funcNames[this.settingsFuncIndex++ % funcNames.length];
      const v = await this.getFunc(name);
      if (v !== null) this.funcs[name] = v;
    }
    this._applyLevelsToRadio();
    this._applyFuncsToRadio();
  }

  async _pollSettings() {
    const f = async (cmd, expected = 1) => this.request(cmd, expected, { timeout: 3000 }).catch(() => null);
    const vfo = await f('v');
    if (vfo && vfo.ok && /VFO/.test(vfo.lines[0])) {
      this.radio.vfo = vfo.lines[0].toUpperCase().endsWith('B') ? 'B' : 'A';
    }
    const mode = await f('m', 2);
    if (mode && mode.ok) {
      this.radio.mode = mode.lines[0].trim();
      this.radio.width = Math.round(num(mode.lines[1], this.radio.width));
      this.radio.filter = this._filterForWidth(this.radio.mode, this.radio.width);
    }
    const split = await f('s', 2);
    if (split && split.ok) {
      this.radio.split = split.lines[0].trim() === '1';
      if (split.lines[1]) this.radio.txVfo = split.lines[1].replace(/^VFO/, '').slice(-1);
    }
    for (const [name, key] of [['j', 'rit'], ['z', 'xit']]) {
      const r = await f(name);
      if (r && r.ok) this.radio[key] = Math.round(num(r.lines[0]));
    }
    for (const lv of ['AF', 'RF', 'SQL', 'RFPOWER', 'MICGAIN', 'COMP', 'NR', 'NB',
      'MONITOR_GAIN', 'PBT_IN', 'PBT_OUT', 'PREAMP', 'ATT', 'AGC', 'CWPITCH',
      'KEYSPD', 'VOXGAIN', 'ANTIVOX', 'VOXDELAY', 'NOTCHF_RAW']) {
      const v = await this.getLevel(lv);
      if (v !== null) this.levels[lv] = v;
    }
    for (const fn of ['NB', 'NR', 'COMP', 'VOX', 'ANF', 'MN', 'MON', 'RIT', 'XIT', 'TUNER', 'LOCK']) {
      if (!this.caps.functions.includes(fn)) continue;
      const v = await this.getFunc(fn);
      if (v !== null) this.funcs[fn] = v;
    }
    this._applyLevelsToRadio();
    this._applyFuncsToRadio();
    this._updateMeter();
  }

  async _pollAllLevels() {
    for (const lv of this.caps.levels) {
      if (['STRENGTH', 'SWR', 'ALC', 'RFPOWER_METER_WATTS', 'COMP_METER'].includes(lv.name)) continue;
      const v = await this.getLevel(lv.name);
      if (v !== null) this.levels[lv.name] = v;
    }
    for (const fn of this.caps.functions) {
      const v = await this.getFunc(fn);
      if (v !== null) this.funcs[fn] = v;
    }
    this._applyLevelsToRadio();
    this._applyFuncsToRadio();
  }

  // ------------------------------------------------------------------ state
  get frequency() { return this.radio[this.radio.vfo === 'A' ? 'freqA' : 'freqB']; }
  get txFrequency() { return this.radio[this.radio.vfo === 'A' ? 'freqB' : 'freqA']; }

  snapshot() {
    const r = this.radio;
    const freq = this.frequency;
    const band = bandFor(freq);
    const levels = {
      ...this.levels,
      PREAMP: r.preamp * 10, ATT: r.att, AGC: AGC_VALUES[r.agc] ?? 2,
      AF: r.af, RF: r.rf, SQL: r.sql, RFPOWER: r.power, MICGAIN: r.micGain,
      COMP: r.compLevel, NR: r.nrLevel, NB: r.nbLevel,
      MONITOR_GAIN: r.monitorGain, CWPITCH: r.cwPitch, KEYSPD: r.keyerSpeed,
      NOTCHF_RAW: r.notchFreq,
    };
    const funcs = {
      ...this.funcs,
      NB: r.nb ? 1 : 0, NR: r.nr ? 1 : 0, COMP: r.comp ? 1 : 0, VOX: r.vox ? 1 : 0,
      ANF: r.anf ? 1 : 0, MN: r.mn ? 1 : 0, MON: r.monitor ? 1 : 0,
      RIT: r.ritOn ? 1 : 0, XIT: r.xitOn ? 1 : 0, TUNER: r.tuner ? 1 : 0,
      LOCK: r.locked ? 1 : 0,
    };
    return {
      server: {
        mode: this.config.rig.mode,
        connected: this.connected && !!this.client && !this.client.closed,
        model: this.caps.modelName || `Modèle ${this.config.rig.model}`,
        modelId: this.caps.modelId || this.config.rig.model,
        port: this.config.rig.mode === 'external'
          ? `${this.config.rig.host}:${this.config.rig.tcpPort}`
          : this.config.rig.port,
        baud: this.config.rig.baud, civAddr: this.config.rig.civAddr,
        pollMs: this.pollInterval || this.config.rig.pollMs,
        latencyMs: this.serverLatency || 0, error: this.lastError, powered: this.powered,
        hamlib: this.caps.hamlibVersion || 'Hamlib', since: this.startedAt,
        rigctld: this.rigctldCmd,
      },
      radio: {
        ...r,
        freq, freqTx: r.split ? this.txFrequency : freq,
        band: band.name, bandLow: band.low, bandHigh: band.high,
        modeLabel: MODE_LABEL[r.mode] || r.mode,
        ritOffset: r.ritOn ? r.rit : 0, xitOffset: r.xitOn ? r.xit : 0,
        fineUnlock: this.tempFine === true,
        powerWatts: Math.round(r.power * 100),
      },
      meter: { ...this.meter },
      levels,
      funcs,
      caps: {
        modelId: this.caps.modelId, modelName: this.caps.modelName,
        hamlibVersion: this.caps.hamlibVersion, modes: this.caps.modes,
        vfos: this.caps.vfos, functions: this.caps.functions,
        levels: this.caps.levels, preamp: this.caps.preamp,
        attenuator: this.caps.attenuator, agcLevels: this.caps.agcLevels,
      },
      scope: { ...this.scope, center: this.scope.trueData ? this.scope.center : freq + (r.ritOn ? r.rit : 0) },
      audio: { ...this.audio },
      boot: { ...this.boot, fields: this.boot.fields, total: this.boot.fields.length },
      cat: { count: this.catSeq, last: this.lastCat },
      memories: this.memories,
      cw: this.cwTx.status(),
      station: this.config.station,
      timestamp: Date.now(),
    };
  }

  status() {
    return {
      connected: this.connected,
      boot: this.boot,
      caps: this.caps,
      memories: this.memories,
      catLog: this.catLog.slice(-120),
    };
  }

  // ---------------------------------------------------------------- actions
  async _autoSideband(freq) {
    const m = this.radio.mode;
    const usb = m === 'USB' || m === 'PKTUSB';
    const lsb = m === 'LSB' || m === 'PKTLSB';
    if (freq < 10_000_000 && usb) {
      await this.setMode(m === 'PKTUSB' ? 'PKTLSB' : 'LSB');
    } else if (freq > 10_000_000 && lsb) {
      await this.setMode(m === 'PKTLSB' ? 'PKTUSB' : 'USB');
    }
  }

  async setFreq(hz, opts = {}) {
    const was60 = bandFor(this.frequency).name === '60m';
    const autoFine = opts.allowFine === true;
    const fineActive = this.radio.ritOn || this.radio.xitOn;
    if (!autoFine) {
      // Un changement de fréquence volontaire réactive le verrou 100 Hz.
      if (this.tempFine && !fineActive) this.radio.tuneStep = 100;
      this.tempFine = false;
    }
    // Résolution de 100 Hz par défaut ; le pas de 10 Hz n'est permis que
    // lorsque le RIT/XIT est actif, ou pour un autotune qui vient de se
    // caler sur une fréquence fine.
    const grid = (fineActive || autoFine) ? 10 : 100;
    const f = clamp(Math.round(Number(hz) / grid) * grid, 30_000, 74_800_000);
    if (!Number.isFinite(f)) return { ok: false, error: 'Fréquence invalide' };
    const res = await this.setCmd(`F ${f}`);
    if (res.ok) {
      if (this.radio.vfo === 'A') this.radio.freqA = f; else this.radio.freqB = f;
      // Le centre du scope vient du poste lorsqu'on reçoit le scope réel.
      // En FIX il doit rester fixe : l'écraser avec le VFO à chaque accord
      // faisait sauter le marqueur vers le centre avant la trame suivante.
      if (!this.scope.trueData) this.scope.center = f;
      if (autoFine) {
        this.tempFine = !fineActive && (f % 100 !== 0);
        if (!this.tempFine && !fineActive && this.radio.tuneStep === 10) {
          this.radio.tuneStep = 100;
        }
      }
      if (opts.autoSideband !== false) await this._autoSideband(f);
      const is60 = bandFor(f).name === '60m';
      if (is60 !== was60) await this._applyScopeSettings();
    }
    return { ok: res.ok, error: res.error, freq: f, fineUnlock: this.tempFine === true };
  }

  async tune(delta, opts = {}) {
    if (this.radio.locked) return { ok: false, error: 'Dial verrouillé' };
    const step = Math.trunc(Number(delta)) || 0;
    if (!step) return { ok: true };
    return this.setFreq(this.frequency + step, { autoSideband: opts.autoSideband !== false });
  }

  async setMode(mode, width) {
    if (this.cwTx?.active) await this.cwTx.stop('mode-change').catch(() => {});
    const m = String(mode || '').toUpperCase();
    if (!this.caps.modes.includes(m)) return { ok: false, error: `Mode non supporté : ${m}` };
    // Toujours une largeur valide pour le mode cible : réutiliser la
    // largeur du mode précédent (ex. 250 Hz pour passer en USB) faisait
    // échouer silencieusement le changement de mode sur l'IC-7300.
    const widths = this.config?.filters?.[m] || [2400, 1800, 600];
    const fallback = Number(widths[0]) || this.radio.width || 2400;
    const w = Number(width) > 0 ? Math.round(Number(width)) : fallback;
    const res = await this.setCmd(`M ${m} ${w}`);
    if (res.ok) {
      this.radio.mode = m;
      if (w > 0) this.radio.width = w;
    }
    return { ok: res.ok, error: res.error };
  }

  _filterForWidth(mode, width) {
    const widths = this.config?.filters?.[String(mode || '').toUpperCase()] || [2400, 1800, 600];
    const w = Number(width) || 0;
    let best = 0;
    let bestDiff = Infinity;
    widths.forEach((x, i) => {
      const diff = Math.abs(Number(x) - w);
      if (diff < bestDiff) { bestDiff = diff; best = i; }
    });
    return best + 1;
  }

  async setFilter(n) {
    const idx = clamp(Math.trunc(Number(n)) || 1, 1, 3);
    const mode = this.radio.mode;
    const widths = this.config?.filters?.[String(mode || '').toUpperCase()] || [2400, 1800, 600];
    const width = Math.round(Number(widths[idx - 1]) || this.radio.width || 2400);
    // Hamlib attend une largeur de passe-bande en Hz, pas un numéro de
    // filtre. Envoyer « M CW 2 » ne sélectionnait donc pas FIL2 de façon
    // fiable et le polling ré-attribuait ensuite un autre numéro.
    const res = await this.setCmd(`M ${mode} ${width}`);
    if (res.ok) {
      this.radio.filter = idx;
      this.radio.width = width;
    }
    return { ok: res.ok, error: res.error };
  }

  async setWidth(width) {
    const w = clamp(Math.round(Number(width)), 50, 12000);
    const res = await this.setCmd(`M ${this.radio.mode} ${w}`);
    if (res.ok) this.radio.width = w;
    return { ok: res.ok, error: res.error };
  }

  async _sendIcomRawFrame(bytes) {
    const addr = Number(this.config?.rig?.civAddr || 0x94).toString(16).padStart(2, '0').toUpperCase();
    const data = bytes.map((b) => `0x${Number(b).toString(16).padStart(2, '0').toUpperCase()}`).join(':');
    const frame = `0xFE:0xFE:0x${addr}:0xE0:${data}:0xFD`;
    const res = await this.request(`\\send_raw ICOM ${frame}`, 1, { log: true, timeout: 1800 }).catch((err) => ({
      ok: false, error: err.message, lines: [],
    }));
    const answer = (res.lines || []).join(' ').toLowerCase();
    if (res.ok && /\b0xfb\b/.test(answer)) return { ok: true };
    return { ok: false, error: `Commande CI-V refusée par le poste (${answer || res.error || 'pas de réponse'})` };
  }

  async setPreamp(value) {
    const raw = Number(value);
    if (!Number.isFinite(raw)) return { ok: false, error: 'Valeur invalide' };
    // Les appelants historiques utilisent 0/10/20 ; Hamlib attend parfois
    // 1/2 pour l'IC-7300. On normalise vers les trois états du poste.
    const level = clamp(raw > 2 ? Math.round(raw / 10) : Math.round(raw), 0, 2);
    if (level > 0) {
      const clear = await this._sendIcomRawFrame([0x11, 0x00]);
      if (!clear.ok) return clear;
      this.levels.ATT = 0;
      this._applyLevelsToRadio();
    }
    // CI-V : 16 02 00 = OFF, 01 = P.AMP1, 02 = P.AMP2.
    const res = await this._sendIcomRawFrame([0x16, 0x02, level]);
    if (!res.ok) return res;
    this.levels.PREAMP = level * 10;
    this._applyLevelsToRadio();
    return { ok: true, value: level * 10 };
  }

  async setAttenuator(value) {
    const on = Number(value) > 0;
    if (on) {
      const clear = await this._sendIcomRawFrame([0x16, 0x02, 0x00]);
      if (!clear.ok) return clear;
      this.levels.PREAMP = 0;
      this._applyLevelsToRadio();
    }
    // CI-V : 11 00 = ATT OFF, 11 20 = atténuateur 20 dB.
    const res = await this._sendIcomRawFrame([0x11, on ? 0x20 : 0x00]);
    if (!res.ok) return res;
    this.levels.ATT = on ? 20 : 0;
    this._applyLevelsToRadio();
    return { ok: true, value: on ? 20 : 0 };
  }

  async setLevel(name, value) {
    const key = String(name || '').toUpperCase();
    let v = Number(value);
    if (!Number.isFinite(v)) return { ok: false, error: 'Valeur invalide' };
    // Les niveaux préampli et atténuateur de l'IC-7300 sont pilotés
    // directement en CI-V : les valeurs exposées par Hamlib (1/2 dB pour
    // PREAMP, 20 pour ATT) ne correspondent pas aux valeurs utilisées par
    // l'interface ShackCore (10/20 et 20 dB).
    if (key === 'PREAMP') return this.setPreamp(v);
    if (key === 'ATT') return this.setAttenuator(v);
    const meta = this.caps.levels.find((l) => l.name === key);
    // Certains niveaux Hamlib (dont AGC sur l'IC-7300) sont annoncés avec
    // une plage 0..0 alors que le backend accepte les valeurs réelles.
    if (meta && meta.max > meta.min) v = clamp(v, meta.min, meta.max);
    const res = await this.setCmd(`L ${key} ${v}`);
    if (res.ok) {
      this.levels[key] = v;
      this._applyLevelsToRadio();
    }
    return { ok: res.ok, error: res.error, value: v };
  }

  async setClock(parts) {
    if (!this.connected) return { ok: false, error: 'CAT hors ligne.' };
    if (this.radio?.ptt) return { ok: false, busy: true, error: 'PTT actif : réglage d’horloge différé.' };
    let frames;
    try {
      frames = icomClockFrames(parts, Number(this.config?.rig?.model));
    } catch (err) {
      return { ok: false, error: err.message };
    }
    for (const frame of frames) {
      const r = await this._sendIcomRawFrame(frame);
      if (!r?.ok) return r;
    }
    return { ok: true };
  }

  async setAgc(value) {
    const ui = Number(value);
    const map = { 0: 0, 2: 1, 5: 2, 3: 3 }; // valeurs Hamlib -> valeurs CI-V
    if (!(ui in map)) return { ok: false, error: 'Valeur AGC invalide' };
    const addr = Number(this.config.rig.civAddr || 0x94).toString(16).padStart(2, '0').toUpperCase();
    const level = map[ui].toString(16).padStart(2, '0').toUpperCase();
    // Commande CI-V 0x16 0x12 (AGC). On lit jusqu'à l'acquittement FB
    // (ou FA en cas de refus) pour traverser l'écho CI-V complet.
    const frame = `0xFE:0xFE:0x${addr}:0xE0:0x16:0x12:0x${level}:0xFD`;
    // Une seule émission, sans relance : un timeout fermerait rigctld.
    const res = await this.request(`\\send_raw ICOM ${frame}`, 1, { log: true, timeout: 1800 }).catch((err) => ({
      ok: false, error: err.message, lines: [],
    }));
    const answer = (res.lines || []).join(' ').toLowerCase();
    if (res.ok && /\b0xfb\b/.test(answer)) {
      this.levels.AGC = ui;
      this.radio.agc = AGC_NAMES[ui] || this.radio.agc;
      this._applyLevelsToRadio();
      return { ok: true, value: ui };
    }
    return { ok: false, error: `AGC refusé par le poste (${answer || res.error || 'pas de réponse'})` };
  }

  async setFunc(name, on) {
    const key = String(name || '').toUpperCase();
    const v = on === true || on === 1 || on === '1' ? 1 : 0;
    const res = await this.setCmd(`U ${key} ${v}`);
    if (res.ok) {
      this.funcs[key] = v;
      this._applyFuncsToRadio();
      if ((key === 'RIT' || key === 'XIT') && !this.radio.ritOn && !this.radio.xitOn
          && !this.tempFine) {
        if (this.radio.tuneStep === 10) this.radio.tuneStep = 100;
        const freq = Number(this.frequency);
        if (!this.radio.ptt && !this.radio.locked && Number.isFinite(freq) && freq % 100 !== 0) {
          await this.setFreq(freq, { autoSideband: false });
        }
      }
    }
    return { ok: res.ok, error: res.error, value: v };
  }

  async setPtt(on) {
    if (on && this.cwTx?.active) await this.cwTx.stop('ptt').catch(() => {});
    if (on && !this.powered) return { ok: false, error: 'Poste en veille' };
    const key = on ? 1 : 0;
    const res = await this.setCmd(`T ${key}`);
    if (res.ok) {
      this.radio.ptt = !!on;
      this.radio.pttSince = on ? Date.now() : null;
      this.emit('ptt', !!on);
      if (on) this._wakeFastMeterPoll();
    }
    return { ok: res.ok, error: res.error };
  }

  _dropTempFine() {
    if (!this.tempFine) return;
    this.tempFine = false;
    if (!this.radio.ritOn && !this.radio.xitOn && this.radio.tuneStep === 10) this.radio.tuneStep = 100;
  }

  async setVfo(vfo) {
    const v = String(vfo || '').toUpperCase().replace(/^VFO/, '');
    if (!['A', 'B'].includes(v)) return { ok: false, error: 'VFO invalide' };
    const res = await this.setCmd(`V VFO${v}`);
    if (res.ok) {
      this._dropTempFine();
      this.radio.vfo = v;
      const f = await this.request('f', 1, { timeout: 3000 }).catch(() => null);
      if (f && f.ok) {
        const hz = Math.round(num(f.lines[0]));
        if (v === 'A') this.radio.freqA = hz; else this.radio.freqB = hz;
      }
    }
    return { ok: res.ok, error: res.error };
  }

  async setSplit(on) {
    const tx = this.radio.vfo === 'A' ? 'B' : 'A';
    const res = await this.setCmd(`S ${on ? 1 : 0} VFO${tx}`);
    if (res.ok) { this.radio.split = !!on; this.radio.txVfo = tx; }
    return { ok: res.ok, error: res.error };
  }

  async vfoSwap() {
    const res = await this.setCmd('\\vfo_op XCHG');
    if (!res.ok) return { ok: false, error: res.error };
    this._dropTempFine();
    const a = this.radio.freqA; this.radio.freqA = this.radio.freqB; this.radio.freqB = a;
    return { ok: true };
  }

  async vfoCopy() {
    const res = await this.setCmd('\\vfo_op CPY');
    if (res.ok) this._dropTempFine();
    return { ok: res.ok, error: res.error };
  }

  async setRit(v) {
    const x = clamp(Math.round(Number(v) || 0), -9999, 9999);
    const res = await this.setCmd(`J ${x}`);
    if (res.ok) this.radio.rit = x;
    return { ok: res.ok, error: res.error };
  }

  async setXit(v) {
    const x = clamp(Math.round(Number(v) || 0), -9999, 9999);
    const res = await this.setCmd(`Z ${x}`);
    if (res.ok) this.radio.xit = x;
    return { ok: res.ok, error: res.error };
  }

  async setTuneStep(step) {
    const s = Number(step);
    if (!TUNE_STEPS.includes(s)) return { ok: false, error: 'Pas inconnu' };
    if (s === 10 && !(this.radio.ritOn || this.radio.xitOn) && !this.tempFine) {
      return { ok: false, error: 'Pas 10 Hz indisponible sans RIT/XIT' };
    }
    // Le backend Hamlib de l'IC-7300 refuse `N` (set_ts) avec RPRT -1.
    // Le pas est donc une propriété locale de l'application : il pilote
    // uniquement les flèches, la molette et le bouton PAS.
    this.radio.tuneStep = s;
    return { ok: true, value: s, local: true };
  }

  /**
   * Écrit la trame CI-V de réveil directement sur le port série.
   * Utilisé avant le démarrage de rigctld : quand le poste est en veille,
   * rigctld peut ne pas réussir à ouvrir/négocier le CI-V.
   * Retourne true si la trame a été écrite et le délai de démarrage observé.
   */
  async writeCivWakeFrame() {
    if (IS_WINDOWS) return { ok: false, error: 'Réveil direct non disponible sur cette plateforme : utilisez la commande POWER.' };
    if (this.config?.rig?.mode === 'external') {
      return { ok: false, error: 'rigctld externe : trame directe impossible' };
    }
    const port = String(this.config?.rig?.port || '');
    if (!port.startsWith('/dev/')) {
      return { ok: false, error: 'Port série direct indisponible' };
    }
    const baud = Number(this.config?.rig?.baud) || 115200;
    let feCount = 150;
    if (baud === 57600) feCount = 75;
    else if (baud === 38400) feCount = 50;
    else if (baud === 19200) feCount = 25;
    else if (baud === 9600) feCount = 13;
    else if (baud === 4800) feCount = 7;
    try {
      await new Promise((resolve, reject) => {
        execFile('stty', ['-F', port, String(baud), 'raw', '-echo', '-ixon', '-crtscts'], (err) => err ? reject(err) : resolve());
      });
      const civ = Number(this.config?.rig?.civAddr) || 0x94;
      const frame = Buffer.alloc(feCount + 7);
      frame.fill(0xfe, 0, feCount + 2);
      frame[feCount + 2] = civ & 0xff;
      frame[feCount + 3] = 0xe0;
      frame[feCount + 4] = 0x18;
      frame[feCount + 5] = 0x01; // power ON
      frame[feCount + 6] = 0xfd;
      const fh = await fs.promises.open(port, 'w');
      try {
        await fh.write(frame);
        await sleep(1200);
        // Le CI-V endormi ignore parfois la première trame.
        await fh.write(frame);
      } finally { await fh.close(); }
      await sleep(4500);
      return { ok: true, attempts: 2, port, baud };
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  }

  async startupDirectWake() {
    const field = {
      label: 'RÉVEIL CAT', cmd: 'CI-V 18 01 (direct)',
      value: 'envoi de la trame de réveil…', ok: true, t: Date.now(),
    };
    this.boot.fields.push(field);
    this.emit('boot', { field, done: false, progress: 0.03 });
    this.pushCat({ dir: 'tx', cmd: 'CI-V direct 18 01 (réveil au démarrage)', kind: 'boot', ok: true });
    const result = await this.writeCivWakeFrame();
    field.t = Date.now();
    field.ok = !!result.ok;
    field.value = result.ok
      ? `trame CI-V envoyée (${result.port} @ ${result.baud})`
      : `trame impossible : ${result.error}`;
    this.emit('boot', { field, done: false, progress: result.ok ? 0.045 : 0.03 });
    if (result.ok) {
      this.powered = true;
      this.pushCat({ dir: 'rx', cmd: 'RÉVEIL CAT : trame directe envoyée', kind: 'boot', ok: true });
      this.emit('status', { message: 'Trame de réveil CI-V envoyée — démarrage du poste…' });
    } else {
      this.pushCat({ dir: 'tx', cmd: `Réveil direct : ${result.error}`, kind: 'boot', ok: false });
    }
    return result.ok;
  }

  async directCivWake() {
    if (IS_WINDOWS) return { ok: false, error: 'Réveil direct non disponible sur cette plateforme : utilisez la commande POWER.' };
    // Reproduit la séquence de WFWEB : rigctld est arrêté, la trame de
    // réveil est écrite directement sur le port série, puis rigctld est
    // redémarré après le démarrage du IC-7300.
    if (this.config?.rig?.mode === 'external') return { ok: false, error: 'rigctld externe : réveil direct impossible' };
    const port = String(this.config?.rig?.port || '');
    if (!port || !port.startsWith('/dev/')) return { ok: false, error: 'Port série direct indisponible' };
    const baud = Number(this.config?.rig?.baud) || 115200;
    let feCount = 150;
    if (baud === 57600) feCount = 75;
    else if (baud === 38400) feCount = 50;
    else if (baud === 19200) feCount = 25;
    else if (baud === 9600) feCount = 13;
    else if (baud === 4800) feCount = 7;
    try {
      await this.stop();
      await sleep(400);
      await new Promise((resolve, reject) => {
        execFile('stty', ['-F', port, String(baud), 'raw', '-echo', '-ixon', '-crtscts'], (err) => err ? reject(err) : resolve());
      });
      const civ = Number(this.config?.rig?.civAddr) || 0x94;
      // WFWEB : FE * n, puis FE FE, adresse CI-V, E0, 18 01, FD.
      const frame = Buffer.alloc(feCount + 7);
      frame.fill(0xfe, 0, feCount + 2);
      frame[feCount + 2] = civ & 0xff;
      frame[feCount + 3] = 0xe0;
      frame[feCount + 4] = 0x18;
      frame[feCount + 5] = 0x01;
      frame[feCount + 6] = 0xfd;
      const fh = await fs.promises.open(port, 'w');
      try {
        await fh.write(frame);
        // Second appui simulé : le CI-V endormi du IC-7300 ignore parfois
        // la première trame. On rejoue donc la même trame tout seul, sans
        // demander un second clic à l'utilisateur.
        this.emit('status', { message: 'Patientez… second appui automatique.' });
        await sleep(1200);
        await fh.write(frame);
      } finally { await fh.close(); }
      // Le IC-7300 met plusieurs secondes à démarrer son CI-V. Sans cette
      // attente, rigctld est relancé trop tôt et échoue à se connecter.
      await sleep(4500);
      this._skipStartupDirectWake = true;
      await this.start();
      // `start()` a déjà interrogé le poste : s'il ne répond pas, la trame
      // n'a pas suffi et setPower pourra rejouer un cycle complet.
      if (!this.connected) {
        return { ok: false, retry: true, error: 'Pas de réponse après la trame de réveil CI-V' };
      }
      this.powered = true;
      this.emit('status', { message: 'Poste réveillé par trame CI-V directe' });
      return { ok: true, direct: true, attempts: 2 };
    } catch (err) {
      return { ok: false, error: 'Réveil CI-V direct : ' + (err.message || err) };
    }
  }

  async setPower(on) {
    // Backend CI-V : seul set_powerstat 1 envoie FE + 18 01, attend 3,8 s
    // et rouvre le port. 0 est la veille CAT. Les valeurs 2/4 sont des
    // alias de OFF et ne réveillent jamais le poste.
    if (!on) {
      let res = { ok: false, error: 'rigctld injoignable' };
      try {
        res = await this.request('\\set_powerstat 0', 1, { log: true, timeout: 8000 });
      } catch (err) { res = { ok: false, error: err.message }; }
      if (res.ok) {
        this.powered = false;
        this.radio.ptt = false;
        this.radio.pttSince = null;
        this.emit('status', { message: 'Poste en veille (CAT OFF)' });
        return { ok: true };
      }
      return { ok: false, error: 'Le poste ne gère pas la mise en veille par CAT' };
    }

    // Comme WFWEB, on ne dépend pas de set_powerstat 1 de rigctld :
    // on écrit directement la trame CI-V de réveil, puis on relance rigctld.
    let direct = await this.directCivWake();
    if (direct.ok) return direct;
    if (direct.retry) {
      // Si le premier cycle n'a pas réveillé le poste, on rejoue tout le
      // processus (et non seulement la trame) : c'est l'équivalent exact
      // d'un second appui, sans intervention de l'utilisateur.
      this.emit('status', { message: 'Patientez… nouveau cycle de réveil automatique.' });
      await sleep(700);
      direct = await this.directCivWake();
      if (direct.ok) return direct;
    }

    // Repli Hamlib si le port direct n'est pas disponible (rigctld externe).
    let last = { ok: false, error: direct.error || 'Réveil CAT échoué' };
    for (let attempt = 1; attempt <= 3; attempt++) {
      this.pushCat({ dir: 'tx', cmd: `\\set_powerstat 1 (repli ${attempt}/3)`, kind: 'raw', ok: true });
      try {
        const res = await this.request('\\set_powerstat 1', 1, { log: true, timeout: 12000 });
        if (res.ok) {
          this.powered = true;
          this.emit('status', { message: 'Poste sous tension' });
          return { ok: true, attempts: attempt };
        }
        last = res;
      } catch (err) {
        last = { ok: false, error: err.message };
      }
      if (attempt < 3) await sleep(1500);
    }
    return { ok: false, error: last.error || direct.error || 'Réveil CAT impossible' };
  }

  async setBand(name, opts = {}) {
    const b = BAND_PLAN.find((x) => x.name === String(name));
    if (!b) return { ok: false, error: 'Bande inconnue' };
    return this.setFreq(b.start, { autoSideband: opts.autoSideband !== false });
  }

  async cycleBand(dir, opts = {}) {
    const idx = BAND_PLAN.findIndex((b) => b.name === bandFor(this.frequency).name);
    const next = (Math.max(0, idx) + (dir >= 0 ? 1 : -1) + BAND_PLAN.length) % BAND_PLAN.length;
    return this.setBand(BAND_PLAN[next].name, opts);
  }

  startTune() {
    return this.setFunc('TUNER', 1).then((res) => {
      this.radio.tuning = false;
      return res.ok ? { ok: true, message: 'ATU activé (le réglage se lance depuis le poste)' } : res;
    });
  }

  storeMemory(index, payload = {}) {
    const i = clamp(Math.trunc(Number(index)) - 1, 0, this.memories.length - 1);
    if (Number.isNaN(i)) return { ok: false, error: 'Mémoire invalide' };
    this.memories[i] = {
      name: payload.name || `M${i + 1}`,
      freq: this.frequency,
      mode: this.radio.mode,
      filter: this.radio.filter,
      width: this.radio.width,
      tone: payload.tone || 'voice',
      tuner: typeof this.radio.tuner === 'boolean' ? this.radio.tuner : null,
    };
    this.emit('memories', this.memories);
    return { ok: true, memories: this.memories };
  }

  async recallMemory(index) {
    const m = this.memories[Number(index) - 1];
    if (!m || !m.freq) return { ok: false, error: 'Mémoire vide' };
    if (m.mode) {
      const mode = await this.setMode(m.mode, m.width);
      if (!mode.ok) return mode;
    }
    const freq = await this.setFreq(m.freq, { autoSideband: false });
    if (!freq.ok) return freq;
    if (m.filter) {
      const filter = await this.setFilter(m.filter);
      if (!filter.ok) return filter;
    }
    if (typeof m.tuner === 'boolean') {
      const tuner = await this.setFunc('TUNER', m.tuner);
      if (!tuner.ok) return tuner;
    }
    this.emit('status', { message: `Mémoire ${index} : ${m.name}` });
    return { ok: true };
  }

  async setScope(opts = {}) {
    const s = this.scope;
    let radio = false;
    if (opts.span !== undefined) { s.span = clamp(Number(opts.span) || 50000, 2000, 1_000_000); radio = true; }
    if (opts.speed !== undefined) { s.speed = String(opts.speed); radio = true; }
    if (opts.avg !== undefined) s.avg = clamp(Number(opts.avg) || 0, 0, 8);
    if (opts.ref !== undefined) { s.ref = clamp(Number(opts.ref) || 0, -30, 20); radio = true; }
    if (opts.mode !== undefined) {
      s.modeSetting = String(opts.mode).toUpperCase() === 'CENTER' ? 'CENTER' : 'FIX';
      radio = true;
    }
    if (opts.hold !== undefined) { s.hold = Boolean(opts.hold); radio = true; }
    if (opts.displayMode !== undefined) s.displayMode = String(opts.displayMode).toUpperCase() === 'BRUT' ? 'BRUT' : 'FLUID';
    if (opts.spectrum3d !== undefined) s.spectrum3d = opts.spectrum3d === true;
    if (opts.palette !== undefined) s.palette = String(opts.palette);
    if (opts.peak !== undefined) s.peak = Boolean(opts.peak);
    if (opts.waterfallSpeed !== undefined) s.waterfallSpeed = clamp(Math.trunc(Number(opts.waterfallSpeed) || 6), 1, 8);
    if (opts.waterfallAvg !== undefined) s.waterfallAvg = [0, 2, 4, 8].includes(Number(opts.waterfallAvg)) ? Number(opts.waterfallAvg) : 4;
    if (radio) await this._applyScopeSettings();
    return { ok: true };
  }

  setMeterMode(mode) {
    const m = String(mode || 'S').toUpperCase();
    this.radio.meterMode = ['S', 'PO', 'SWR', 'ALC', 'COMP'].includes(m) ? m : 'S';
    return { ok: true };
  }

  async raw(line) {
    const text = String(line || '').trim();
    if (!text) return { ok: false, error: 'Commande vide' };
    if (/^\\(dump_state|dump_caps|dump_conf)/i.test(text) || /^stream_/i.test(text)) {
      return { ok: false, error: 'Commande multi-lignes non gérée par la console. Utilisez rigctl en ligne de commande.' };
    }
    const parts = text.split(/\s+/);
    const cmd = parts[0];
    // On ne peut pas connaître à l'avance le nombre de lignes de certaines
    // commandes longues ; on gère les cas usuels.
    const multi = ['m', 's', 'k', 'x'].includes(cmd) ? 2 : 1;
    const res = await this.request(text, multi, { log: true, timeout: 6000 });
    return {
      ok: res.ok,
      result: res.ok ? res.lines.join('\n') : (res.error || 'erreur'),
    };
  }

  async command(action, payload = {}) {
    switch (action) {
      case 'tune': return this.tune(payload.delta ?? payload.value, { autoSideband: payload.autoSideband !== false });
      case 'setFreq': return this.setFreq(payload.value ?? payload.freq, {
        autoSideband: payload.autoSideband !== false,
        allowFine: payload.allowFine === true,
      });
      case 'setMode': return this.setMode(payload.value ?? payload.mode, payload.width);
      case 'setFilter': return this.setFilter(payload.value ?? payload.filter);
      case 'setWidth': return this.setWidth(payload.value ?? payload.width);
      case 'setVfo': return this.setVfo(payload.value ?? payload.vfo);
      case 'vfoSwap': return this.vfoSwap();
      case 'vfoCopy': return this.vfoCopy();
      case 'setSplit': return this.setSplit(payload.value);
      case 'setRit': return this.setRit(payload.value);
      case 'setXit': return this.setXit(payload.value);
      case 'setLevel': return this.setLevel(payload.name, payload.value);
      case 'setAgc': return this.setAgc(payload.value);
      case 'setClock': return this.setClock(payload);
      case 'cwSend': return this.cwTx.send(payload.text, payload.wpm);
      case 'cwStop': return this.cwTx.stop(payload.reason || 'stopped');
      case 'setFunc': return this.setFunc(payload.name, payload.value);
      case 'setPtt': return this.setPtt(payload.value ?? payload.on);
      case 'setTuneStep': return this.setTuneStep(payload.value ?? payload.step);
      case 'band': return this.setBand(payload.value ?? payload.band, { autoSideband: payload.autoSideband !== false });
      case 'cycleBand': return this.cycleBand(payload.value ?? 1, { autoSideband: payload.autoSideband !== false });
      case 'setScope': return this.setScope(payload);
      case 'meterMode': return this.setMeterMode(payload.value);
      case 'power': return this.setPower(payload.value);
      case 'lock': return this.setFunc('LOCK', payload.value);
      case 'tuneStart': return this.startTune();
      case 'storeMemory': return this.storeMemory(payload.index, payload);
      case 'recallMemory': return this.recallMemory(payload.index);
      case 'raw': return this.raw(payload.value ?? payload.line);
      case 'clearRit': { await this.setRit(0); return this.setFunc('RIT', 0); }
      case 'clearXit': { await this.setXit(0); return this.setFunc('XIT', 0); }
      default: return { ok: false, error: `Action inconnue : ${action}` };
    }
  }
}

module.exports = { HamlibRig, RigctldClient, defaultRadio };
