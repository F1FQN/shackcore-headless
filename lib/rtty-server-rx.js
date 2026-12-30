'use strict';

/**
 * Réception RTTY côté serveur : PCM 48 kHz du CODEC USB -> RttyDecoder.
 * Le codec Baudot reste celui de ShackCore (public/rtty-codec.js).
 */
const { RttyDecoder, normalizeProfile, normalizeBaud, normalizeShift, RTTY_DEFAULT_BAUD, RTTY_DEFAULT_SHIFT } = require('../public/rtty-codec');

function altProfileFor(profile) {
  return normalizeProfile(profile) === 'selective' ? 'flat' : 'selective';
}

class RttyServerRx {
  constructor({ audioBridge, log = console.log } = {}) {
    this.audioBridge = audioBridge;
    this.log = log;
    this.decoder = null;
    this.altDecoder = null;
    this.listener = null;
    this.running = false;
    this.text = '';
    this.altText = '';
    this.profile = 'auto';
    this.altProfile = altProfileFor(this.profile);
    this.tune = null;
    this.line = 'MARK';
    this.signal = false;
    this.offsetHz = 0;
    this.reverse = false;
    this.centerHz = 800;
    this.baud = RTTY_DEFAULT_BAUD;
    this.shiftHz = RTTY_DEFAULT_SHIFT;
    this.error = '';
    this.seq = 0;
    this.recent = new Float32Array(48000 * 3);
    this.recentPos = 0;
    this.recentFilled = 0;
  }

  status() {
    return {
      running: this.running,
      text: this.text,
      altText: this.altText,
      profile: this.profile,
      altProfile: this.altProfile,
      tune: this.tune,
      line: this.line,
      signal: this.signal,
      offsetHz: this.offsetHz,
      reverse: this.reverse,
      centerHz: this.centerHz,
      baud: this.baud,
      shiftHz: this.shiftHz,
      seq: this.seq,
      error: this.error,
      inputError: this.audioBridge?.audioStatus?.().inputError || '',
    };
  }

  start({ reverse = false, centerHz = 800, profile, baud, shiftHz } = {}) {
    if (this.running) {
      // Un nouveau client (ou le propriétaire après le SWL) doit pouvoir
      // imposer ses réglages sans recréer l'écoute audio serveur.
      this.reverse = !!reverse;
      this.centerHz = Math.max(300, Math.min(2800, Number(centerHz) || 800));
      this.baud = normalizeBaud(baud);
      this.shiftHz = normalizeShift(shiftHz);
      if (profile !== undefined) this.profile = normalizeProfile(profile);
      this.altProfile = altProfileFor(this.profile);
      this.decoder?.setProfile?.(this.profile);
      this.altDecoder?.setProfile?.(this.altProfile);
      this.decoder?.setReverse?.(this.reverse);
      this.altDecoder?.setReverse?.(this.reverse);
      this.setRate(this.baud, this.shiftHz);
      this.setCenter(this.centerHz);
      return this.status();
    }
    this.reverse = !!reverse;
    this.centerHz = Math.max(300, Math.min(2800, Number(centerHz) || 800));
    this.baud = normalizeBaud(baud);
    this.shiftHz = normalizeShift(shiftHz);
    if (profile !== undefined) this.profile = normalizeProfile(profile);
    this.altProfile = altProfileFor(this.profile);
    this.text = '';
    this.altText = '';
    this.tune = null;
    this.error = '';
    this.recentPos = 0;
    this.recentFilled = 0;
    this.decoder = new RttyDecoder({
      sampleRate: 48000,
      baud: this.baud,
      markHz: this.centerHz + this.shiftHz / 2,
      spaceHz: this.centerHz - this.shiftHz / 2,
      reverse: this.reverse,
      profile: this.profile,
      onChar: (ch) => {
        if (ch === '\r') return;
        this.text += ch;
        if (this.text.length > 6000) this.text = this.text.slice(-6000);
        this.seq += 1;
      },
      onTune: (t) => { this.tune = t; },
      onStatus: (st) => {
        this.line = st.line || 'MARK';
        this.signal = !!st.signal;
        this.offsetHz = Number(st.offsetHz) || 0;
      },
    });
    this.altDecoder = new RttyDecoder({
      sampleRate: 48000,
      markHz: this.centerHz + this.shiftHz / 2,
      spaceHz: this.centerHz - this.shiftHz / 2,
      baud: this.baud,
      reverse: this.reverse,
      profile: this.altProfile,
      onChar: (ch) => {
        if (ch === '\r') return;
        this.altText += ch;
        if (this.altText.length > 6000) this.altText = this.altText.slice(-6000);
      },
    });
    this.listener = this.audioBridge.addPcmListener((chunk) => this.onPcm(chunk));
    this.running = true;
    this.log('[rtty-rx] réception serveur démarrée');
    return this.status();
  }

  stop() {
    if (this.listener) { try { this.listener(); } catch (_) {} this.listener = null; }
    this.decoder = null;
    this.altDecoder = null;
    this.running = false;
    this.audioBridge?.stopRxIfIdle?.();
    return this.status();
  }

  setReverse(reverse) {
    this.reverse = !!reverse;
    this.decoder?.setReverse?.(this.reverse);
    this.altDecoder?.setReverse?.(this.reverse);
    return this.status();
  }

  setProfile(profile) {
    this.profile = normalizeProfile(profile);
    this.altProfile = altProfileFor(this.profile);
    this.altText = '';
    this.decoder?.setProfile?.(this.profile);
    this.altDecoder?.setProfile?.(this.altProfile);
    return this.status();
  }

  setCenter(centerHz) {
    this.centerHz = Math.max(300, Math.min(2800, Number(centerHz) || this.centerHz));
    this.decoder?.setTones?.(this.centerHz + this.shiftHz / 2, this.centerHz - this.shiftHz / 2);
    this.altDecoder?.setTones?.(this.centerHz + this.shiftHz / 2, this.centerHz - this.shiftHz / 2);
    return this.status();
  }

  setRate(baud, shiftHz) {
    this.baud = normalizeBaud(baud ?? this.baud);
    this.shiftHz = normalizeShift(shiftHz ?? this.shiftHz);
    this.text = '';
    this.altText = '';
    this.tune = null;
    this.decoder?.setBaud?.(this.baud);
    this.altDecoder?.setBaud?.(this.baud);
    this.decoder?.setTones?.(this.centerHz + this.shiftHz / 2, this.centerHz - this.shiftHz / 2);
    this.altDecoder?.setTones?.(this.centerHz + this.shiftHz / 2, this.centerHz - this.shiftHz / 2);
    return this.status();
  }

  autoCenter() {
    if (!this.running) return { ok: false, error: 'Réception RTTY serveur non démarrée.' };
    const filled = Math.min(this.recentFilled, this.recent.length);
    if (filled < 24000) return { ok: false, error: 'Signal trop court : laissez émettre quelques secondes.' };
    // 12 kHz suffisent pour les tons RTTY ; on garde 2 s.
    const count = Math.min(filled, 96000) >> 2;
    const start = (this.recentPos - filled + this.recent.length) % this.recent.length;
    const x = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const j = (start + i * 4) % this.recent.length;
      x[i] = this.recent[j];
    }
    const sr = 12000;
    const n = x.length;
    if (n < 6000) return { ok: false, error: 'Signal trop court.' };
    const win = new Float32Array(n);
    for (let i = 0; i < n; i++) win[i] = x[i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)));
    const power = (hz) => {
      const w = 2 * Math.PI * hz / sr;
      let q0 = 0, q1 = 0, q2 = 0;
      const coeff = 2 * Math.cos(w);
      for (let i = 0; i < n; i++) { q0 = coeff * q1 - q2 + win[i]; q2 = q1; q1 = q0; }
      return q1 * q1 + q2 * q2 - coeff * q1 * q2;
    };
    const scores = [];
    let best = null;
    const half = this.shiftHz / 2;
    for (let center = 400; center <= 2600; center += 5) {
      const mark = center + half, space = center - half;
      if (space < 250 || mark > 2900) continue;
      const pm = power(mark), ps = power(space);
      const score = Math.min(pm, ps);
      scores.push(score);
      if (!best || score > best.score) best = { center, mark, space, score, pm, ps };
    }
    if (!best) return { ok: false, error: 'Signal RTTY introuvable.' };
    const sorted = scores.slice().sort((a, b) => a - b);
    const noise = sorted[Math.floor(sorted.length / 2)] || 1;
    const ratio = best.score / noise;
    if (ratio < 12) return { ok: false, error: 'Signal RTTY trop faible ou trop bruité.' };
    const balance = Math.min(best.pm, best.ps) / Math.max(best.pm, best.ps);
    if (balance < 0.25) return { ok: false, error: 'Un seul ton RTTY détecté (mark ou space).' };
    this.centerHz = best.center;
    this.decoder?.setTones?.(best.mark, best.space);
    this.log(`[rtty-rx] centre auto : ${best.center} Hz (mark ${best.mark}, space ${best.space})`);
    return { ok: true, centerHz: best.center, markHz: best.mark, spaceHz: best.space, confidence: Math.min(1, ratio / 40), ratio };
  }

  onPcm(chunk) {
    if (!this.running || !this.decoder || !chunk?.length) return;
    const n = chunk.length >> 1;
    const samples = new Float32Array(n);
    for (let i = 0; i < n; i++) samples[i] = chunk.readInt16LE(i * 2) / 32768;
    for (let i = 0; i < samples.length; i++) {
      this.recent[this.recentPos] = samples[i];
      this.recentPos = (this.recentPos + 1) % this.recent.length;
      if (this.recentFilled < this.recent.length) this.recentFilled++;
    }
    this.decoder.pushSamples(samples);
    this.altDecoder?.pushSamples(samples);
  }
}

module.exports = { RttyServerRx };
