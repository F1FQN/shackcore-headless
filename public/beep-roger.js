/* Générateur audio du beep de fin d'émission (roger beep).
   Il produit un point CW ou la lettre K, sur la sortie TX du navigateur. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ShackCoreBeepRoger = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // 27 WPM environ : un point = 45 ms, un trait = 3 points.
  const UNIT_SECONDS = 0.045;
  const FREQUENCY = 1000;
  const LEVEL = 0.32;
  const LEAD_SECONDS = 0.01;
  const TAIL_SECONDS = 0.012;

  const PROFILES = Object.freeze({
    beep: Object.freeze([{ on: true, units: 1 }]),
    k: Object.freeze([
      { on: true, units: 3 }, { on: false, units: 1 },
      { on: true, units: 1 }, { on: false, units: 1 },
      { on: true, units: 3 },
    ]),
  });

  function segments(profile) {
    const parts = PROFILES[profile];
    return parts ? parts.map((part) => ({ ...part })) : [];
  }

  function duration(profile) {
    return segments(profile).reduce((total, part) => total + part.units * UNIT_SECONDS, 0);
  }

  /**
   * Programme le beep dans un AudioContext et le branche sur une sortie TX.
   * Renvoie un contrôleur { duration, stop } ou null si le profil est inactif.
   */
  function schedule(ctx, target, profile, options = {}) {
    const parts = segments(profile);
    if (!ctx || !target || !parts.length || typeof ctx.createOscillator !== 'function') return null;

    const unit = Number.isFinite(Number(options.unit)) ? Number(options.unit) : UNIT_SECONDS;
    const frequency = Number.isFinite(Number(options.frequency)) ? Number(options.frequency) : FREQUENCY;
    const level = Number.isFinite(Number(options.level)) ? Number(options.level) : LEVEL;
    const lead = Math.max(0, Number(options.lead) || LEAD_SECONDS);
    const tail = Math.max(0, Number(options.tail) || TAIL_SECONDS);
    const startTime = ctx.currentTime + lead;

    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    if (oscillator.frequency) {
      if (typeof oscillator.frequency.setValueAtTime === 'function') {
        oscillator.frequency.setValueAtTime(frequency, startTime);
      } else {
        oscillator.frequency.value = frequency;
      }
    }
    if (gain.gain) gain.gain.value = 0;

    let cursor = startTime;
    for (const part of parts) {
      const span = part.units * unit;
      if (part.on) {
        const attack = Math.min(0.004, span / 3);
        const release = Math.min(0.006, span / 3);
        gain.gain.setValueAtTime(0, cursor);
        gain.gain.linearRampToValueAtTime(level, cursor + attack);
        gain.gain.setValueAtTime(level, cursor + span - release);
        gain.gain.linearRampToValueAtTime(0, cursor + span);
      }
      cursor += span;
    }

    oscillator.connect(gain);
    gain.connect(target);
    try {
      oscillator.start(startTime);
      oscillator.stop(cursor + tail);
    } catch (_) {}

    let stopped = false;
    return {
      duration: cursor - startTime,
      startTime,
      stop() {
        if (stopped) return;
        stopped = true;
        try { oscillator.stop(); } catch (_) {}
        try { oscillator.disconnect(); } catch (_) {}
        try { gain.disconnect(); } catch (_) {}
      },
    };
  }

  return {
    PROFILES,
    UNIT_SECONDS,
    FREQUENCY,
    LEVEL,
    LEAD_SECONDS,
    TAIL_SECONDS,
    segments,
    duration,
    schedule,
  };
});
