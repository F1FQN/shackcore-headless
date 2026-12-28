/*
 * ShackCore — traitement de la voix avant émission.
 *
 * Trois profils :
 *   standard : voix originale, aucun traitement (chemin sec) ;
 *   locale   : voix de studio, chaleureuse et contrôlée ;
 *   dx       : présence et compression plus agressives pour le DX.
 *
 * Les deux branches traitées restent connectées en permanence : le changement
 * de profil ne fait que croiser les gains, ce qui évite les clics de commutation.
 */
(function initVoiceProcessor(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.ShackCoreVoiceProcessor = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function createApi() {
  'use strict';

  const PROFILE_ORDER = ['standard', 'locale', 'dx'];

  // Les fréquences sont en Hz, les gains en dB, les seuils et rapports selon
  // l'API Web Audio. La bande passante finale reste celle de l'IC-7300 SSB.
  const PROFILES = {
    standard: {
      bypass: true,
    },
    locale: {
      label: 'LOCALE',
      makeup: 1.0,
      hpf: 90,
      shelf: { frequency: 240, gain: 1.5 },
      mid: { frequency: 320, gain: -2, q: 1.0 },
      presence1: { frequency: 2900, gain: 3, q: 1.0 },
      presence2: { frequency: 1200, gain: 0, q: 0.7 },
      lpf: 2900,
      compressor: { threshold: -20, knee: 2.5, ratio: 3, attack: 0.008, release: 0.12 },
      softClip: 0.85,
      limiter: { threshold: -1.5, knee: 0, ratio: 20, attack: 0.003, release: 0.05 },
    },
    dx: {
      label: 'DX',
      makeup: 1.0,
      hpf: 160,
      shelf: { frequency: 240, gain: 0 },
      mid: { frequency: 350, gain: -3.5, q: 0.8 },
      presence1: { frequency: 2000, gain: 3, q: 1.0 },
      presence2: { frequency: 2600, gain: 6, q: 0.9 },
      lpf: 2900,
      compressor: { threshold: -22, knee: 2, ratio: 5, attack: 0.003, release: 0.08 },
      softClip: 0.8,
      limiter: { threshold: -1.5, knee: 0, ratio: 20, attack: 0.003, release: 0.05 },
    },
  };

  function createSoftClipCurve(threshold) {
    const size = 2049;
    const curve = new Float32Array(size);
    const t = Math.max(0.05, Math.min(0.99, Number(threshold) || 0.8));
    const range = 1 - t;
    for (let i = 0; i < size; i += 1) {
      const x = (i / (size - 1)) * 2 - 1;
      const a = Math.abs(x);
      curve[i] = a <= t
        ? x
        : Math.sign(x) * (t + range * Math.tanh((a - t) / range));
    }
    return curve;
  }

  const curves = new Map();

  function biquad(ctx, type, options) {
    const node = ctx.createBiquadFilter();
    node.type = type;
    if (options.frequency != null) node.frequency.value = options.frequency;
    if (options.q != null) node.Q.value = options.q;
    if (options.gain != null) node.gain.value = options.gain;
    return node;
  }

  function compressor(ctx, options) {
    const node = ctx.createDynamicsCompressor();
    node.threshold.value = options.threshold;
    node.knee.value = options.knee;
    node.ratio.value = options.ratio;
    node.attack.value = options.attack;
    node.release.value = options.release;
    return node;
  }

  function buildBranch(ctx, config, input, output) {
    const hpf = biquad(ctx, 'highpass', { frequency: config.hpf, q: 0.707 });
    const shelf = biquad(ctx, 'lowshelf', config.shelf);
    const mid = biquad(ctx, 'peaking', { ...config.mid, q: config.mid.q });
    const presence1 = biquad(ctx, 'peaking', config.presence1);
    const presence2 = biquad(ctx, 'peaking', config.presence2);
    const lpf = biquad(ctx, 'lowpass', { frequency: config.lpf, q: 0.707 });
    const comp = compressor(ctx, config.compressor);
    const clip = ctx.createWaveShaper();
    const clipKey = String(config.softClip);
    if (!curves.has(clipKey)) curves.set(clipKey, createSoftClipCurve(config.softClip));
    clip.curve = curves.get(clipKey);
    clip.oversample = '4x';
    const limiter = compressor(ctx, config.limiter);
    const makeup = ctx.createGain();
    makeup.gain.value = config.makeup;
    const branchGain = ctx.createGain();
    branchGain.gain.value = 0;

    input.connect(hpf);
    hpf.connect(shelf);
    shelf.connect(mid);
    mid.connect(presence1);
    presence1.connect(presence2);
    presence2.connect(lpf);
    lpf.connect(comp);
    comp.connect(makeup);
    makeup.connect(clip);
    clip.connect(limiter);
    limiter.connect(branchGain);
    branchGain.connect(output);
    return branchGain;
  }

  function build(ctx, initialProfile = 'standard') {
    if (!ctx) throw new Error('AudioContext requis');
    const input = ctx.createGain();
    const output = ctx.createGain();
    const dry = ctx.createGain();
    dry.gain.value = 1;
    input.connect(dry);
    dry.connect(output);
    const branches = {
      locale: buildBranch(ctx, PROFILES.locale, input, output),
      dx: buildBranch(ctx, PROFILES.dx, input, output),
    };
    const chain = {
      ctx,
      input,
      output,
      dry,
      branches,
      profile: 'standard',
    };
    setProfile(chain, initialProfile, { immediate: true });
    return chain;
  }

  function setProfile(chain, profile, options = {}) {
    if (!chain || !chain.ctx) return;
    const target = PROFILE_ORDER.includes(profile) ? profile : 'standard';
    if (chain.profile === target && !options.immediate) return;
    const now = chain.ctx.currentTime;
    const gains = [
      [chain.dry.gain, target === 'standard' ? 1 : 0],
      [chain.branches.locale.gain, target === 'locale' ? 1 : 0],
      [chain.branches.dx.gain, target === 'dx' ? 1 : 0],
    ];
    for (const [param, value] of gains) {
      try {
        param.cancelScheduledValues(now);
        if (options.immediate) param.value = value;
        else param.setTargetAtTime(value, now, 0.012);
      } catch (_) {
        param.value = value;
      }
    }
    chain.profile = target;
  }

  return {
    PROFILE_ORDER,
    PROFILES,
    createSoftClipCurve,
    build,
    setProfile,
  };
});
