'use strict';

/**
 * Réception SSTV côté serveur, indépendante de l'audio du navigateur.
 * Le serveur capture le CODEC USB via AudioBridge (parec/PulseAudio), décode
 * avec le WASM SSTV et publie l'image complète. Le navigateur ne fait
 * qu'afficher le résultat.
 */

const fs = require('fs');
const path = require('path');

const INPUT_RATE = 48000;
const DECODE_RATE = 12000;
const DECIMATE = INPUT_RATE / DECODE_RATE;
const SILENCE_MS = 1600;
const TAIL_SAMPLES = Math.round(DECODE_RATE * 0.6);

class SstvServerRx {
  constructor({ audioBridge, wasmPath, log = console.log } = {}) {
    this.audioBridge = audioBridge;
    this.wasmPath = wasmPath || path.join(__dirname, '..', 'public', 'sstv.wasm');
    this.log = log;
    this.wasm = null;
    this.jsCodec = null;
    this.listener = null;
    this.watch = null;
    this.running = false;
    this.decoding = false;
    this.chunks = [];
    this.length = 0;
    this.started = false;
    this.lastSignalAt = 0;
    this.lastImage = null;
    this.seq = 0;
    this.error = '';
    this.lastRms = 0;
    this.lastPeak = 0;
    this.noiseRms = 0.015;
  }

  status() {
    return {
      running: this.running,
      decoding: this.decoding,
      started: this.started,
      seconds: +(this.length / DECODE_RATE).toFixed(1),
      rms: +this.lastRms.toFixed(4),
      peak: +this.lastPeak.toFixed(3),
      seq: this.seq,
      image: this.lastImage,
      error: this.error,
      inputError: this.audioBridge?.audioStatus?.().inputError || '',
    };
  }

  async loadWasm() {
    if (this.wasm) return this.wasm;
    const bytes = fs.readFileSync(this.wasmPath);
    const { instance } = await WebAssembly.instantiate(bytes, {});
    this.wasm = instance.exports;
    return this.wasm;
  }

  async start() {
    if (this.running) return this.status();
    this.running = true;
    this.error = '';
    this.chunks = [];
    this.length = 0;
    this.started = false;
    this.lastImage = null;
    try {
      await this.loadWasm();
      try { this.jsCodec = require('../public/sstv-codec'); } catch (_) {}
      this.listener = this.audioBridge.addPcmListener((chunk) => this.onPcm(chunk));
      if (this.watch) clearInterval(this.watch);
      this.watch = setInterval(() => this.tick(), 500);
      this.log('[sstv-rx] réception serveur démarrée');
    } catch (err) {
      this.running = false;
      this.error = err.message || String(err);
      this.log('[sstv-rx] démarrage impossible : ' + this.error);
    }
    return this.status();
  }

  stop() {
    if (this.watch) { clearInterval(this.watch); this.watch = null; }
    if (this.listener) { try { this.listener(); } catch (_) {} this.listener = null; }
    this.running = false;
    this.decoding = false;
    this.chunks = [];
    this.length = 0;
    this.started = false;
    this.audioBridge?.stopRxIfIdle?.();
    return this.status();
  }

  reset() {
    this.chunks = [];
    this.length = 0;
    this.started = false;
    this.lastSignalAt = 0;
  }

  onPcm(chunk) {
    if (!this.running || this.decoding || !chunk?.length) return;
    const samples = Math.floor(chunk.length / 2 / DECIMATE);
    if (!samples) return;
    const out = new Int16Array(samples);
    let sum = 0;
    let peak = 0;
    for (let i = 0; i < samples; i++) {
      const v = chunk.readInt16LE(i * DECIMATE * 2) / 32768;
      out[i] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
      sum += v * v;
      peak = Math.max(peak, Math.abs(v));
    }
    const rms = Math.sqrt(sum / samples);
    this.lastRms = rms;
    this.lastPeak = peak;
    if (!this.started) {
      // Suivi lent du bruit de fond du CODEC USB. Le signal SSTV est
      // nettement au-dessus ; un seuil fixe restait sous le souffle.
      this.noiseRms = this.noiseRms * 0.98 + rms * 0.02;
    }
    const signalRms = Math.max(0.012, this.noiseRms * 2.2);
    const signalPeak = Math.max(0.10, this.noiseRms * 6);
    if (!this.lastDebugAt || Date.now() - this.lastDebugAt > 2000) {
      this.lastDebugAt = Date.now();
      this.log(`[sstv-rx] ${(this.length / DECODE_RATE).toFixed(1)} s · RMS ${rms.toFixed(4)} · crête ${peak.toFixed(3)}`);
    }
    this.chunks.push(out);
    this.length += out.length;
    if (rms > signalRms || peak > signalPeak) {
      this.started = true;
      this.lastSignalAt = Date.now();
    }
    // Garde-fou mémoire : une image SSTV ne dépasse pas quelques minutes.
    const max = DECODE_RATE * 360;
    while (this.length > max && this.chunks.length > 1) {
      this.length -= this.chunks.shift().length;
    }
  }

  tick() {
    if (!this.running || this.decoding || !this.started || !this.length) return;
    if (Date.now() - this.lastSignalAt < SILENCE_MS) return;
    this.decode();
  }

  decodeWithJs(samples) {
    if (!this.jsCodec?.SstvDecoder) return null;
    try {
      let image = null;
      const decoder = new this.jsCodec.SstvDecoder({
        sampleRate: DECODE_RATE,
        onImage: (img) => { image = img; },
      });
      const f = new Float32Array(samples.length);
      for (let i = 0; i < samples.length; i++) f[i] = samples[i] / 32768;
      for (let i = 0; i < f.length; i += 512) {
        decoder.pushSamples(f.subarray(i, Math.min(f.length, i + 512)));
      }
      return image;
    } catch (err) {
      this.log('[sstv-rx] décodeur JS : ' + err.message);
      return null;
    }
  }

  async decode() {
    if (this.decoding) return;
    this.decoding = true;
    try {
      const srcLen = this.length;
      const total = new Int16Array(srcLen + TAIL_SAMPLES);
      let pos = 0;
      for (const c of this.chunks) { total.set(c, pos); pos += c.length; }
      const w = this.wasm;
      const bytes = total.length * 2;
      const ptr = w.sstv_alloc(bytes);
      new Uint8Array(w.memory.buffer, ptr, bytes).set(new Uint8Array(total.buffer, total.byteOffset, bytes));
      const ok = w.sstv_decode(ptr, total.length, DECODE_RATE);
      let width = 0, height = 0, modeId = -1, rgb = null, name = '';
      if (ok) {
        width = w.sstv_rx_width();
        height = w.sstv_rx_height();
        modeId = w.sstv_rx_mode();
        const len = w.sstv_rx_len();
        const p = w.sstv_rx_ptr();
        rgb = Buffer.from(new Uint8Array(w.memory.buffer, p, len));
        const np = w.sstv_alloc(64);
        const nl = w.sstv_mode_name(modeId, np, 64);
        name = Buffer.from(new Uint8Array(w.memory.buffer, np, nl)).toString('utf8');
        w.sstv_free(np, 64);
      }
      w.sstv_free(ptr, bytes);
      // Le décodeur WASM est parfois incapable de verrouiller un signal
      // réel (VIS/synchro). Le décodeur JS autonome est alors essayé, pour
      // Robot comme pour les autres modes.
      if ((!ok || /robot/i.test(name)) && this.jsCodec?.SstvDecoder) {
        const js = this.decodeWithJs(total);
        if (js?.rgb?.length) {
          rgb = Buffer.from(js.rgb);
          width = js.width;
          height = js.height;
          name = js.name || name || 'SSTV';
        }
      }
      if (rgb?.length && width && height) {
        this.seq += 1;
        this.lastImage = {
          seq: this.seq,
          mode: name || 'SSTV',
          width,
          height,
          rgb: rgb.toString('base64'),
          at: Date.now(),
        };
        this.log(`[sstv-rx] image ${width}×${height} ${name}`);
      } else {
        this.log('[sstv-rx] signal sans image');
        // Ne pas jeter le buffer : un faux départ sur du bruit peut précéder
        // le vrai signal et contenir son VIS. On garde les échantillons et
        // on attend une nouvelle activité.
        this.started = false;
        this.lastSignalAt = 0;
        return;
      }
      // Image complète : on repart pour la suivante.
      this.chunks = [];
      this.length = 0;
      this.started = false;
      this.lastSignalAt = 0;
    } catch (err) {
      this.error = err.message || String(err);
      this.log('[sstv-rx] décodage : ' + this.error);
      this.reset();
    } finally {
      this.decoding = false;
    }
  }
}

module.exports = { SstvServerRx };
