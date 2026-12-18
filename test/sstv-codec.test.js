'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { encodeSstv, SstvDecoder } = require('../public/sstv-codec');

function testImage(w, h) {
  const rgb = new Uint8ClampedArray(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 3;
      rgb[o] = Math.round((x / w) * 255);
      rgb[o + 1] = Math.round((y / h) * 255);
      rgb[o + 2] = 128;
    }
  }
  return rgb;
}

function roundTrip(id, sampleRate = 48000) {
  const src = testImage(160, 120);
  const enc = encodeSstv(src, 160, 120, id, { sampleRate, amplitude: 0.5 });
  let image = null;
  const dec = new SstvDecoder({ sampleRate, onImage: (img) => { image = img; } });
  for (let i = 0; i < enc.samples.length; i += 512) {
    dec.pushSamples(enc.samples.subarray(i, Math.min(enc.samples.length, i + 512)));
  }
  return { enc, image };
}

test('SSTV Martin M1 : VIS et image décodés à 48 kHz', () => {
  const { enc, image } = roundTrip('M1');
  assert.ok(enc.durationSec > 100);
  assert.ok(image);
  assert.equal(image.mode, 'M1');
  assert.equal(image.width, 320);
  assert.equal(image.height, 256);
  assert.ok(image.rgb.some((v) => v > 30));
});

test('SSTV PD-120 : image 640 × 496 décodée', () => {
  const { image } = roundTrip('PD120');
  assert.ok(image);
  assert.equal(image.mode, 'PD120');
  assert.equal(image.width, 640);
  assert.equal(image.height, 496);
});

test('SSTV modes : dimensions et code VIS cohérents', () => {
  const { MODES, VIS_OF } = require('../public/sstv-codec');
  for (const id of ['M1', 'M2', 'R36', 'R72', 'PD90', 'PD120', 'PD180']) {
    assert.ok(MODES[id], id);
    assert.ok(Number.isInteger(VIS_OF[id]), id);
  }
});

test('SSTV Robot 36 : image couleur complète décodée', () => {
  const { image } = roundTrip('R36');
  assert.ok(image);
  assert.equal(image.mode, 'R36');
  assert.equal(image.width, 320);
  assert.equal(image.height, 240);
  const colors = new Set();
  for (let i = 0; i < image.rgb.length; i += 3) {
    colors.add(`${image.rgb[i]},${image.rgb[i + 1]},${image.rgb[i + 2]}`);
    if (colors.size > 20) break;
  }
  assert.ok(colors.size > 5);
});

test('SSTV Robot : durées compatibles OpenX6X00', () => {
  const { encodeSstv } = require('../public/sstv-codec');
  const empty = new Uint8ClampedArray(320 * 240 * 3);
  assert.ok(Math.abs(encodeSstv(empty, 320, 240, 'R36', { sampleRate: 12000 }).durationSec - 36.91) < 0.02);
  assert.ok(Math.abs(encodeSstv(empty, 320, 240, 'R72', { sampleRate: 12000 }).durationSec - 72.91) < 0.02);
});
