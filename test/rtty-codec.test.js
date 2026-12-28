'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { generateAudio, RttyDecoder, encodeBaudot, demodulatedText, sidebandForFreq } = require('../public/rtty-codec');

function decode(audio, { reverse = false, noise = 0 } = {}) {
  let samples = audio;
  if (noise) {
    samples = new Float32Array(audio.length);
    for (let i = 0; i < samples.length; i++) samples[i] = audio[i] + (Math.random() * 2 - 1) * noise;
  }
  let out = '';
  const dec = new RttyDecoder({ sampleRate: 48000, reverse, onChar: (c) => { out += c; } });
  for (let i = 0; i < samples.length; i += 512) {
    dec.pushSamples(samples.subarray(i, Math.min(samples.length, i + 512)));
  }
  return out.replace(/[\r\n]+$/, '');
}

test('table Baudot : encodage et décodage aller-retour', () => {
  const { codes } = encodeBaudot('CQ TEST 123');
  assert.equal(demodulatedText(codes).replace(/[\r\n]+$/, ''), 'CQ TEST 123');
});

test('RTTY : audio synthétique décodé', () => {
  assert.equal(decode(generateAudio('CQ TEST').samples), 'CQ TEST');
});

test('RTTY : chiffres et ponctuation', () => {
  assert.equal(decode(generateAudio('HELLO 73 #').samples), 'HELLO 73 #');
});

test('RTTY : polarité inversée', () => {
  assert.equal(decode(generateAudio('CQ TEST', { reverse: true }).samples, { reverse: true }), 'CQ TEST');
});

test('RTTY : résiste à un bruit modéré', () => {
  assert.equal(decode(generateAudio('CQ TEST').samples, { noise: 0.025 }), 'CQ TEST');
});

test('RTTY : côté LSB sous 10 MHz et USB au-dessus, 60 m en USB', () => {
  assert.equal(sidebandForFreq(3_590_000), 'LSB');
  assert.equal(sidebandForFreq(7_040_000), 'LSB');
  assert.equal(sidebandForFreq(5_354_500), 'USB');
  assert.equal(sidebandForFreq(10_000_000), 'USB');
  assert.equal(sidebandForFreq(14_080_000), 'USB');
});

test('RTTY : les profils Flat/Flutter/Selective/Spread/Auto décodent', () => {
  const { RTTY_PROFILES } = require('../public/rtty-codec');
  for (const profile of Object.keys(RTTY_PROFILES)) {
    let out = '';
    const dec = new RttyDecoder({ sampleRate: 48000, profile, onChar: (c) => { out += c; } });
    const audio = generateAudio('CQ TEST 73').samples;
    for (let i = 0; i < audio.length; i += 512) dec.pushSamples(audio.subarray(i, Math.min(audio.length, i + 512)));
    assert.equal(out.replace(/[\r\n]+$/, ''), 'CQ TEST 73', profile);
  }
});
