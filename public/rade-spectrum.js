'use strict';
/*---------------------------------------------------------------------------
  rade-spectrum.js

  Étallonnage des deux spectromètres de la fenêtre FreeDV RADEv1 :
    - spectre du microphone (émission) ;
    - spectre de la bande reçue (audio SSB démodulé, 0-4 kHz).

  Le module est volontairement sans dépendance : il est chargé comme script
  classique par index.html et utilisable tel quel par les tests Node.

  Références de calibrage (voir docs/rade-spectrum.md) :
    - FreeDV-036, « Radio Autoencoder (RADE) Introduction and Operator Guide »,
      D. Rowe VK5DGR, 29/11/2026 : RADE V1 = 30 porteuses OFDM, 99 % de la
      puissance dans 2000 Hz (limité par le filtre SSB), PAPR 4,5 dB,
      latence 120 ms, ±50 Hz, SNR minimal -3 dB (AWGN) / 0 dB (fading).
    - rade_c (rade_dsp.h) : 30 porteuses espacées de 50 Hz, de 750 à 2200 Hz,
      modem 8 kHz, parole 16 kHz.
    - FreeDV GUI : cible du leveler micro -26 LUFS (soit ≈ -23 dBFS RMS),
      limiteur à -1,5 dBFS.

  Convention de niveau : 0 dBFS = sinusoïde pleine échelle. Le spectre est
  calculé par FFT de Hann, normalisée pour qu'une sinusoïde pleine échelle
  centrée sur un bin lise 0 dBFS. La puissance intégrée sur une bande est
  normalisée par la puissance de la fenêtre, donc l'intégrale du spectre
  reproduit le niveau RMS du signal.
---------------------------------------------------------------------------*/

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RadeSpectrum = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SPEC = Object.freeze({
    // Waveform RADE V1 (rade_dsp.h + FreeDV-036).
    carriers: 30,
    carrierSpacingHz: 50,
    bandLowHz: 750,
    bandHighHz: 2200,
    bandCenterHz: 1475,
    occupiedHz: 1450,          // première à dernière porteuse
    rf99BandwidthHz: 2000,     // 99 % de la puissance, filtre SSB inclus
    paprDb: 4.5,
    latencyMs: 120,
    maxOffsetHz: 50,           // ±50 Hz (FreeDV-036, tableau 1)
    minSnrDb: -3,              // AWGN
    fadingMinSnrDb: 0,         // canal à évanouissements
    goodSnrDb: 6,              // marge confortable (repère d'exploitation)
    modemRateHz: 8000,
    speechRateHz: 16000,
    speechBandwidthHz: 8000,

    // Micro / codec : FreeDV règle le leveler sur -26 LUFS.
    micTargetLufs: -26,
    micRmsTargetDb: -23,       // ≈ -26 LUFS pour une parole
    micRmsMinDb: -28,          // zone verte
    micRmsMaxDb: -18,
    micWarmDb: -18,            // au-dessus : trop fort (ambre)
    micHotDb: -10,             // au-dessus : très fort (rouge)
    micLowDb: -38,             // en dessous : très faible (rouge)
    micClipDb: -0.5,

    // Affichage.
    spectrumFloorDb: -100,
    spectrumTopDb: 0,
    micDisplayMaxHz: 8000,
    rxDisplayMaxHz: 4000,
    micLowHz: 300,             // bande voix utile
    micHighHz: 3400,
  });

  const HANN_CACHE = new Map();

  function hannWindow(n) {
    let w = HANN_CACHE.get(n);
    if (w) return w;
    w = new Float64Array(n);
    for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    HANN_CACHE.set(n, w);
    return w;
  }

  function isPowerOfTwo(n) {
    return n > 1 && (n & (n - 1)) === 0;
  }

  // FFT radix-2 en place (réels/imaginaires séparés), taille puissance de 2.
  function fft(re, im) {
    const n = re.length;
    if (!isPowerOfTwo(n)) throw new Error('FFT size must be a power of two');
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        let t = re[i]; re[i] = re[j]; re[j] = t;
        t = im[i]; im[i] = im[j]; im[j] = t;
      }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (-2 * Math.PI) / len;
      const wr = Math.cos(ang);
      const wi = Math.sin(ang);
      const half = len >> 1;
      for (let i = 0; i < n; i += len) {
        let cr = 1;
        let ci = 0;
        for (let k = 0; k < half; k++) {
          const ar = re[i + k];
          const ai = im[i + k];
          const br = re[i + k + half] * cr - im[i + k + half] * ci;
          const bi = re[i + k + half] * ci + im[i + k + half] * cr;
          re[i + k] = ar + br;
          im[i + k] = ai + bi;
          re[i + k + half] = ar - br;
          im[i + k + half] = ai - bi;
          const ncr = cr * wr - ci * wi;
          ci = cr * wi + ci * wr;
          cr = ncr;
        }
      }
    }
  }

  function dbFromAmplitude(a) {
    return a > 0 ? 20 * Math.log10(a) : SPEC.spectrumFloorDb;
  }

  /**
   * Calcule le spectre d'un bloc temporel.
   * @param {ArrayLike<number>} samples échantillons [-1, 1]
   * @param {number} sampleRate fréquence d'échantillonnage du contexte audio
   * @param {number} fftSize taille FFT (puissance de 2)
   * @returns {{db:Float32Array,power:Float32Array,binHz:number,half:number,
   *            rmsDb:number,peakDb:number,sumW2:number}}
   */
  function computeSpectrum(samples, sampleRate, fftSize) {
    const n = fftSize || 2048;
    if (!isPowerOfTwo(n)) throw new Error('fftSize must be a power of two');
    const win = hannWindow(n);
    const re = new Float64Array(n);
    const im = new Float64Array(n);
    let sumW = 0;
    let sumW2 = 0;
    let sumSq = 0;
    let peak = 0;
    for (let i = 0; i < n; i++) {
      const s = i < samples.length ? Number(samples[i]) || 0 : 0;
      const w = win[i];
      re[i] = s * w;
      sumW += w;
      sumW2 += w * w;
      sumSq += s * s;
      const a = Math.abs(s);
      if (a > peak) peak = a;
    }
    fft(re, im);
    const half = n >> 1;
    const db = new Float32Array(half);
    const power = new Float32Array(half);
    const amplitudeScale = 2 / sumW; // sinusoïde pleine échelle -> 0 dBFS
    db[0] = SPEC.spectrumFloorDb;
    for (let k = 1; k < half; k++) {
      const p = re[k] * re[k] + im[k] * im[k];
      power[k] = p;
      db[k] = p > 0 ? dbFromAmplitude(Math.sqrt(p) * amplitudeScale) : SPEC.spectrumFloorDb;
    }
    return {
      db,
      power,
      binHz: sampleRate / n,
      half,
      rmsDb: dbFromAmplitude(Math.sqrt(sumSq / n)),
      peakDb: dbFromAmplitude(peak),
      sumW2,
    };
  }

  function binForHz(hz, sampleRate, fftSize) {
    return Math.round((hz * fftSize) / sampleRate);
  }

  /**
   * Puissance intégrée dans [lowHz, highHz], en dBFS (0 dBFS = sinusoïde
   * pleine échelle). Les deux moitiés du spectre réel sont prises en compte.
   */
  function bandPowerDb(spectrum, sampleRate, lowHz, highHz) {
    const fftSize = spectrum.half * 2;
    const k0 = Math.max(1, Math.ceil((lowHz * fftSize) / sampleRate));
    const k1 = Math.min(spectrum.half - 1, Math.floor((highHz * fftSize) / sampleRate));
    let sum = 0;
    for (let k = k0; k <= k1; k++) sum += spectrum.power[k];
    const p = (2 * sum) / (fftSize * spectrum.sumW2);
    return p > 0 ? 10 * Math.log10(p) : SPEC.spectrumFloorDb;
  }

  /** Puissance moyenne par bin d'une bande (pour estimer un plancher de bruit). */
  function bandPowerPerBin(spectrum, sampleRate, lowHz, highHz) {
    const fftSize = spectrum.half * 2;
    const k0 = Math.max(1, Math.ceil((lowHz * fftSize) / sampleRate));
    const k1 = Math.min(spectrum.half - 1, Math.floor((highHz * fftSize) / sampleRate));
    const count = Math.max(1, k1 - k0 + 1);
    let sum = 0;
    for (let k = k0; k <= k1; k++) sum += spectrum.power[k];
    return (2 * sum) / (fftSize * spectrum.sumW2) / count;
  }

  function formatDb(v, digits = 1) {
    if (!Number.isFinite(v)) return '—';
    const d = Math.abs(v) < 0.05 ? 0 : v;
    return (d > 0 ? '+' : '') + d.toFixed(digits) + ' dB';
  }

  function formatDbfs(v, digits = 1) {
    if (!Number.isFinite(v)) return '—';
    const d = Math.abs(v) < 0.05 ? 0 : v;
    return (d > 0 ? '+' : '') + d.toFixed(digits) + ' dBFS';
  }

  /** Niveau micro : cible -26 LUFS ≈ -23 dBFS RMS. */
  function classifyMic(rmsDb, peakDb) {
    if (!Number.isFinite(rmsDb) || !Number.isFinite(peakDb)) {
      return { level: 'idle', label: 'MICRO INACTIF' };
    }
    if (peakDb >= SPEC.micClipDb) return { level: 'bad', label: 'SURCHARGE' };
    if (rmsDb >= SPEC.micHotDb) return { level: 'bad', label: 'NIVEAU TRÈS FORT' };
    if (rmsDb > SPEC.micRmsMaxDb) return { level: 'warn', label: 'NIVEAU FORT' };
    if (rmsDb >= SPEC.micRmsMinDb) return { level: 'ok', label: 'NIVEAU OPTIMAL' };
    if (rmsDb >= SPEC.micLowDb) return { level: 'warn', label: 'NIVEAU FAIBLE' };
    return { level: 'bad', label: 'NIVEAU TRÈS FAIBLE' };
  }

  /** SNR RADE V1 : -3 dB AWGN, 0 dB en fading, +6 dB = marge confortable. */
  function classifySnr(snrDb) {
    if (!Number.isFinite(snrDb)) return { level: 'idle', label: 'SNR —' };
    if (snrDb >= SPEC.goodSnrDb) return { level: 'ok', label: 'SNR CONFORTABLE' };
    if (snrDb >= SPEC.minSnrDb) return { level: 'warn', label: 'SNR LIMITE' };
    return { level: 'bad', label: 'SOUS LE SEUIL SNR' };
  }

  /** Décalage de fréquence : acquisition RADE V1 dans ±50 Hz. */
  function classifyOffset(offsetHz) {
    if (!Number.isFinite(offsetHz)) return { level: 'idle', label: 'OFFSET —' };
    if (Math.abs(offsetHz) > SPEC.maxOffsetHz) return { level: 'bad', label: 'DÉCALAGE HORS ±50 Hz' };
    return { level: 'ok', label: 'OFFSET CONFORME' };
  }

  /**
   * Verdict global de la voie reçue.
   * @param {{enabled:boolean,sync:boolean,snrDb:number,offsetHz:number,
   *          bandSnrDb:number}} s
   */
  function classifyRx(s) {
    const state = s || {};
    if (!state.enabled) return { level: 'idle', label: 'RADE INACTIF' };
    if (state.sync) {
      const off = classifyOffset(Number(state.offsetHz));
      if (off.level === 'bad') return off;
      const snr = classifySnr(Number(state.snrDb));
      return snr;
    }
    if (Number.isFinite(state.bandSnrDb) && state.bandSnrDb >= 3) {
      return { level: 'warn', label: 'SIGNAL RADE · SYNC…' };
    }
    return { level: 'idle', label: 'AUCUN SIGNAL RADE' };
  }

  /**
   * Estimation indicative du rapport signal/bruit dans la bande RADE, à
   * partir du spectre : énergie de 750-2200 Hz comparée au plancher de bruit
   * mesuré hors bande (100-700 Hz et 2300-3900 Hz). Ce n'est pas le SNR
   * 3 kHz du modem, seulement un indicateur d'occupation spectrale.
   */
  function estimateBandSnr(spectrum, sampleRate) {
    const band = bandPowerDb(spectrum, sampleRate, SPEC.bandLowHz, SPEC.bandHighHz);
    const n1 = bandPowerPerBin(spectrum, sampleRate, 100, 700);
    const n2 = bandPowerPerBin(spectrum, sampleRate, 2300, 3900);
    const noisePerBin = Math.max(1e-20, Math.min(n1, n2));
    const bandBins = Math.max(
      1,
      Math.round(((SPEC.bandHighHz - SPEC.bandLowHz) * (spectrum.half * 2)) / sampleRate)
    );
    if (band < -90) return SPEC.spectrumFloorDb;
    const bandPerBin = Math.pow(10, band / 10) / bandBins;
    const ratio = bandPerBin / Math.max(noisePerBin, 1e-18);
    return Math.min(40, 10 * Math.log10(Math.max(1e-12, ratio)));
  }

  return {
    SPEC,
    hannWindow,
    fft,
    computeSpectrum,
    binForHz,
    bandPowerDb,
    bandPowerPerBin,
    estimateBandSnr,
    classifyMic,
    classifySnr,
    classifyOffset,
    classifyRx,
    formatDb,
    formatDbfs,
  };
});
