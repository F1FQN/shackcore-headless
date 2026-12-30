/*
 * Codec RTTY / Baudot-ITA2 autonome (MIT) pour IC-7300 CAT Control Desk.
 * Aucun code PiRO (AGPL) n'est copié : protocole et table normalisés.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.RttyCodec = api; }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const BAUDOT_TABLE = [
    { ltrs: null, figs: null }, { ltrs: 'E', figs: '3' }, { ltrs: '\n', figs: '\n' },
    { ltrs: 'A', figs: '-' }, { ltrs: ' ', figs: ' ' }, { ltrs: 'S', figs: '\x07' },
    { ltrs: 'I', figs: '8' }, { ltrs: 'U', figs: '7' }, { ltrs: '\r', figs: '\r' },
    { ltrs: 'D', figs: '$' }, { ltrs: 'R', figs: '4' }, { ltrs: 'J', figs: "'" },
    { ltrs: 'N', figs: ',' }, { ltrs: 'F', figs: '!' }, { ltrs: 'C', figs: ':' },
    { ltrs: 'K', figs: '(' }, { ltrs: 'T', figs: '5' }, { ltrs: 'Z', figs: '"' },
    { ltrs: 'L', figs: ')' }, { ltrs: 'W', figs: '2' }, { ltrs: 'H', figs: '#' },
    { ltrs: 'Y', figs: '6' }, { ltrs: 'P', figs: '0' }, { ltrs: 'Q', figs: '1' },
    { ltrs: 'O', figs: '9' }, { ltrs: 'B', figs: '?' }, { ltrs: 'G', figs: '&' },
    { ltrs: null, figs: null }, { ltrs: 'M', figs: '.' }, { ltrs: 'X', figs: '/' },
    { ltrs: 'V', figs: ';' }, { ltrs: null, figs: null },
  ];
  const FIGS = 27;
  const LTRS = 31;

  // Vitesses et shifts RTTY proposés par l'interface. Le décodeur synthétique
  // accepte ces valeurs ; DeepRTTY reste réservé au standard 45,45 Bd / 170 Hz.
  const RTTY_BAUD_RATES = [45.45, 50, 75, 100, 110, 150, 200, 300];
  const RTTY_SHIFTS = [170, 200, 425, 850];
  const RTTY_DEFAULT_BAUD = 45.45;
  const RTTY_DEFAULT_SHIFT = 170;

  function normalizeBaud(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return RTTY_DEFAULT_BAUD;
    return RTTY_BAUD_RATES.find((v) => Math.abs(v - n) < 0.01) || RTTY_DEFAULT_BAUD;
  }

  function normalizeShift(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return RTTY_DEFAULT_SHIFT;
    return RTTY_SHIFTS.find((v) => Math.abs(v - n) < 0.5) || RTTY_DEFAULT_SHIFT;
  }

  const letterMap = new Map();
  const figureMap = new Map();
  BAUDOT_TABLE.forEach((entry, code) => {
    if (entry.ltrs && !['\r', '\n', ' '].includes(entry.ltrs)) letterMap.set(entry.ltrs, code);
    if (entry.figs && !['\r', '\n', ' '].includes(entry.figs)) figureMap.set(entry.figs, code);
  });
  letterMap.set(' ', 4);
  figureMap.set(' ', 4);
  letterMap.set('\r', 8); figureMap.set('\r', 8);
  letterMap.set('\n', 2); figureMap.set('\n', 2);

  function sidebandForFreq(hz) {
    const f = Number(hz) || 0;
    // 60 m : USB (convention internationale et règle FCC de la bande).
    if (f >= 5_351_500 && f <= 5_406_500) return 'USB';
    return f < 10_000_000 ? 'LSB' : 'USB';
  }

  function decodeCode(code, shift) {
    if (code === FIGS) return { char: null, shift: 'FIGS' };
    if (code === LTRS) return { char: null, shift: 'LTRS' };
    const entry = BAUDOT_TABLE[code];
    if (!entry) return { char: null, shift };
    return { char: shift === 'FIGS' ? entry.figs : entry.ltrs, shift };
  }

  function encodeBaudot(text) {
    const codes = [];
    const dropped = new Set();
    let shift = 'LTRS';
    for (const raw of String(text ?? '').toUpperCase()) {
      if (raw === '\r' || raw === '\n' || raw === ' ') {
        codes.push(raw === '\r' ? 8 : raw === '\n' ? 2 : 4);
        continue;
      }
      let code = letterMap.get(raw);
      if (code !== undefined) {
        if (shift !== 'LTRS') { codes.push(LTRS); shift = 'LTRS'; }
        codes.push(code);
        continue;
      }
      code = figureMap.get(raw);
      if (code !== undefined) {
        if (shift !== 'FIGS') { codes.push(FIGS); shift = 'FIGS'; }
        codes.push(code);
        continue;
      }
      dropped.add(raw);
    }
    return { codes, dropped: [...dropped] };
  }

  function bitsForCodes(codes) {
    const bits = [];
    for (const code of codes) {
      bits.push(0); // start
      for (let i = 0; i < 5; i++) bits.push((code >> i) & 1); // LSB first
      bits.push(1); // stop (1.5 bit period, but one bit is enough for framing)
      bits.push(1); // half stop extra, keeps idle mark
    }
    return bits;
  }

  function demodulatedText(codes) {
    let out = '';
    let shift = 'LTRS';
    for (const code of codes) {
      const r = decodeCode(code, shift);
      shift = r.shift;
      if (r.char) out += r.char;
    }
    return out;
  }

  /**
   * Génère l'audio AFSK RTTY. markHz/spaceHz désignent les tons logiques
   * (mark = 1, space = 0) ; reverse inverse les deux tons audio.
   */
  function generateAudio(text, opts = {}) {
    const sampleRate = Number(opts.sampleRate) || 48000;
    const baud = Number(opts.baud) || 45.45;
    const markHz = Number(opts.markHz) || 2295;
    const spaceHz = Number(opts.spaceHz) || 2125;
    const reverse = !!opts.reverse;
    const amplitude = Number.isFinite(opts.amplitude) ? opts.amplitude : 0.38;
    const leadMs = Number.isFinite(opts.leadMs) ? opts.leadMs : 120;
    const tailMs = Number.isFinite(opts.tailMs) ? opts.tailMs : 140;
    const textWithEnd = /[\r\n]$/.test(String(text)) ? String(text) : `${text}\r\n`;
    const { codes, dropped } = encodeBaudot(textWithEnd);
    const bits = bitsForCodes(codes);
    const bitSec = 1 / baud;
    const segments = [];
    const lead = Math.round((leadMs / 1000) * sampleRate);
    const tail = Math.round((tailMs / 1000) * sampleRate);
    segments.push({ samples: lead, tone: 1 });
    for (const bit of bits) {
      segments.push({ samples: Math.max(1, Math.round(bitSec * sampleRate)), tone: bit });
    }
    segments.push({ samples: tail, tone: 1 });
    let total = 0;
    for (const s of segments) total += s.samples;
    const out = new Float32Array(total);
    let phase = 0;
    let pos = 0;
    const ramp = Math.max(1, Math.round(sampleRate * 0.006));
    for (const seg of segments) {
      const freq = seg.tone
        ? (reverse ? spaceHz : markHz)
        : (reverse ? markHz : spaceHz);
      for (let i = 0; i < seg.samples; i++) {
        phase += (2 * Math.PI * freq) / sampleRate;
        let env = 1;
        if (pos < ramp) env = pos / ramp;
        if (pos > total - ramp) env = Math.max(0, (total - pos) / ramp);
        out[pos++] = Math.sin(phase) * amplitude * env;
      }
    }
    return {
      samples: out, codes, bits, sampleRate, baud, markHz, spaceHz,
      reverse, dropped,
      durationSec: total / sampleRate,
    };
  }

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function goertzel(samples, sampleRate, freq) {
    const n = samples.length;
    if (!n) return 0;
    const omega = (2 * Math.PI * freq) / sampleRate;
    const coeff = 2 * Math.cos(omega);
    let q0 = 0, q1 = 0, q2 = 0;
    for (let i = 0; i < n; i++) {
      q0 = coeff * q1 - q2 + samples[i];
      q2 = q1; q1 = q0;
    }
    const real = q1 - q2 * Math.cos(omega);
    const imag = q2 * Math.sin(omega);
    return Math.sqrt(real * real + imag * imag) / n;
  }

  // Profils de réception inspirés des modes de 2Tone. Le mode AUTO active
  // la normalisation séparée mark/space, utile en fading sélectif.
  const RTTY_PROFILES = {
    flat:      { label: 'FLAT',      windowMs: 10, stepMs: 2, stable: 3, noiseFactor: 3.5, normalize: false },
    flutter:   { label: 'FLUTTER',   windowMs: 6,  stepMs: 1, stable: 2, noiseFactor: 3.0, normalize: false },
    selective: { label: 'SELECTIVE', windowMs: 12, stepMs: 2, stable: 3, noiseFactor: 3.5, normalize: true },
    spread:    { label: 'SPREAD',    windowMs: 18, stepMs: 2, stable: 4, noiseFactor: 2.8, normalize: true },
    auto:      { label: 'AUTO',      windowMs: 12, stepMs: 2, stable: 3, noiseFactor: 3.2, normalize: true },
  };
  // Facteur de fenêtre par débit pour les combinaisons RTTY étendues.
  const RTTY_WINDOW_FACTORS = {
    45.45: 0.34,
    50: 0.44,
    75: 0.48,
    100: 0.34,
    110: 0.32,
    150: 0.44,
    200: 0.36,
    300: 0.48,
  };

  function normalizeProfile(value) {
    const key = String(value || 'flat').toLowerCase();
    return RTTY_PROFILES[key] ? key : 'flat';
  }

  class RttyDecoder {
    constructor(opts = {}) {
      this.sampleRate = Number(opts.sampleRate) || 48000;
      this.baseMarkHz = Number(opts.markHz) || 2295;
      this.baseSpaceHz = Number(opts.spaceHz) || 2125;
      this.markHz = this.baseMarkHz;
      this.spaceHz = this.baseSpaceHz;
      this.baud = normalizeBaud(opts.baud);
      this.bitMs = 1000 / this.baud;
      this.profile = normalizeProfile(opts.profile);
      this.reversed = !!opts.reverse;
      this.onChar = typeof opts.onChar === 'function' ? opts.onChar : () => {};
      this.onTune = typeof opts.onTune === 'function' ? opts.onTune : () => {};
      this.onStatus = typeof opts.onStatus === 'function' ? opts.onStatus : () => {};
      this._updateTiming();
      this._ring = new Float32Array(this._windowSamples);
      this._ringPos = 0;
      this._ringFilled = 0;
      this._stepFill = 0;
      this._clockMs = 0;
      this._noise = 0.0005;
      this._peak = 0;
      this._markFloor = 0.001;
      this._spaceFloor = 0.001;
      this._stableLine = 1;
      this._pendingLine = 1;
      this._pendingCount = 0;
      this._frame = null;
      this._shift = 'LTRS';
      this._lastEmit = 0;
      this._lastStatus = 0;
      this._lastTune = 0;
      this._tuneOffset = 0;
      this._tuneConfidence = 0;
      this._tuneRingLen = Math.max(this._windowSamples, Math.round(this.sampleRate * 0.035));
      this._tuneRing = new Float32Array(this._tuneRingLen);
      this._tunePos = 0;
      this._tuneFilled = 0;
    }

    // À 45,45 Bd/170 Hz, on conserve le fenêtrage historique des profils.
    // Pour les débits/shifts étendus, la fenêtre est fonction du débit ; ces
    // facteurs ont été validés sur tous les centres, polarités et profils.
    _updateTiming() {
      const profile = RTTY_PROFILES[this.profile];
      const bitMs = 1000 / this.baud;
      const shift = Math.abs(this.baseMarkHz - this.baseSpaceHz) || RTTY_DEFAULT_SHIFT;
      const standard = Math.abs(this.baud - 45.45) < 0.01 && Math.abs(shift - 170) < 0.5;
      let windowMs;
      let stepMs;
      if (standard) {
        windowMs = profile.windowMs;
        stepMs = profile.stepMs;
        this._profileStable = profile.stable;
      } else {
        const factor = RTTY_WINDOW_FACTORS[this.baud] || 0.5;
        windowMs = Math.max(1.2, bitMs * factor);
        stepMs = Math.max(0.35, Math.min(profile.stepMs, windowMs / 3));
        this._profileStable = Math.max(1, Math.min(profile.stable, Math.round(profile.stable * 45.45 / this.baud)));
      }
      this.windowMs = windowMs;
      this.stepMs = stepMs;
      this._profileNoiseFactor = profile.noiseFactor;
      this._profileNormalize = profile.normalize;
      this._windowSamples = Math.max(64, Math.round(this.sampleRate * this.windowMs / 1000));
      this._stepSamples = Math.max(8, Math.round(this.sampleRate * this.stepMs / 1000));
      this._tuneRingLen = Math.max(this._windowSamples, Math.round(this.sampleRate * 0.035));
    }

    setReverse(reverse) {
      this.reversed = !!reverse;
      this.reset();
    }

    setBaud(baud) {
      const next = normalizeBaud(baud);
      if (next === this.baud) return this.baud;
      this.baud = next;
      this.bitMs = 1000 / this.baud;
      this._updateTiming();
      this.reset();
      return this.baud;
    }

    setTones(markHz, spaceHz) {
      this.baseMarkHz = Number(markHz) || this.baseMarkHz;
      this.baseSpaceHz = Number(spaceHz) || this.baseSpaceHz;
      this.markHz = this.baseMarkHz;
      this.spaceHz = this.baseSpaceHz;
      this._updateTiming();
      this.reset();
    }

    setProfile(value) {
      const key = normalizeProfile(value);
      if (key === this.profile) return this.profile;
      const profile = RTTY_PROFILES[key];
      this.profile = key;
      this._updateTiming();
      this._ring = new Float32Array(this._windowSamples);
      this._tuneRing = new Float32Array(this._tuneRingLen);
      this.reset();
      return this.profile;
    }

    reset() {
      this._ring.fill(0);
      this._tuneRing.fill(0);
      this._ringPos = 0; this._ringFilled = 0; this._stepFill = 0;
      this._tunePos = 0; this._tuneFilled = 0;
      this._clockMs = 0; this._noise = 0.0005; this._peak = 0;
      this._markFloor = 0.001; this._spaceFloor = 0.001;
      this._stableLine = 1; this._pendingLine = 1; this._pendingCount = 0;
      this._frame = null; this._shift = 'LTRS'; this._lastEmit = 0;
      this._lastTune = 0; this._tuneOffset = 0; this._tuneConfidence = 0;
      this.markHz = this.baseMarkHz; this.spaceHz = this.baseSpaceHz;
    }

    pushSamples(samples) {
      if (!samples || !samples.length) return;
      for (let i = 0; i < samples.length; i++) {
        const v = samples[i];
        this._ring[this._ringPos] = v;
        this._ringPos = (this._ringPos + 1) % this._ring.length;
        if (this._ringFilled < this._ring.length) this._ringFilled += 1;
        this._tuneRing[this._tunePos] = v;
        this._tunePos = (this._tunePos + 1) % this._tuneRing.length;
        if (this._tuneFilled < this._tuneRing.length) this._tuneFilled += 1;
        this._stepFill += 1;
        if (this._stepFill >= this._stepSamples) {
          this._stepFill = 0;
          this._step();
        }
      }
    }

    _window() {
      const n = this._ring.length;
      const out = new Float32Array(n);
      const start = (this._ringPos - n + n) % n;
      for (let i = 0; i < n; i++) out[i] = this._ring[(start + i) % n];
      return out;
    }

    _step() {
      this._clockMs += this.stepMs;
      if (this._ringFilled < this._ring.length) return;
      const win = this._window();
      const markMag = goertzel(win, this.sampleRate, this.reversed ? this.spaceHz : this.markHz);
      const spaceMag = goertzel(win, this.sampleRate, this.reversed ? this.markHz : this.spaceHz);
      const level = Math.max(markMag, spaceMag);
      const threshold = Math.max(this._noise * this._profileNoiseFactor, 0.0018);
      const signal = level > threshold;
      if (signal) {
        this._peak = Math.max(level, this._peak * 0.995);
        const markScore = this._profileNormalize ? markMag / Math.max(this._markFloor, 1e-6) : markMag;
        const spaceScore = this._profileNormalize ? spaceMag / Math.max(this._spaceFloor, 1e-6) : spaceMag;
        this._markFloor = Math.min(markMag, this._markFloor * 1.002 + 0.00002);
        this._spaceFloor = Math.min(spaceMag, this._spaceFloor * 1.002 + 0.00002);
        const raw = markScore >= spaceScore ? 1 : 0;
        if (raw === this._stableLine) {
          this._pendingLine = raw;
          this._pendingCount = 0;
        } else {
          if (this._pendingLine === raw) this._pendingCount += 1;
          else { this._pendingLine = raw; this._pendingCount = 1; }
          if (this._pendingCount >= this._profileStable) {
            this._stableLine = raw;
            this._pendingCount = 0;
            this._onLineChange(raw);
          }
        }
      } else {
        this._noise = this._noise * 0.95 + level * 0.05;
        if (this._peak > 0) this._noise = Math.min(this._noise, this._peak / 7);
        this._markFloor = Math.min(markMag, this._markFloor * 1.002 + 0.00002);
        this._spaceFloor = Math.min(spaceMag, this._spaceFloor * 1.002 + 0.00002);
      }
      this._decodeFrame();
      this._maybeTune();
      if (this._clockMs - this._lastStatus >= 250) {
        this._lastStatus = this._clockMs;
        this.onStatus({
          line: this._stableLine ? 'MARK' : 'SPACE',
          signal,
          offsetHz: this._tuneOffset,
          confidence: this._tuneConfidence,
          markHz: this.markHz,
          spaceHz: this.spaceHz,
        });
      }
    }

    _onLineChange(line) {
      if (this._frame) return; // frame gère ses échantillons
      if (line === 0) {
        // front mark -> space : début de start bit
        this._frame = {
          start: this._clockMs - 3 * this.stepMs,
          next: 0,
          bits: [],
        };
        this._frame.next = this._frame.start + this.bitMs * 1.5;
      }
    }

    _decodeFrame() {
      if (!this._frame) return;
      while (this._frame && this._clockMs >= this._frame.next) {
        if (this._frame.bits.length < 5) {
          this._frame.bits.push(this._stableLine ? 1 : 0);
          this._frame.next += this.bitMs;
        } else {
          // bit d'arrêt
          const stop = this._stableLine;
          if (stop === 1) {
            let code = 0;
            for (let i = 0; i < 5; i++) if (this._frame.bits[i]) code |= 1 << i;
            this._emitCode(code);
          }
          this._frame = null;
        }
      }
    }

    _emitCode(code) {
      if (code === LTRS) { this._shift = 'LTRS'; return; }
      if (code === FIGS) { this._shift = 'FIGS'; return; }
      const r = decodeCode(code, this._shift);
      if (r.shift) this._shift = r.shift;
      if (r.char) {
        this._lastEmit = this._clockMs;
        this.onChar(r.char);
      }
    }

    _maybeTune() {
      if (this._clockMs - this._lastTune < 280) return;
      if (this._tuneFilled < this._tuneRing.length) return;
      this._lastTune = this._clockMs;
      const n = this._tuneRing.length;
      const start = (this._tunePos - n + n) % n;
      const win = new Float32Array(n);
      for (let i = 0; i < n; i++) win[i] = this._tuneRing[(start + i) % n];

      // On cherche le ton dominant autour de la paire mark/space, puis on
      // le rattache au ton normalisé le plus proche. Cela rend la jauge
      // indépendante de la polarité et de la ligne mark/space courante.
      let bestFreq = this.baseMarkHz;
      let bestScore = 0;
      const scores = [];
      const lo = Math.max(200, Math.round(Math.min(this.baseMarkHz, this.baseSpaceHz) - 225));
      const hi = Math.min(2950, Math.round(Math.max(this.baseMarkHz, this.baseSpaceHz) + 225));
      for (let f = lo; f <= hi; f += 5) {
        const score = goertzel(win, this.sampleRate, f);
        scores.push(score);
        if (score > bestScore) { bestScore = score; bestFreq = f; }
      }
      const med = scores.slice().sort((a, b) => a - b)[Math.floor(scores.length / 2)] || 0;
      if (med > 0 && bestScore / med >= 4) {
        const nearest = Math.abs(bestFreq - this.baseMarkHz) <= Math.abs(bestFreq - this.baseSpaceHz)
          ? this.baseMarkHz : this.baseSpaceHz;
        let measured = bestFreq - nearest;
        if (Math.abs(measured) <= 25) measured = 0;
        this._tuneOffset = measured;
        this._tuneConfidence = Math.min(1, (bestScore / med) / 8);
      } else {
        this._tuneConfidence = 0;
      }
      // Le décodeur reste sur la paire normalisée ; la jauge guide le VFO.
      this.markHz = this.baseMarkHz;
      this.spaceHz = this.baseSpaceHz;
      this.onTune({
        offsetHz: this._tuneOffset,
        confidence: this._tuneConfidence,
        active: this._tuneConfidence > 0,
        markHz: this.markHz,
        spaceHz: this.spaceHz,
        centerHz: (this.markHz + this.spaceHz) / 2 + this._tuneOffset,
      });
    }
  }

  return {
    RttyDecoder, generateAudio, encodeBaudot, decodeCode, demodulatedText, sidebandForFreq,
    RTTY_PROFILES, normalizeProfile,
    bitsForCodes, BAUDOT_TABLE, FIGS, LTRS,
    RTTY_BAUD_RATES, RTTY_SHIFTS, RTTY_DEFAULT_BAUD, RTTY_DEFAULT_SHIFT, normalizeBaud, normalizeShift,
  };
});
