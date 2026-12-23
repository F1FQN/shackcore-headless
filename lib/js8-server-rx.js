'use strict';

/**
 * Réception JS8 côté serveur :
 * PCM 48 kHz du CODEC -> décimation 12 kHz -> tampon de 30 s -> Worker
 * WASM JS8Call/WFWEB -> messages. Tous les sous-modes (Normal, Fast,
 * JS8 40, Slow, JS8 60) sont détectés simultanément.
 */

const path = require('path');
const { Worker } = require('worker_threads');
const { StreamDecimator } = require('./decimator');

const RATE = 12000;
const SUBMODES = [
  { id: 0, period: 15 },
  { id: 1, period: 10 },
  { id: 2, period: 6 },
  { id: 4, period: 30 },
  { id: 8, period: 4 },
];
const MAX_PERIOD = 30;
const BUFFER_SAMPLES = RATE * MAX_PERIOD;

class Js8ServerRx {
  constructor({ audioBridge, inbox = null, log = console.log } = {}) {
    this.audioBridge = audioBridge;
    this.inbox = inbox;
    this.log = log;
    this.worker = null;
    this.listener = null;
    this.timer = null;
    this.decimator = null;
    this.running = false;
    this.ready = false;
    this.busy = false;
    this.buffer = new Float32Array(BUFFER_SAMPLES);
    this.pos = 0;
    this.filled = 0;
    this.lastSlot = {};
    this.seq = 0;
    this.messages = [];
    this.pendingInbox = new Map();
    this.error = '';
    this.nextId = 1;
  }

  status() {
    return {
      running: this.running,
      busy: this.busy,
      ready: this.ready,
      submodes: SUBMODES.map((m) => m.id),
      filled: +(this.filled / RATE).toFixed(1),
      seq: this.seq,
      messages: this.messages,
      error: this.error,
      inputError: this.audioBridge?.audioStatus?.().inputError || '',
    };
  }

  start() {
    if (this.running) return this.status();
    this.running = true;
    this.ready = false;
    this.error = '';
    this.messages = [];
    this.worker = new Worker(path.join(__dirname, 'js8-rx', 'worker.js'));
    this.worker.on('message', (msg) => this.onWorkerMessage(msg));
    this.worker.on('error', (err) => {
      this.ready = false;
      this.error = err.message || String(err);
      this.log('[js8-rx] worker : ' + this.error);
    });
    this.worker.on('exit', (code) => {
      this.worker = null;
      this.ready = false;
      this.busy = false;
      if (this.running) this.log(`[js8-rx] worker arrêté (${code})`);
    });
    this.decimator = new StreamDecimator(48000, RATE);
    this.buffer.fill(0); this.pos = 0; this.filled = 0; this.lastSlot = {};
    this.listener = this.audioBridge.addPcmListener((chunk) => this.onPcm(chunk));
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 100);
    this.log('[js8-rx] réception serveur démarrée (tous sous-modes)');
    return this.status();
  }

  setCallsign(callsign) {
    if (this.inbox) this.inbox.setCallsign(callsign);
  }

  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.listener) { try { this.listener(); } catch (_) {} this.listener = null; }
    if (this.worker) { try { this.worker.terminate(); } catch (_) {} this.worker = null; }
    this.running = false;
    this.ready = false;
    this.busy = false;
    this.audioBridge?.stopRxIfIdle?.();
    return this.status();
  }

  onPcm(chunk) {
    if (!this.running || !this.decimator || !chunk?.length) return;
    const n = Math.floor(chunk.length / 2);
    if (!n) return;
    const pcm = new Int16Array(n);
    for (let i = 0; i < n; i++) pcm[i] = chunk.readInt16LE(i * 2);
    const out = this.decimator.process(pcm);
    for (let i = 0; i < out.length; i++) {
      this.buffer[this.pos] = out[i];
      this.pos = (this.pos + 1) % this.buffer.length;
      if (this.filled < this.buffer.length) this.filled++;
    }
  }

  linearSamples() {
    const len = this.filled;
    if (!len) return new Float32Array(0);
    if (len < this.buffer.length) return this.buffer.slice(0, len);
    const out = new Float32Array(len);
    let p = this.pos;
    for (let i = 0; i < len; i++) {
      out[i] = this.buffer[p];
      p = (p + 1) % this.buffer.length;
    }
    return out;
  }

  tick() {
    if (!this.running || !this.worker || !this.ready || this.busy) return;
    const now = Date.now() / 1000;
    const ended = [];
    for (const submode of SUBMODES) {
      const index = Math.floor(now / submode.period);
      if (this.lastSlot[submode.id] === undefined) {
        this.lastSlot[submode.id] = index;
        continue;
      }
      if (index === this.lastSlot[submode.id]) continue;
      this.lastSlot[submode.id] = index;
      if (index > 0 && this.filled >= submode.period * RATE) ended.push(submode.id);
    }
    if (!ended.length) return;
    const samples = this.linearSamples();
    if (!samples.length) return;
    const id = this.nextId++;
    this.busy = true;
    try {
      this.worker.postMessage({ type: 'decode', id, samples, modes: ended }, [samples.buffer]);
    } catch (err) {
      this.busy = false;
      this.error = err.message;
    }
  }

  onWorkerMessage(msg) {
    if (!msg) return;
    if (msg.type === 'ready') {
      this.ready = true;
      this.log('[js8-rx] décodeur WASM prêt');
      return;
    }
    if (msg.type === 'error') {
      this.busy = false;
      this.error = msg.error || 'erreur décodeur JS8';
      this.log('[js8-rx] ' + this.error);
      return;
    }
    if (msg.type !== 'decoded') return;
    this.busy = false;
    if (msg.error) { this.error = msg.error; return; }
    const decoded = Array.isArray(msg.decodes) ? msg.decodes : [];
    if (!decoded.length) return;
    const cutoff = Date.now() - 120000;
    for (const [key, pending] of this.pendingInbox) {
      if (pending.at < cutoff) this.pendingInbox.delete(key);
    }
    this.seq += 1;
    for (const d of decoded) {
      const freq = Number(d.freq) || 0;
      const bits = Number(d.bits) || 0;
      const info = d.info || {};
      const from = String(info.from || '').toUpperCase();
      const to = String(info.to || '').toUpperCase();
      const cmd = String(info.cmd || '').trim().toUpperCase();
      // Les trames intermédiaires du codec WASM ne portent pas FROM/TO :
      // on suit la chaîne par fréquence audio, comme le fait le client JS8.
      const key = `f:${Math.round(freq / 10)}`;
      // MSG dirigé : première trame = en-tête FROM/TO/MSG, suivantes = texte.
      if (cmd === 'MSG' && from && this.inbox?.callsign && to === this.inbox.callsign) {
        this.pendingInbox.set(key, { from, at: Date.now(), parts: [] });
      }
      const pending = this.pendingInbox.get(key);
      if (pending) {
        const body = String(d.text || '').trim();
        if (bits & 2) {
          if (body) pending.parts.push(body);
          if (pending.parts.length) {
            this.inbox.add(pending.from, pending.parts.join(' '), pending.at);
            this.log(`[js8-rx] message MSG de ${pending.from}`);
          }
          this.pendingInbox.delete(key);
        } else if (!(bits & 1) && body) {
          // Le codec WASM marque les trames intermédiaires avec type 0.
          pending.parts.push(body);
        }
      }
      this.messages.push({
        seq: this.seq,
        text: String(d.text || ''),
        freq,
        snr: Number(d.snr) || 0,
        dt: Number(d.dt) || 0,
        bits,
        info,
      });
    }
    while (this.messages.length > 100) this.messages.shift();
    this.log(`[js8-rx] ${decoded.length} message(s)`);
  }
}

module.exports = { Js8ServerRx, SUBMODES };
