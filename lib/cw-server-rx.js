'use strict';

/** Réception CW côté serveur : PCM 48 kHz -> décodeur Morse ShackCore. */
const { CwDecoder } = require('../public/cw-decoder');
const { HamfistCwDecoder } = require('./cw-rx/hamfist');

class CwServerRx {
  constructor({ audioBridge, log = console.log } = {}) {
    this.audioBridge = audioBridge;
    this.log = log;
    this.decoder = null;
    this.listener = null;
    this.running = false;
    this.text = '';
    this.wpm = 20;
    this.pitchHz = 600;
    this.detectedHz = 600;
    this.offsetHz = 0;
    this.tone = false;
    this.error = '';
    this.seq = 0;
  }

  status() {
    return {
      running: this.running,
      text: this.text,
      wpm: Math.round(this.decoder?.estimatedWpm || this.wpm),
      pitchHz: this.pitchHz,
      detectedHz: this.detectedHz,
      offsetHz: this.offsetHz,
      tone: this.tone,
      seq: this.seq,
      error: this.error,
      inputError: this.audioBridge?.audioStatus?.().inputError || '',
    };
  }

  start({ pitchHz = 600 } = {}) {
    if (this.running) return this.status();
    this.pitchHz = Math.max(300, Math.min(900, Number(pitchHz) || 600));
    this.text = '';
    this.error = '';
    // Texte : décodeur Hamfist (FFT multi-canaux + faisceau), porté de
    // PiRO. Il est nettement plus robuste que le simple Goertzel pour le
    // timing et les vitesses variables.
    this.decoder = new HamfistCwDecoder({ sampleRate: 48000 });
    this.decoder.on('char', (ch) => {
      this.text += ch;
      if (this.text.length > 6000) this.text = this.text.slice(-6000);
      this.seq += 1;
    });
    this.decoder.on('space', () => {
      this.text += ' ';
      if (this.text.length > 6000) this.text = this.text.slice(-6000);
      this.seq += 1;
    });
    this.decoder.on('error', (err) => {
      this.error = err.message || String(err);
    });
    // Le décodeur de base reste utilisé pour le pitch, la tonalité et
    // l'offset ; il ne produit pas de texte.
    this.meter = new CwDecoder({
      sampleRate: 48000,
      pitchHz: this.pitchHz,
      targetPitchHz: this.pitchHz,
      initialWpm: 20,
      onChar: () => {},
      onSpace: () => {},
      onStatus: (st) => {
        this.pitchHz = st.targetPitchHz || this.pitchHz;
        this.detectedHz = st.detectedPitchHz || this.detectedHz;
        this.offsetHz = st.offsetHz || 0;
        this.tone = !!st.tone;
      },
    });
    this.listener = this.audioBridge.addPcmListener((chunk) => this.onPcm(chunk));
    this.running = true;
    this.log('[cw-rx] réception serveur démarrée');
    return this.status();
  }

  stop() {
    if (this.listener) { try { this.listener(); } catch (_) {} this.listener = null; }
    this.decoder = null;
    this.meter = null;
    this.running = false;
    this.audioBridge?.stopRxIfIdle?.();
    return this.status();
  }

  setPitch(pitchHz) {
    this.pitchHz = Math.max(300, Math.min(900, Number(pitchHz) || this.pitchHz));
    this.meter?.setTargetPitch?.(this.pitchHz);
    return this.status();
  }

  onPcm(chunk) {
    if (!this.running || !chunk?.length) return;
    const n = chunk.length >> 1;
    const floatSamples = new Float32Array(n);
    const int16Samples = new Int16Array(n);
    for (let i = 0; i < n; i++) {
      const v = chunk.readInt16LE(i * 2);
      int16Samples[i] = v;
      floatSamples[i] = v / 32768;
    }
    // Hamfist est calibré sur des échantillons S16 bruts (comme le
    // firmware d'origine), pas sur des flottants -1..1.
    this.decoder?.pushSamples(int16Samples);
    this.meter?.pushSamples(floatSamples);
  }
}

module.exports = { CwServerRx };
