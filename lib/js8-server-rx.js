'use strict';

/**
 * Réception JS8 côté serveur, sur le modèle de PiRO :
 * PCM 48 kHz du CODEC -> décimation 12 kHz -> tampon d'un créneau UTC de 15 s
 * -> Worker js8-decoder -> messages.
 */

const path = require('path');
const { Worker } = require('worker_threads');
const { StreamDecimator } = require('./decimator');

const RATE = 12000;
const SLOT_MS = 15000;
const SLOT_SAMPLES = (RATE * SLOT_MS) / 1000;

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
    this.busy = false;
    this.buffer = new Float32Array(SLOT_SAMPLES);
    this.pos = 0;
    this.filled = 0;
    this.slot = -1;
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
      ready: !!this.worker,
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
    this.error = '';
    this.messages = [];
    this.worker = new Worker(path.join(__dirname, 'js8-rx', 'worker.js'));
    this.worker.on('message', (msg) => this.onWorkerMessage(msg));
    this.worker.on('error', (err) => {
      this.error = err.message || String(err);
      this.log('[js8-rx] worker : ' + this.error);
    });
    this.worker.on('exit', (code) => {
      this.worker = null;
      if (this.running) this.log(`[js8-rx] worker arrêté (${code})`);
    });
    this.decimator = new StreamDecimator(48000, RATE);
    this.buffer.fill(0); this.pos = 0; this.filled = 0; this.slot = -1;
    this.listener = this.audioBridge.addPcmListener((chunk) => this.onPcm(chunk));
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.tick(), 100);
    this.log('[js8-rx] réception serveur démarrée');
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

  slotSamples() {
    const out = new Float32Array(SLOT_SAMPLES);
    let p = this.pos;
    for (let i = 0; i < SLOT_SAMPLES; i++) {
      out[i] = this.buffer[p];
      p = (p + 1) % this.buffer.length;
    }
    return out;
  }

  tick() {
    if (!this.running || !this.worker || this.busy) return;
    const nowSlot = Math.floor(Date.now() / SLOT_MS);
    if (this.slot < 0) { this.slot = nowSlot; return; }
    if (nowSlot === this.slot) return;
    this.slot = nowSlot;
    if (this.filled < SLOT_SAMPLES) return;
    const samples = this.slotSamples();
    const id = this.nextId++;
    this.busy = true;
    try {
      this.worker.postMessage({ type: 'decode', id, samples, nfa: 300, nfb: 2800, nfqso: 1500 }, [samples.buffer]);
    } catch (err) {
      this.busy = false;
      this.error = err.message;
    }
  }

  onWorkerMessage(msg) {
    if (!msg || msg.type !== 'decoded') return;
    this.busy = false;
    if (msg.error) { this.error = msg.error; return; }
    const decoded = Array.isArray(msg.decodes) ? msg.decodes : [];
    if (decoded.length) {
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
        const key = `${from}|${Math.round(freq / 10)}`;
        // MSG dirigé : première trame = en-tête FROM/TO/MSG, suivantes = texte.
        if (cmd === 'MSG' && from && this.inbox?.callsign && to === this.inbox.callsign) {
          this.pendingInbox.set(key, { from, at: Date.now(), parts: [] });
        }
        const pending = this.pendingInbox.get(key);
        if (pending) {
          if (bits & 2) {
            const body = String(d.text || '').trim();
            if (body) pending.parts.push(body);
            if (pending.parts.length) {
              this.inbox.add(pending.from, pending.parts.join(' '), pending.at);
              this.log(`[js8-rx] message MSG de ${pending.from}`);
            }
            this.pendingInbox.delete(key);
          } else if (bits === 4 && String(d.text || '').trim()) {
            pending.parts.push(String(d.text).trim());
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
}

module.exports = { Js8ServerRx };
