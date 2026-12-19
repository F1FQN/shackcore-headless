'use strict';

/**
 * Pont audio serveur ↔ navigateur distant.
 *
 * Le serveur capture le CODEC USB via PulseAudio/PipeWire (`parec`) et
 * diffuse des trames PCM 48 kHz mono Int16 aux navigateurs distants.
 * Le micro du navigateur distant est renvoyé vers le CODEC USB (`pacat`).
 * Aucun flux audio n'est écrit sur les haut-parleurs du serveur.
 */

const crypto = require('crypto');
const { execFile, spawn } = require('child_process');

const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const SAMPLE_RATE = 48000;

function frame(payload, opcode = 0x2) {
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x80 | opcode, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x80 | opcode;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  return Buffer.concat([header, payload]);
}

class AudioBridge {
  constructor(options = {}) {
    this.log = options.log || console.log;
    this.clients = new Set();
    this.rxListeners = new Set();
    this.rx = null;
    this.tx = null;
    this.source = 'default';
    this.sink = 'default';
    this.rxStarting = false;
    this.txStarting = false;
    this.inputError = '';
    this.profile = '';
    this.closed = false;
  }

  pulseDevice(kind) {
    return new Promise((resolve) => {
      execFile('pactl', ['list', 'short', kind], { timeout: 3000 }, (err, stdout) => {
        if (err) return resolve(kind === 'sinks' ? 'default' : '');
        const lines = String(stdout || '').split('\n');
        const matches = lines.filter((line) => /pcm290\d|usb audio|codec/i.test(line))
          .filter((line) => !/\.monitor\b/i.test(line));
        if (kind === 'sinks') {
          const sink = matches.find((line) => /iec958|analog|analogue/i.test(line)) || matches[0];
          return resolve(sink ? (sink.trim().split(/\s+/)[1] || 'default') : 'default');
        }
        // L'entrée RX doit être analogique : IEC958/S/PDIF et les monitors
        // sont des sorties numériques, jamais le retour du CODEC USB.
        const analog = matches.filter((line) => /\banalog/i.test(line)
          && !/iec958|spdif|\bdigital\b|\.monitor\b/i.test(line));
        const candidate = analog[0] || matches.find((line) => !/iec958|spdif|\bdigital\b/i.test(line));
        if (!candidate) return resolve('');
        const id = candidate.trim().split(/\s+/)[1] || '';
        resolve(id);
      });
    });
  }

  async ensureCodecProfile() {
    return new Promise((resolve) => {
      execFile('pactl', ['list', 'cards'], { timeout: 4000 }, async (err, stdout) => {
        if (err) return resolve({ changed: false, profile: '' });
        const text = String(stdout || '');
        const sections = text.split(/\n(?=(?:Card|Carte)\s*#)/);
        for (const section of sections) {
          if (!/pcm290\d|usb audio codec|burr-brown/i.test(section)) continue;
          const nameMatch = section.match(/^\s*(?:Name|Nom)\s*:\s*(\S+)/m);
          if (!nameMatch) continue;
          const activeMatch = section.match(/(?:Active Profile|Profil actif)\s*:\s*(\S+)/i);
          const active = activeMatch ? activeMatch[1] : '';
          if (/input:analog-stereo/.test(active)) {
            this.profile = active;
            return resolve({ changed: false, profile: active, card: nameMatch[1] });
          }
          const profiles = [...section.matchAll(/^\s*(output:[^\s:+]+(?:\+input:[^\s:+]+)?)\s*:/gm)]
            .map((m) => m[1]);
          const has = (p) => profiles.includes(p);
          const preferred = [
            'output:iec958-stereo+input:analog-stereo',
            'output:analog-stereo+input:analog-stereo',
            'input:analog-stereo',
          ].find(has);
          if (!preferred) return resolve({ changed: false, profile: active, card: nameMatch[1], error: 'profil analogique indisponible' });
          execFile('pactl', ['set-card-profile', nameMatch[1], preferred], { timeout: 4000 }, (setErr) => {
            if (setErr) {
              this.log(`[audio] profil codec USB non modifié : ${setErr.message}`);
              return resolve({ changed: false, profile: active, card: nameMatch[1], error: setErr.message });
            }
            this.profile = preferred;
            this.log(`[audio] profil codec USB corrigé : ${preferred}`);
            resolve({ changed: true, profile: preferred, card: nameMatch[1] });
          });
          return;
        }
        resolve({ changed: false, profile: '' });
      });
    });
  }

  audioStatus() {
    return {
      source: this.source,
      sink: this.sink,
      inputError: this.inputError,
      profile: this.profile,
    };
  }

  async readiness() {
    if (this.closed) return { ready: false, error: 'closed' };
    if (typeof this.pulseDevice !== 'function') return { ready: false, error: 'unsupported' };
    const source = await this.pulseDevice('sources');
    if (!source) return { ready: false, error: 'audio_input_unavailable' };
    const sink = await this.pulseDevice('sinks');
    this.source = source;
    this.sink = sink;
    return { ready: true, source, sink };
  }

  async startRx() {
    if (this.rx || this.rxStarting || this.closed
        || (!this.clients.size && !this.rxListeners.size)) return;
    this.rxStarting = true;
    const profileResult = await this.ensureCodecProfile();
    if (profileResult && profileResult.profile) this.profile = profileResult.profile;
    if (profileResult?.changed) await new Promise((r) => setTimeout(r, 250));
    this.source = await this.pulseDevice('sources');
    if (!this.source) {
      this.inputError = 'Entrée RX codec USB analogique indisponible. Vérifiez le profil PCM2901 (sortie IEC958 + entrée analogique).';
      this.log('[audio] ERREUR : ' + this.inputError);
      this.rxStarting = false;
      return;
    }
    if ((!this.clients.size && !this.rxListeners.size) || this.closed) { this.rxStarting = false; return; }
    this.inputError = '';
    this.log(`[audio] capture RX sur ${this.source}`);
    const proc = spawn('parec', [
      '--format=s16le', `--rate=${SAMPLE_RATE}`, '--channels=1',
      '--latency-msec=40', `--device=${this.source}`,
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    this.rx = proc;
    this.rxStarting = false;
    proc.stdout.on('data', (chunk) => {
      for (const listener of this.rxListeners) {
        try { listener(chunk); } catch (err) { this.log(`[audio] tap: ${err.message}`); }
      }
      this.broadcast(chunk);
    });
    proc.stderr.on('data', (chunk) => {
      const text = String(chunk || '').trim();
      if (text) this.log(`[audio] parec: ${text.slice(0, 160)}`);
    });
    proc.on('exit', (code) => {
      if (this.rx === proc) this.rx = null;
      if ((this.clients.size || this.rxListeners.size) && !this.closed) setTimeout(() => this.startRx(), 1000);
      if (code) this.log(`[audio] parec arrêté (${code})`);
    });
  }

  addPcmListener(listener) {
    if (typeof listener !== 'function') return () => {};
    this.rxListeners.add(listener);
    this.startRx();
    return () => this.removePcmListener(listener);
  }

  removePcmListener(listener) {
    this.rxListeners.delete(listener);
    this.stopRxIfIdle();
  }

  stopRxIfIdle() {
    if (this.clients.size || this.rxListeners.size) return;
    if (this.rx) {
      try { this.rx.kill('SIGTERM'); } catch (_) {}
      this.rx = null;
    }
  }

  async startTx() {
    if (this.tx || this.txStarting || this.closed) return;
    this.txStarting = true;
    this.sink = await this.pulseDevice('sinks');
    if (this.closed) { this.txStarting = false; return; }
    this.log(`[audio] lecture TX sur ${this.sink}`);
    const proc = spawn('pacat', [
      '--playback', '--format=s16le', `--rate=${SAMPLE_RATE}`, '--channels=1',
      '--latency-msec=40', `--device=${this.sink}`,
    ], { stdio: ['pipe', 'ignore', 'pipe'] });
    this.tx = proc;
    this.txStarting = false;
    proc.stderr.on('data', (chunk) => {
      const text = String(chunk || '').trim();
      if (text) this.log(`[audio] pacat: ${text.slice(0, 160)}`);
    });
    proc.on('exit', (code) => {
      if (this.tx === proc) this.tx = null;
      if (code) this.log(`[audio] pacat arrêté (${code})`);
    });
  }

  broadcast(chunk) {
    for (const client of this.clients) {
      try { client.socket.write(frame(chunk)); } catch (_) {}
    }
  }

  handleUpgrade(req, socket, auth = {}) {
    if (this.closed || req.url.split('?')[0] !== '/ws/audio') {
      socket.destroy();
      return false;
    }
    const key = req.headers['sec-websocket-key'];
    if (!key) { socket.destroy(); return false; }
    const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
    socket.write([
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '', '',
    ].join('\r\n'));
    const client = {
      socket, buffer: Buffer.alloc(0), closed: false,
      role: auth.role || 'guest', sessionId: auth.sessionId || '',
    };
    this.clients.add(client);
    this.log(`[audio] client distant connecté (${this.clients.size})`);
    socket.on('data', (data) => this.receive(client, data));
    socket.on('error', () => this.drop(client));
    socket.on('close', () => this.drop(client));
    this.startRx();
    return true;
  }

  receive(client, data) {
    client.buffer = Buffer.concat([client.buffer, data]);
    while (client.buffer.length >= 2) {
      const first = client.buffer[0];
      const second = client.buffer[1];
      const masked = (second & 0x80) !== 0;
      let length = second & 0x7f;
      let offset = 2;
      if (length === 126) {
        if (client.buffer.length < 4) return;
        length = client.buffer.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (client.buffer.length < 10) return;
        length = Number(client.buffer.readBigUInt64BE(2));
        offset = 10;
      }
      const maskOffset = offset;
      if (masked) offset += 4;
      if (client.buffer.length < offset + length) return;
      let payload = client.buffer.subarray(offset, offset + length);
      if (masked) {
        const mask = client.buffer.subarray(maskOffset, maskOffset + 4);
        const copy = Buffer.from(payload);
        for (let i = 0; i < copy.length; i++) copy[i] ^= mask[i % 4];
        payload = copy;
      }
      client.buffer = client.buffer.subarray(offset + length);
      const opcode = first & 0x0f;
      if (opcode === 0x8) { this.drop(client); return; }
      if (opcode === 0x9) { try { client.socket.write(frame(payload, 0xA)); } catch (_) {} continue; }
      if (opcode !== 0x2 || !payload.length) continue;
      // Un auditeur SWL ne peut jamais alimenter la voie TX du CODEC.
      if (client.role === 'guest') continue;
      if (!this.tx) this.startTx();
      if (this.tx?.stdin?.writable) {
        try { this.tx.stdin.write(payload); } catch (_) {}
      }
    }
  }

  dropBySession(sessionId) {
    if (!sessionId) return;
    for (const client of [...this.clients]) {
      if (client.sessionId === sessionId) this.drop(client);
    }
  }

  drop(client) {
    if (client.closed) return;
    client.closed = true;
    this.clients.delete(client);
    try { client.socket.destroy(); } catch (_) {}
    this.log(`[audio] client distant déconnecté (${this.clients.size})`);
    if (!this.clients.size) this.stop();
  }

  stop() {
    if (this.rx) {
      try { this.rx.kill('SIGTERM'); } catch (_) {}
      this.rx = null;
    }
    if (this.tx) {
      try { this.tx.stdin.end(); } catch (_) {}
      try { this.tx.kill('SIGTERM'); } catch (_) {}
      this.tx = null;
    }
  }

  close() {
    this.closed = true;
    for (const client of [...this.clients]) this.drop(client);
    this.stop();
  }
}

module.exports = { AudioBridge, SAMPLE_RATE };
