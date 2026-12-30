'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { CwDecoder } = require('../public/cw-decoder');

const MORSE = {
  A: '.-', C: '-.-.', E: '.', H: '....', L: '.-..', O: '---', Q: '--.-',
  S: '...', T: '-', X: '-..-', '7': '--...', '3': '...--',
};

function synth(text, { sampleRate = 48000, pitch = 600, wpm = 20, noise = 0.001, jitter = 0, fade = 0 } = {}) {
  const unit = 1.2 / wpm;
  const out = [];
  const silence = (sec) => {
    const n = Math.round(sec * sampleRate);
    for (let i = 0; i < n; i++) out.push((Math.random() * 2 - 1) * noise);
  };
  const jittered = (sec) => sec * (1 + (Math.random() * 2 - 1) * jitter);
  const tone = (sec) => {
    const n = Math.round(sec * sampleRate);
    const ramp = Math.max(1, Math.round(0.006 * sampleRate));
    const amp = 0.45 * (1 + fade * Math.sin((out.length / sampleRate) * 2));
    for (let i = 0; i < n; i++) {
      const env = Math.min(1, i / ramp, (n - i) / ramp);
      out.push(env * amp * Math.sin(2 * Math.PI * pitch * i / sampleRate));
    }
  };
  silence(0.35);
  text.split('').forEach((ch, ci) => {
    if (ch === ' ') { silence(unit * 7); return; }
    const code = MORSE[ch];
    if (!code) return;
    for (let i = 0; i < code.length; i++) {
      tone(jittered(unit) * (code[i] === '-' ? 3 : 1));
      if (i < code.length - 1) silence(jittered(unit));
    }
    if (ci < text.length - 1 && text[ci + 1] !== ' ') silence(jittered(unit * 3));
  });
  silence(0.9);
  return Float32Array.from(out);
}

function decode(samples, opts) {
  let out = '';
  const dec = new CwDecoder({
    sampleRate: opts.sampleRate || 48000,
    pitchHz: opts.pitch || 600,
    initialWpm: opts.wpm || 20,
    onChar: (ch) => { out += ch; },
    onSpace: () => { out += ' '; },
  });
  for (let i = 0; i < samples.length; i += 512) {
    dec.pushSamples(samples.subarray(i, Math.min(samples.length, i + 512)));
  }
  return out.trim();
}

test('décode un message CW synthétique à 20 WPM', () => {
  const audio = synth('CQ TEST', { wpm: 20 });
  assert.equal(decode(audio, { wpm: 20 }), 'CQ TEST');
});

test('décode un message CW synthétique à 30 WPM', () => {
  const audio = synth('HELLO 73', { wpm: 30 });
  assert.equal(decode(audio, { wpm: 30 }), 'HELLO 73');
});

test('le décodeur ne confond pas le premier trait avec un point', () => {
  const audio = synth('T', { wpm: 15 });
  assert.equal(decode(audio, { wpm: 15 }), 'T');
});

test('la jauge d’accord mesure le décalage du ton par rapport au pitch cible', () => {
  const audio = synth('Q', { pitch: 780, wpm: 20 });
  let out = '';
  let last = null;
  const dec = new CwDecoder({
    sampleRate: 48000,
    pitchHz: 600,
    targetPitchHz: 600,
    initialWpm: 20,
    onChar: (ch) => { out += ch; },
    onTune: (t) => { if (t.active) last = t; },
  });
  for (let i = 0; i < audio.length; i += 512) {
    dec.pushSamples(audio.subarray(i, Math.min(audio.length, i + 512)));
  }
  assert.equal(out.trim(), 'Q');
  assert.ok(last);
  assert.ok(last.offsetHz > 140 && last.offsetHz < 210, `offset=${last.offsetHz}`);
  assert.equal(last.targetPitchHz, 600);
});

test('reste lisible avec bruit, QSB et vitesse initiale erronée', () => {
  const audio = synth('CQ TEST', { wpm: 20, noise: 0.03, jitter: 0.1, fade: 0.4 });
  assert.equal(decode(audio, { wpm: 40 }), 'CQ TEST');
});

test('l’analyseur CW expose un second pic de tonalité', () => {
  const sr = 48000;
  const audio = new Float32Array(sr * 0.9);
  for (let i = 0; i < audio.length; i++) {
    audio[i] = 0.25 * Math.sin(2 * Math.PI * 600 * i / sr)
      + 0.18 * Math.sin(2 * Math.PI * 1000 * i / sr);
  }
  let last = null;
  const dec = new CwDecoder({
    sampleRate: sr,
    pitchHz: 600,
    targetPitchHz: 600,
    initialWpm: 20,
    onStatus: (st) => { if (st.signals && st.signals.length >= 2) last = st.signals; },
  });
  for (let i = 0; i < audio.length; i += 512) {
    dec.pushSamples(audio.subarray(i, Math.min(audio.length, i + 512)));
  }
  assert.ok(last, 'deux pics attendus');
  assert.ok(last.some((x) => Math.abs(x.f - 600) <= 10), JSON.stringify(last));
  assert.ok(last.some((x) => Math.abs(x.f - 1000) <= 10), JSON.stringify(last));
});
