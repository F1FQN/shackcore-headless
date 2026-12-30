'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { generateAudio, RttyDecoder, encodeBaudot, demodulatedText, sidebandForFreq, normalizeBaud, normalizeShift, RTTY_BAUD_RATES, RTTY_SHIFTS } = require('../public/rtty-codec');

function decode(audio, { reverse = false, noise = 0, baud = 45.45, markHz = 2295, spaceHz = 2125, profile = 'auto' } = {}) {
  let samples = audio;
  if (noise) {
    samples = new Float32Array(audio.length);
    for (let i = 0; i < samples.length; i++) samples[i] = audio[i] + (Math.random() * 2 - 1) * noise;
  }
  let out = '';
  const dec = new RttyDecoder({ sampleRate: 48000, reverse, baud, markHz, spaceHz, profile, onChar: (c) => { out += c; } });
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

test('RTTY : bauds et shifts étendus décodés', () => {
  const cases = [
    [45.45, 850, 800, true], [50, 200, 800, false], [75, 425, 1585, true],
    [75, 850, 2210, false], [100, 850, 800, true], [110, 850, 2210, false],
    [150, 850, 800, true], [200, 850, 2210, false], [300, 850, 2085, true],
  ];
  for (const [baud, shift, center, reverse] of cases) {
    const markHz = center + shift / 2;
    const spaceHz = center - shift / 2;
    const audio = generateAudio('CQ TEST 123', { sampleRate: 48000, baud, markHz, spaceHz, reverse }).samples;
    assert.equal(decode(audio, { baud, markHz, spaceHz, reverse }), 'CQ TEST 123', `${baud} Bd / ${shift} Hz`);
  }
});

test('RTTY : toutes les combinaisons annoncées décodent aux centres extrêmes', () => {
  for (const center of [800, 2210]) {
    for (const baud of RTTY_BAUD_RATES) {
      for (const shift of RTTY_SHIFTS) {
        if (baud === 45.45 && shift === 170) continue;
        for (const reverse of [false, true]) {
          const markHz = center + shift / 2;
          const spaceHz = center - shift / 2;
          const audio = generateAudio('CQ TEST 123', { sampleRate: 48000, baud, markHz, spaceHz, reverse }).samples;
          assert.equal(decode(audio, { baud, markHz, spaceHz, reverse }), 'CQ TEST 123', `${baud} Bd / ${shift} Hz / centre ${center} Hz / ${reverse ? 'LSB' : 'USB'}`);
        }
      }
    }
  }
});

test('RTTY : normalisation des bauds et shifts étendus', () => {
  assert.deepEqual(RTTY_BAUD_RATES, [45.45, 50, 75, 100, 110, 150, 200, 300]);
  assert.deepEqual(RTTY_SHIFTS, [170, 200, 425, 850]);
  assert.equal(normalizeBaud('75'), 75);
  assert.equal(normalizeBaud(999), 45.45);
  assert.equal(normalizeShift('850'), 850);
  assert.equal(normalizeShift(999), 170);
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
