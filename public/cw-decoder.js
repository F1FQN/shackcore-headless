/*
 * Analyseur CW Goertzel pour IC-7300 CAT Control Desk.
 * Il sert à la tonalité, à l'AFC, à la jauge d'accord et à l'estimation WPM.
 * Le texte est décodé exclusivement par DeepCW (cw-deep-worker.js).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.CwDecoder = api.CwDecoder;
    root.CW_MORSE_TABLE = api.MORSE_TABLE;
  }
})(typeof self !== 'undefined' ? self : globalThis, function () {
  'use strict';

  const MORSE_TABLE = {
    '.-': 'A', '-...': 'B', '-.-.': 'C', '-..': 'D', '.': 'E', '..-.': 'F',
    '--.': 'G', '....': 'H', '..': 'I', '.---': 'J', '-.-': 'K', '.-..': 'L',
    '--': 'M', '-.': 'N', '---': 'O', '.--.': 'P', '--.-': 'Q', '.-.': 'R',
    '...': 'S', '-': 'T', '..-': 'U', '...-': 'V', '.--': 'W', '-..-': 'X',
    '-.--': 'Y', '--..': 'Z',
    '-----': '0', '.----': '1', '..---': '2', '...--': '3', '....-': '4',
    '.....': '5', '-....': '6', '--...': '7', '---..': '8', '----.': '9',
    '.-.-.-': '.', '--..--': ',', '..--..': '?', '.----.': "'", '-.-.--': '!',
    '-..-.': '/', '-.--.': '(', '-.--.-': ')', '---...': ':', '-.-.-.': ';',
    '-...-': '=', '.-.-.': '+', '-....-': '-', '..--.-': '_', '.-..-.': '"',
    '...-..-': '$', '.--.-.': '@',
  };

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  function goertzelMagnitude(samples, sampleRate, targetFreq) {
    const n = samples.length;
    if (!n) return 0;
    const k = Math.round((n * targetFreq) / sampleRate);
    const omega = (2 * Math.PI * k) / n;
    const cosine = Math.cos(omega);
    const coeff = 2 * cosine;
    let q0 = 0;
    let q1 = 0;
    let q2 = 0;
    for (let i = 0; i < n; i++) {
      q0 = coeff * q1 - q2 + samples[i];
      q2 = q1;
      q1 = q0;
    }
    const real = q1 - q2 * cosine;
    const imag = q2 * Math.sin(omega);
    return Math.sqrt(real * real + imag * imag) / n;
  }

  class CwDecoder {
    constructor(opts = {}) {
      this.sampleRate = Number(opts.sampleRate) || 48000;
      this.blockMs = 8;
      this.blockSize = Math.max(32, Math.round(this.sampleRate * this.blockMs / 1000));
      this.pitchHz = clamp(Number(opts.pitchHz) || 600, 300, 900);
      this.targetPitchHz = clamp(Number(opts.targetPitchHz || opts.pitchHz) || 600, 300, 900);
      this.detectedPitchHz = this.pitchHz;
      this.toneConfidence = 0;
      this._lastToneAt = -Infinity;
      this._lastToneScan = -Infinity;
      this.autoPitch = opts.autoPitch !== false;
      this.autoTrack = opts.autoTrack !== false;
      this.initialWpm = clamp(Number(opts.initialWpm) || 20, 6, 48);
      this.onChar = typeof opts.onChar === 'function' ? opts.onChar : () => {};
      this.onSpace = typeof opts.onSpace === 'function' ? opts.onSpace : () => {};
      this.onStatus = typeof opts.onStatus === 'function' ? opts.onStatus : () => {};
      this.onPitch = typeof opts.onPitch === 'function' ? opts.onPitch : () => {};
      this.onTune = typeof opts.onTune === 'function' ? opts.onTune : () => {};

      this._initialUnit = clamp(1200 / this.initialWpm, 20, 240);
      this.unitMs = this._initialUnit;
      this._block = new Float32Array(this.blockSize);
      this._blockPos = 0;
      this._blockCount = 0;
      this._noiseFloor = 0.0005;
      this._signalPeak = 0;
      this._toneLen = Math.max(1024, Math.round(this.sampleRate * 0.045));
      this._toneRing = new Float32Array(this._toneLen);
      this._tonePos = 0;
      this._toneFilled = 0;
      this._lastStatus = 0;
      this._clockMs = 0;

      this._tone = false;
      this._rawTone = false;
      this._pendingTone = null;
      this._pendingCount = 0;
      this._stateStartedAt = 0;
      this._sinceLastMark = 0;
      this._charGapPending = false;
      this._code = '';
      this._charMarks = [];
      this._lastWasSpace = true;
      this._recentMarks = [];
      this._lastMag = 0;
      this.signals = [];
    }

    setPitch(hz) {
      const p = clamp(Number(hz) || this.pitchHz, 300, 900);
      if (Math.abs(p - this.pitchHz) < 1) return;
      this.pitchHz = p;
    }

    setTargetPitch(hz) {
      const p = clamp(Number(hz) || this.targetPitchHz, 300, 900);
      if (Math.abs(p - this.targetPitchHz) >= 1) {
        this.targetPitchHz = p;
        // Sans ton actif, on recentre immédiatement le filtre sur la
        // nouvelle référence ; avec un ton actif, l'AFC garde la main.
        if (this.toneConfidence === 0) this.pitchHz = p;
      }
    }

    setSpeed(wpm) {
      const w = clamp(Number(wpm) || 20, 6, 48);
      this.unitMs = clamp(1200 / w, 20, 240);
    }

    reset() {
      this._blockPos = 0;
      this._noiseFloor = 0.0005;
      this._signalPeak = 0;
      this._tonePos = 0;
      this._toneFilled = 0;
      this._lastToneAt = -Infinity;
      this._lastToneScan = -Infinity;
      this.detectedPitchHz = this.pitchHz;
      this.toneConfidence = 0;
      this._tone = false;
      this._rawTone = false;
      this._pendingTone = null;
      this._pendingCount = 0;
      this._stateStartedAt = 0;
      this._sinceLastMark = 0;
      this._charGapPending = false;
      this._code = '';
      this._charMarks = [];
      this._lastWasSpace = true;
      this._recentMarks = [];
      this.signals = [];
      this.pitchHz = this.targetPitchHz;
      this.detectedPitchHz = this.targetPitchHz;
      this.unitMs = this._initialUnit;
      this._blockCount = 0;
      this._clockMs = 0;
    }

    pushSamples(samples) {
      if (!samples || !samples.length) return;
      const arr = samples instanceof Float32Array ? samples : Float32Array.from(samples);
      for (let i = 0; i < arr.length; i++) {
        const v = arr[i];
        this._toneRing[this._tonePos] = v;
        this._tonePos = (this._tonePos + 1) % this._toneLen;
        if (this._toneFilled < this._toneLen) this._toneFilled += 1;
        this._block[this._blockPos++] = v;
        if (this._blockPos >= this.blockSize) {
          this._blockPos = 0;
          this._processBlock(this._block);
        }
      }
    }

    _processBlock(block) {
      const mag = goertzelMagnitude(block, this.sampleRate, this.pitchHz);
      this._lastMag = mag;
      this._blockCount += 1;
      this._clockMs += this.blockMs;

      // Détection à hystérésis, avec plancher de bruit ancré au pic de
      // signal : les blocs de bord de manipulation ne peuvent plus faire
      // monter le plancher jusqu'à étouffer le signal.
      const threshold = Math.max(this._noiseFloor * 3.5, 0.0025);
      const rawTone = mag > threshold;
      if (rawTone) {
        this._signalPeak = Math.max(mag, this._signalPeak * 0.995);
      } else {
        this._noiseFloor = this._noiseFloor * 0.95 + mag * 0.05;
        if (this._signalPeak > 0) {
          this._noiseFloor = Math.min(this._noiseFloor, this._signalPeak / 7);
        }
      }
      this._rawTone = rawTone;

      // Un bloc isolé ne suffit pas à changer d'état : le bruit et les
      // transitoires de manipulation produisent sinon des marques fantômes.
      if (rawTone === this._tone) {
        this._pendingTone = null;
        this._pendingCount = 0;
        if (!rawTone) {
          this._sinceLastMark += this.blockMs;
          this._maybeFinalizeOnSilence();
        }
      } else {
        if (this._pendingTone === rawTone) this._pendingCount += 1;
        else { this._pendingTone = rawTone; this._pendingCount = 1; }
        if (this._pendingCount >= 2) {
          this._onStateChange(rawTone);
          this._pendingTone = null;
          this._pendingCount = 0;
        } else if (!this._tone) {
          this._sinceLastMark += this.blockMs;
          this._maybeFinalizeOnSilence();
        }
      }

      if (this.autoPitch) this._estimateTone();
      if (this._clockMs - this._lastStatus >= 240) {
        this._lastStatus = this._clockMs;
        this.onStatus({
          wpm: Math.round(1200 / this.unitMs),
          pitchHz: this.pitchHz,
          targetPitchHz: this.targetPitchHz,
          detectedPitchHz: this.detectedPitchHz,
          offsetHz: this.detectedPitchHz - this.targetPitchHz,
          confidence: this.toneConfidence,
          tone: this._tone,
          level: this._lastMag,
          signals: this.signals,
        });
      }
    }

    _onStateChange(toneNow) {
      const elapsed = this._clockMs - this._stateStartedAt;
      if (this._tone) {
        // Fin d'une marque.
        if (elapsed >= 8) this._observeMark(elapsed);
        this._sinceLastMark = 0;
        this._charGapPending = false;
      } else {
        // Début d'une marque : le silence précédent a déjà été traité.
        this._sinceLastMark = 0;
        this._charGapPending = false;
      }
      this._tone = toneNow;
      this._stateStartedAt = this._clockMs;
    }

    _observeMark(ms) {
      const before = this.unitMs;
      const isDash = ms > before * 2.5;
      this._charMarks.push(ms);
      // Seules les marques plausibles comme points alimentent l'unité.
      const plausible = !isDash && ms >= Math.max(8, before * 0.35) && ms <= 600;
      if (plausible) {
        this._recentMarks.push(ms);
        if (this._recentMarks.length > 8) this._recentMarks.shift();
        const shortest = Math.min(...this._recentMarks);
        // Convergence plus franche que l'ancienne EMA : une vitesse
        // initiale fausse doit pouvoir se corriger dès les premiers points.
        this.unitMs = clamp(before * 0.45 + shortest * 0.55, 20, 240);
      }
      this._reclassifyCharacter();
    }

    _reclassifyCharacter() {
      const unit = this.unitMs;
      this._code = this._charMarks.map((ms) => (ms > unit * 2.5 ? '-' : '.')).join('');
    }

    _maybeFinalizeOnSilence() {
      const unit = this.unitMs;
      if (this._code && !this._charGapPending && this._sinceLastMark > unit * 2.1) {
        this._finishChar();
        this._charGapPending = true;
      }
      if (this._charGapPending && this._sinceLastMark > unit * 5) {
        if (!this._lastWasSpace) {
          this._lastWasSpace = true;
          this.onSpace();
        }
        this._charGapPending = false;
        this._sinceLastMark = -Infinity;
      }
    }

    _finishChar() {
      if (!this._code) return;
      const code = this._code;
      this._code = '';
      this._charMarks = [];
      const ch = MORSE_TABLE[code] || '?';
      this._lastWasSpace = false;
      this.onChar(ch);
    }

    _estimateTone() {
      if (this._toneFilled < this._toneLen) return;
      if (this._clockMs - this._lastToneScan < 140) return;
      this._lastToneScan = this._clockMs;
      const n = this._toneLen;
      const window = new Float32Array(n);
      const start = (this._tonePos - n + this._toneLen) % this._toneLen;
      for (let i = 0; i < n; i++) window[i] = this._toneRing[(start + i) % this._toneLen];

      let bestFreq = this.pitchHz;
      let bestMag = 0;
      const magnitudes = [];
      for (let f = 300; f <= 1200; f += 5) {
        const m = goertzelMagnitude(window, this.sampleRate, f);
        magnitudes.push({ f, m });
        if (m > bestMag) { bestMag = m; bestFreq = f; }
      }
      if (!Number.isFinite(bestMag) || bestMag < 0.003) {
        this.toneConfidence = 0;
        this.signals = [];
      } else {
        const sortedMags = magnitudes.map((x) => x.m).sort((a, b) => a - b);
        const med = sortedMags[Math.floor(sortedMags.length / 2)] || 0;
        const confidence = med > 0 ? bestMag / med : 0;
        // Pics multiples : le premier est le signal principal, les suivants
        // peuvent alimenter un second canal CW dans la même bande audio.
        const peaks = [];
        for (const p of magnitudes.slice().sort((a, b) => b.m - a.m)) {
          if (p.m < 0.003) break;
          if (peaks.every((x) => Math.abs(x.f - p.f) >= 80)) {
            peaks.push({ f: p.f, m: p.m, confidence: med > 0 ? p.m / med : 0 });
          }
          if (peaks.length >= 4) break;
        }
        this.signals = peaks;
        // Interpolation parabolique autour du maximum principal.
        let idx = 0;
        for (let i = 0; i < magnitudes.length; i++) if (magnitudes[i].f === bestFreq) { idx = i; break; }
        if (idx > 0 && idx < magnitudes.length - 1) {
          const y0 = magnitudes[idx - 1].m;
          const y1 = magnitudes[idx].m;
          const y2 = magnitudes[idx + 1].m;
          const den = y0 - 2 * y1 + y2;
          if (Math.abs(den) > 1e-12) {
            const delta = 0.5 * (y0 - y2) / den;
            bestFreq += clamp(delta, -1, 1) * 5;
          }
        }
        if (confidence >= 3.2) {
          const old = this.detectedPitchHz;
          this.detectedPitchHz = Math.abs(bestFreq - old) > 80
            ? bestFreq
            : old * 0.55 + bestFreq * 0.45;
          this.toneConfidence = Math.min(1, confidence / 8);
          this._lastToneAt = this._clockMs;
          if (this.autoTrack && Math.abs(this.detectedPitchHz - this.targetPitchHz) <= 250) {
            this.pitchHz = clamp(this.detectedPitchHz, 300, 900);
          }
          this.onPitch(this.detectedPitchHz);
        } else {
          this.toneConfidence = 0;
        }
      }
      if (this._clockMs - this._lastToneAt > 700) this.toneConfidence = 0;
      this.onTune({
        detectedPitchHz: this.detectedPitchHz,
        targetPitchHz: this.targetPitchHz,
        offsetHz: this.detectedPitchHz - this.targetPitchHz,
        confidence: this.toneConfidence,
        active: this.toneConfidence > 0,
      });
    }

  }

  return { CwDecoder, goertzelMagnitude, MORSE_TABLE };
});
