'use strict';

/**
 * Pont serveur vers Mercury 1.9.27 (HERMES / Rhizomatica).
 *
 * Mercury est lancé comme moteur local, avec :
 *   - l'audio PulseAudio du CODEC USB ;
 *   - le PTT Hamlib via rigctld (modèle NET rigctl), partagé avec ShackCore.
 *
 * Le TNC Mercury est piloté par ses deux sockets TCP : contrôle et données.
 * Aucune dépendance Qt n'est nécessaire.
 */

const { spawn, execFile } = require('child_process');
const fs = require('fs');
const net = require('net');
const path = require('path');

const ANSI = /\x1b\[[0-9;]*m/g;

function cleanLine(value) {
  return String(value || '').replace(ANSI, '').trim();
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class MercuryBridge {
  constructor(options = {}) {
    this.root = options.root;
    this.log = options.log || console.log;
    this.getConfig = options.getConfig || (() => ({}));
    this.getRigctldPort = options.getRigctldPort || null;
    this.binary = options.binary
      || process.env.MERCURY_BIN
      || path.join(this.root, 'vendor', 'mercury', 'mercury');
    this.controlPort = Number(options.controlPort || process.env.MERCURY_TCP_PORT || 8310);
    this.dataPort = this.controlPort + 1;
    this.broadcastPort = Number(process.env.MERCURY_BROADCAST_PORT || 8110);
    this.proc = null;
    this.control = null;
    this.data = null;
    this.controlBuffer = '';
    this.dataBuffer = '';
    this.dataFlush = null;
    this.running = false;
    this.starting = false;
    this.engineLog = [];
    this.messages = [];
    this.error = '';
    this.startedAt = 0;
    this.listenEnabled = false;
    this.connected = false;
    this.peer = '';
    this.negotiatedBw = '';
    this.requestedBw = '2300';
    this.mycall = '';
    this.ptt = false;
    this.buffer = 0;
    this.bitrate = 0;
    this.sn = null;
    this.lastResponse = '';
    this.lastErrorLine = '';
    this.engineFailed = false;
    this.stopping = false;
  }

  status() {
    return {
      running: this.running,
      starting: this.starting,
      connected: this.connected,
      listening: this.listenEnabled,
      peer: this.peer,
      bandwidth: this.requestedBw || this.negotiatedBw,
      negotiatedBw: this.negotiatedBw,
      mycall: this.mycall,
      ptt: this.ptt,
      buffer: this.buffer,
      bitrate: this.bitrate,
      sn: this.sn,
      error: this.error,
      lastErrorLine: this.lastErrorLine,
      startedAt: this.startedAt,
      controlPort: this.controlPort,
      dataPort: this.dataPort,
      broadcastPort: this.broadcastPort,
      binary: this.binary,
      version: '1.9.27',
      log: this.engineLog.slice(-40),
      messages: this.messages.slice(-200),
    };
  }

  appendLog(text) {
    const line = cleanLine(text);
    if (!line) return;
    this.engineLog.push(line);
    if (/\[ERR\]|failed|error/i.test(line)) this.lastErrorLine = line;
    if (this.engineLog.length > 240) this.engineLog.splice(0, this.engineLog.length - 240);
  }

  addMessage(direction, text) {
    const clean = String(text || '').replace(/\r/g, '').trim();
    if (!clean) return;
    this.messages.push({
      dir: direction,
      text: clean,
      at: new Date().toISOString(),
    });
    if (this.messages.length > 220) this.messages.splice(0, this.messages.length - 220);
  }

  async pulseDevice(kind) {
    return new Promise((resolve) => {
      execFile('pactl', ['list', 'short', kind], { timeout: 3000 }, (err, stdout) => {
        if (err) return resolve('');
        const lines = String(stdout || '').split('\n');
        const matches = lines.filter((line) => /codec|usb audio|pcm290/i.test(line))
          .filter((line) => !/\.monitor\b/i.test(line));
        if (kind === 'sources') {
          const analog = matches.filter((line) => /\banalog/i.test(line)
            && !/iec958|spdif|\bdigital\b/i.test(line));
          const match = analog[0];
          if (!match) return resolve('');
          return resolve(match.trim().split(/\s+/)[1] || '');
        }
        const match = matches.find((line) => /iec958|analog|analogue/i.test(line)) || matches[0];
        if (!match) return resolve('');
        const parts = match.trim().split(/\s+/);
        resolve(parts[1] || '');
      });
    });
  }

  async waitForPort(port, timeoutMs = 12000) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (this.engineFailed || (this.proc && this.proc.exitCode !== null)) return false;
      const ok = await new Promise((resolve) => {
        const socket = net.createConnection({ host: '127.0.0.1', port });
        let done = false;
        const finish = (value) => {
          if (done) return;
          done = true;
          try { socket.destroy(); } catch (_) {}
          resolve(value);
        };
        socket.once('connect', () => finish(true));
        socket.once('error', () => finish(false));
        setTimeout(() => finish(false), 700);
      });
      if (ok) return true;
      if (this.engineFailed || (this.proc && this.proc.exitCode !== null)) return false;
      await sleep(180);
    }
    return false;
  }

  connectControl() {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: '127.0.0.1', port: this.controlPort });
      let settled = false;
      const fail = (err) => {
        if (settled) return;
        settled = true;
        try { socket.destroy(); } catch (_) {}
        reject(err);
      };
      socket.setEncoding('utf8');
      socket.once('connect', () => {
        if (settled) return;
        settled = true;
        this.control = socket;
        socket.on('data', (chunk) => this.onControlData(chunk));
        socket.on('error', (err) => this.appendLog('[TNC] ' + err.message));
        socket.on('close', () => {
          if (this.control === socket) this.control = null;
          if (!this.stopping) this.appendLog('[TNC] socket contrôle fermé');
        });
        resolve();
      });
      socket.once('error', fail);
    });
  }

  connectData() {
    return new Promise((resolve, reject) => {
      const socket = net.createConnection({ host: '127.0.0.1', port: this.dataPort });
      let settled = false;
      const fail = (err) => {
        if (settled) return;
        settled = true;
        try { socket.destroy(); } catch (_) {}
        reject(err);
      };
      socket.once('connect', () => {
        if (settled) return;
        settled = true;
        this.data = socket;
        socket.on('data', (chunk) => this.onData(chunk));
        socket.on('error', (err) => this.appendLog('[DATA] ' + err.message));
        socket.on('close', () => {
          if (this.data === socket) this.data = null;
        });
        resolve();
      });
      socket.once('error', fail);
    });
  }

  sendControl(command) {
    if (!this.control || !this.control.writable) return false;
    this.control.write(String(command).replace(/[\r\n]+/g, ' ').trim() + '\r');
    this.appendLog('> ' + command);
    return true;
  }

  onControlData(chunk) {
    this.controlBuffer += chunk;
    const parts = this.controlBuffer.split(/\r\n|\r|\n/);
    this.controlBuffer = parts.pop() || '';
    for (const raw of parts) this.onControlLine(cleanLine(raw));
  }

  onControlLine(line) {
    if (!line) return;
    this.appendLog('< ' + line);
    const upper = line.toUpperCase();
    if (upper === 'OK' || upper === 'WRONG') {
      this.lastResponse = line;
      if (upper === 'WRONG') this.error = 'Mercury a refusé la commande.';
      return;
    }
    if (upper.startsWith('CONNECTED ')) {
      const parts = line.split(/\s+/);
      this.connected = true;
      this.peer = parts[2] || parts[1] || '';
      this.negotiatedBw = parts[3] || this.negotiatedBw;
      this.error = '';
      this.addMessage('sys', `Connecté à ${this.peer}${this.negotiatedBw ? ' · ' + this.negotiatedBw + ' Hz' : ''}`);
      return;
    }
    if (upper === 'DISCONNECTED') {
      this.connected = false;
      this.peer = '';
      this.ptt = false;
      this.addMessage('sys', 'Session terminée.');
      return;
    }
    if (upper === 'PENDING') { this.lastResponse = 'PENDING'; return; }
    if (upper === 'CANCELPENDING') { this.lastResponse = 'CANCELPENDING'; return; }
    if (upper.startsWith('REGISTERED ')) { this.mycall = line.slice(11).trim(); return; }
    if (upper.startsWith('PTT ON')) { this.ptt = true; return; }
    if (upper.startsWith('PTT OFF')) { this.ptt = false; return; }
    if (upper.startsWith('BUFFER ')) { this.buffer = Number(line.slice(7)) || 0; return; }
    if (upper.startsWith('BITRATE ')) { this.bitrate = Number(line.slice(8)) || 0; return; }
    if (upper === 'SN' || upper.startsWith('SN ')) {
      const value = line.slice(2).trim();
      this.sn = value || null;
      return;
    }
    if (upper === 'IAMALIVE') return;
    if (upper.startsWith('CQFRAME')) {
      this.addMessage('sys', 'CQ Mercury émis.');
      return;
    }
  }

  onData(chunk) {
    this.dataBuffer += chunk.toString('utf8');
    const parts = this.dataBuffer.split(/\r\n|\r|\n/);
    this.dataBuffer = parts.pop() || '';
    for (const part of parts) {
      if (part.trim()) this.addMessage('rx', part);
    }
    // Certains clients Mercury n'ajoutent pas de fin de ligne : ne pas perdre
    // le dernier fragment.
    if (this.dataBuffer.length > 0) {
      clearTimeout(this.dataFlush);
      this.dataFlush = setTimeout(() => {
        const pending = this.dataBuffer;
        this.dataBuffer = '';
        if (pending.trim()) this.addMessage('rx', pending);
      }, 700);
    }
  }

  buildArgs(source, sink) {
    const cfg = this.getConfig() || {};
    const callsign = String(cfg.station?.callsign || '').trim().toUpperCase();
    const rigPort = Number(this.getRigctldPort?.() || cfg.rig?.tcpPort || 4533);
    const args = [
      '-x', 'pulse',
      '-P', 'hamlib',
      '-R', '2',
      '-A', `127.0.0.1:${rigPort}`,
      '-p', String(this.controlPort),
      '-b', String(this.broadcastPort),
      '-m', '1',
      '-v',
    ];
    if (source) args.push('-i', source);
    if (sink) args.push('-o', sink);
    if (process.env.MERCURY_AUDIO_SYSTEM) {
      const index = args.indexOf('-x');
      args[index + 1] = process.env.MERCURY_AUDIO_SYSTEM;
    }
    return args;
  }

  async start() {
    if (this.running || this.starting) return this.status();
    const cfg = this.getConfig() || {};
    const callsign = String(cfg.station?.callsign || '').trim().toUpperCase();
    if (!callsign) throw new Error('Indicatif absent : configurez la station avant Mercury.');
    if (!fs.existsSync(this.binary)) throw new Error('Mercury 1.9.27 introuvable : ' + this.binary);
    this.starting = true;
    this.error = '';
    this.lastErrorLine = '';
    this.engineFailed = false;
    this.stopping = false;
    this.messages = [];
    this.engineLog = [];
    this.requestedBw = '2300';
    this.negotiatedBw = '';
    try {
      const source = await this.pulseDevice('sources');
      const sink = await this.pulseDevice('sinks');
      if (!source) {
        throw new Error('Entrée RX codec USB analogique indisponible. Corrigez le profil PCM2901 (sortie IEC958 + entrée analogique).');
      }
      this.appendLog(`Audio Pulse : RX=${source} TX=${sink || 'défaut'}`);
      const args = this.buildArgs(source, sink);
      this.appendLog('Démarrage : ' + this.binary + ' ' + args.join(' '));
      const proc = spawn(this.binary, args, {
        cwd: path.dirname(this.binary),
        env: { ...process.env, MERCURY_HEADLESS: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      this.proc = proc;
      const capture = (chunk) => {
        for (const line of String(chunk || '').split(/\r?\n/)) {
          if (!line.trim()) continue;
          this.appendLog(line);
          if (/Radio init failed|engine init failed|Mercury engine init failed/i.test(line)) {
            this.engineFailed = true;
          }
        }
      };
      proc.stdout.on('data', capture);
      proc.stderr.on('data', capture);
      proc.on('exit', (code, signal) => {
        this.appendLog(`[moteur] arrêt (${code ?? signal ?? '?'})`);
        this.running = false;
        this.starting = false;
        this.connected = false;
        this.ptt = false;
        if (this.proc === proc) this.proc = null;
        if (!this.stopping && code !== 0) this.error = 'Le moteur Mercury s’est arrêté. Consultez le journal.' + (this.lastErrorLine ? ` — ${this.lastErrorLine}` : '');
      });
      const ready = await this.waitForPort(this.controlPort, 15000);
      if (!ready) {
        const detail = this.lastErrorLine ? ` — ${this.lastErrorLine.replace(/^.*?\[ERR\]\s*/, '')}` : '';
        throw new Error('Le moteur Mercury n’a pas démarré.' + detail);
      }
      await this.connectControl();
      await this.connectData();
      this.running = true;
      this.startedAt = Date.now();
      this.sendControl(`MYCALL ${callsign}`);
      this.sendControl(`BW${this.requestedBw}`);
      this.sendControl('LISTEN ON');
      this.listenEnabled = true;
      this.mycall = callsign;
      this.addMessage('sys', 'Mercury 1.9.27 prêt · USB · BW2300');
      this.starting = false;
      return this.status();
    } catch (err) {
      this.error = err.message;
      await this.stop();
      throw new Error(this.error);
    } finally {
      this.starting = false;
    }
  }

  async stop() {
    this.stopping = true;
    clearTimeout(this.dataFlush);
    if (this.control) {
      try { this.control.write('ABORT\r'); } catch (_) {}
    }
    for (const socket of [this.control, this.data]) {
      if (!socket) continue;
      try { socket.destroy(); } catch (_) {}
    }
    this.control = null;
    this.data = null;
    if (this.proc) {
      const proc = this.proc;
      try { proc.kill('SIGTERM'); } catch (_) {}
      await sleep(500);
      if (!proc.killed) {
        try { proc.kill('SIGKILL'); } catch (_) {}
      }
      this.proc = null;
    }
    this.running = false;
    this.starting = false;
    this.connected = false;
    this.listenEnabled = false;
    this.ptt = false;
    this.peer = '';
    this.buffer = 0;
    this.stopping = false;
    return this.status();
  }

  async connect(remote) {
    const call = String(remote || '').trim().toUpperCase();
    if (!this.running) throw new Error('Démarrez Mercury avant de vous connecter.');
    if (!/^[A-Z0-9-]{2,15}$/.test(call)) throw new Error('Indicatif distant invalide.');
    if (!this.sendControl(`CONNECT ${this.mycall} ${call}`)) throw new Error('TNC Mercury non connecté.');
    this.peer = call;
    this.addMessage('sys', `Appel de ${call}…`);
    return this.status();
  }

  async disconnect() {
    if (!this.running) return this.status();
    this.sendControl('DISCONNECT');
    return this.status();
  }

  async listen(on) {
    if (!this.running) throw new Error('Démarrez Mercury avant d’activer l’écoute.');
    this.sendControl(on ? 'LISTEN ON' : 'LISTEN OFF');
    this.listenEnabled = !!on;
    return this.status();
  }

  async cq() {
    if (!this.running) throw new Error('Démarrez Mercury avant d’émettre un CQ.');
    this.sendControl(`CQFRAME ${this.mycall} ${this.requestedBw || '2300'}`);
    return this.status();
  }

  async send(text) {
    const payload = String(text || '').replace(/\r/g, '').trim();
    if (!payload) throw new Error('Message vide.');
    if (!this.running) throw new Error('Mercury n’est pas démarré.');
    if (!this.connected) throw new Error('Aucune session ARQ active.');
    if (!this.data || !this.data.writable) throw new Error('Socket de données Mercury indisponible.');
    this.data.write(payload + '\r\n', 'utf8');
    this.addMessage('tx', payload);
    return this.status();
  }

  async bandwidth(value) {
    const bw = String(value || '').trim();
    if (!['500', '2300', '2750'].includes(bw)) throw new Error('Largeur Mercury invalide.');
    if (!this.running) throw new Error('Mercury n’est pas démarré.');
    this.sendControl(`BW${bw}`);
    this.requestedBw = bw;
    return this.status();
  }

  clearMessages() {
    this.messages = [];
    return this.status();
  }
}

module.exports = { MercuryBridge };
