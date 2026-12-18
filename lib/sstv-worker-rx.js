'use strict';

/**
 * Réception SSTV côté serveur en réutilisant le Worker WFWEB (GPL-3.0) :
 * recherche VIS/synchro, décodeur sstv en flux, lignes poussées au fil de
 * l'eau. Le serveur fournit le PCM du CODEC USB et publie l'image terminée.
 */

const fs = require('fs');
const path = require('path');
const { Worker } = require('worker_threads');

class SstvWorkerRx {
  constructor({ audioBridge, log = console.log } = {}) {
    this.audioBridge = audioBridge;
    this.log = log;
    this.worker = null;
    this.listener = null;
    this.running = false;
    this.ready = false;
    this.error = '';
    this.seq = 0;
    this.lastImage = null;
    this.modes = new Map();
    this.pending = null;
    this.doneWaiters = [];
    this.noiseRms = 0.015;
    this.started = false;
    this.seconds = 0;
    this.lastRms = 0;
    this.lastPeak = 0;
    this.started = false;
    this.lastSignalAt = 0;
    this.gapSent = false;
    this.watch = null;
  }


  status() {
    return {
      running: this.running,
      ready: this.ready,
      decoding: !!this.pending,
      started: this.started,
      seconds: +this.seconds.toFixed(1),
      rms: +this.lastRms.toFixed(4),
      peak: +this.lastPeak.toFixed(3),
      seq: this.seq,
      image: this.lastImage,
      partial: this.pending ? {
        mode: this.pending.mode,
        width: this.pending.width,
        height: this.pending.height,
        rows: this.pending.rows,
        rgb: Buffer.from(this.pending.rgb).toString('base64'),
      } : null,
      error: this.error,
      inputError: this.audioBridge?.audioStatus?.().inputError || '',
    };
  }

  start() {
    if (this.running) return this.status();
    this.running = true;
    this.error = '';
    this.ready = false;
    this.lastImage = null;
    this.worker = new Worker(path.join(__dirname, 'sstv-wfweb-worker.mjs'), {
      type: 'module',
      stdout: true,
      stderr: true,
    });
    this.worker.stdout?.on('data', (d) => {
      const text = String(d).trim();
      if (text) this.log('[sstv-rx] ' + text);
    });
    this.worker.stderr?.on('data', (d) => {
      const text = String(d).trim();
      if (text) this.log('[sstv-rx] ' + text);
    });
    this.worker.on('message', (msg) => this.onMessage(msg));
    this.worker.on('error', (err) => {
      this.error = err.message || String(err);
      this.log('[sstv-rx] worker : ' + this.error);
    });
    this.worker.on('exit', (code) => {
      this.worker = null;
      this.ready = false;
      if (this.running) this.log(`[sstv-rx] worker arrêté (${code})`);
    });
    this.worker.postMessage({ type: 'config', rate: 48000, pinMode: -1, frontend: 'iq' });
    this.listener = this.audioBridge.addPcmListener((chunk) => this.onPcm(chunk));
    if (this.watch) clearInterval(this.watch);
    this.watch = setInterval(() => this.tick(), 500);
    this.log('[sstv-rx] réception serveur WFWEB démarrée');
    return this.status();
  }

  stop() {
    if (this.watch) { clearInterval(this.watch); this.watch = null; }
    if (this.listener) { try { this.listener(); } catch (_) {} this.listener = null; }
    if (this.worker) {
      try { this.worker.postMessage({ type: 'reset' }); } catch (_) {}
      try { this.worker.terminate(); } catch (_) {}
      this.worker = null;
    }
    this.running = false;
    this.ready = false;
    this.pending = null;
    this.doneWaiters = [];
    this.audioBridge?.stopRxIfIdle?.();
    return this.status();
  }

  onPcm(chunk) {
    if (!this.running || !this.worker || !this.ready || !chunk?.length) return;
    const count = Math.floor(chunk.length / 2);
    if (!count) return;
    const samples = new Int16Array(count);
    let sum = 0, peak = 0;
    for (let i = 0; i < count; i++) {
      const v = chunk.readInt16LE(i * 2);
      samples[i] = v;
      const f = v / 32768;
      sum += f * f;
      peak = Math.max(peak, Math.abs(f));
    }
    const rms = Math.sqrt(sum / count);
    this.lastRms = rms;
    this.lastPeak = peak;
    this.seconds += count / 48000;
    if (!this.started) this.noiseRms = this.noiseRms * 0.98 + rms * 0.02;
    if (rms > Math.max(0.012, this.noiseRms * 2.2) || peak > Math.max(0.1, this.noiseRms * 6)) {
      this.started = true;
      this.lastSignalAt = Date.now();
      this.gapSent = false;
    }
    try {
      this.worker.postMessage({ type: 'pcm', int16: samples }, [samples.buffer]);
    } catch (err) {
      this.log('[sstv-rx] envoi PCM : ' + err.message);
    }
  }

  tick() {
    if (!this.running || !this.worker || !this.ready || !this.started || this.gapSent) return;
    if (Date.now() - this.lastSignalAt < 1600) return;
    this.gapSent = true;
    try {
      // Le Worker WFWEB termine l'image quand le flux se tait.
      this.worker.postMessage({ type: 'gap', samples: 48000 * 2 });
    } catch (_) {}
  }

  onMessage(msg) {
    if (!msg) return;
    if (msg.type === 'ready') {
      this.ready = true;
      this.modes = new Map((msg.modes || []).map((m) => [m.id, m]));
      this.log(`[sstv-rx] codec WFWEB prêt (${this.modes.size} modes)`);
      return;
    }
    if (msg.type === 'image') {
      const mode = this.modes.get(msg.mode);
      this.pending = {
        mode: mode?.name || mode?.key || `Mode ${msg.mode}`,
        width: msg.w,
        height: msg.h,
        rgb: new Uint8Array(msg.w * msg.h * 3),
        rows: 0,
      };
      this.log(`[sstv-rx] image ${msg.w}×${msg.h} ${this.pending.mode}`);
      return;
    }
    if (msg.type === 'row') {
      if (!this.pending || !msg.rgb) return;
      const off = msg.index * this.pending.width * 3;
      if (off < this.pending.rgb.length) {
        this.pending.rgb.set(msg.rgb, off);
        this.pending.rows++;
      }
      return;
    }
    if (msg.type === 'done') {
      this.started = false;
      this.lastSignalAt = 0;
      this.gapSent = false;
      this.seconds = 0;
      const image = this.pending;
      this.pending = null;
      if (image && msg.complete) {
        this.seq += 1;
        this.lastImage = {
          seq: this.seq,
          mode: image.mode,
          width: image.width,
          height: image.height,
          rgb: Buffer.from(image.rgb).toString('base64'),
          at: Date.now(),
        };
        this.log(`[sstv-rx] image complète ${image.width}×${image.height} ${image.mode}`);
      } else {
        this.log('[sstv-rx] image incomplète ignorée');
      }
      for (const resolve of this.doneWaiters.splice(0)) resolve(image);
      return;
    }
    if (msg.type === 'error') {
      this.error = msg.message || 'erreur décodeur';
      this.log('[sstv-rx] ' + this.error);
    }
  }

  waitForImage(timeoutMs = 60000) {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), timeoutMs);
      this.doneWaiters.push((image) => { clearTimeout(timer); resolve(image); });
    });
  }
}

module.exports = { SstvWorkerRx };
