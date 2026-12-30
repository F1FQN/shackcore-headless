'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { CwServerRx } = require('../lib/cw-server-rx');
const { RttyServerRx } = require('../lib/rtty-server-rx');
const { generateAudio } = require('../public/rtty-codec');

function fakeBridge() {
  let listener = null;
  return {
    addPcmListener(fn) { listener = fn; return () => { listener = null; }; },
    stopRxIfIdle() {},
    audioStatus() { return { inputError: '' }; },
    feed(samples) {
      const buf = Buffer.alloc(samples.length * 2);
      for (let i = 0; i < samples.length; i++) {
        buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), i * 2);
      }
      for (let i = 0; i < buf.length; i += 4096) listener?.(buf.subarray(i, i + 4096));
    },
  };
}

function cwSynth(text, wpm = 20, pitch = 600, sampleRate = 48000) {
  const table = { A: '.-', C: '-.-.', E: '.', O: '---', Q: '--.-', S: '...', T: '-', X: '-..-', L: '.-..', H: '....' };
  const unit = 1.2 / wpm;
  const out = [];
  const silence = (seconds) => { for (let i = 0; i < Math.round(seconds * sampleRate); i++) out.push(0); };
  const tone = (seconds) => {
    for (let i = 0; i < Math.round(seconds * sampleRate); i++) out.push(0.4 * Math.sin(2 * Math.PI * pitch * i / sampleRate));
  };
  silence(0.4);
  for (let repeat = 0; repeat < 3; repeat++) {
    for (const ch of text) {
      if (ch === ' ') { silence(unit * 7); continue; }
      const code = table[ch];
      if (!code) continue;
      for (let i = 0; i < code.length; i++) {
        tone(unit * (code[i] === '-' ? 3 : 1));
        if (i < code.length - 1) silence(unit);
      }
      silence(unit * 3);
    }
    silence(unit * 7);
  }
  silence(0.8);
  return Float32Array.from(out);
}

test('serveur CW : Hamfist décode un signal synthétique', () => {
  const bridge = fakeBridge();
  const rx = new CwServerRx({ audioBridge: bridge });
  rx.start({ pitchHz: 600 });
  bridge.feed(cwSynth('CQ TEST'));
  assert.match(rx.status().text, /CQ TEST/);
  rx.stop();
});

test('serveur RTTY : décode un signal centré sur 800 Hz', () => {
  const bridge = fakeBridge();
  const rx = new RttyServerRx({ audioBridge: bridge });
  rx.start({ centerHz: 800 });
  bridge.feed(generateAudio('CQ TEST', { sampleRate: 48000, markHz: 885, spaceHz: 715 }).samples);
  assert.match(rx.status().text, /CQ TEST/);
  rx.stop();
});

test('serveur RTTY : second décodeur et changement de profil', () => {
  const bridge = fakeBridge();
  const rx = new RttyServerRx({ audioBridge: bridge, log: () => {} });
  rx.start({ centerHz: 800, profile: 'auto' });
  bridge.feed(generateAudio('CQ TEST 73', { sampleRate: 48000, markHz: 885, spaceHz: 715 }).samples);
  const status = rx.status();
  assert.equal(status.profile, 'auto');
  assert.equal(status.altProfile, 'selective');
  assert.match(status.text, /CQ TEST 73/);
  assert.match(status.altText, /CQ TEST 73/);
  assert.ok(status.tune && status.tune.active);
  rx.setProfile('spread');
  assert.equal(rx.status().profile, 'spread');
  assert.equal(rx.status().altProfile, 'selective');
  rx.stop();
});

test('serveur RTTY : bauds et shifts étendus et changement à chaud', () => {
  const bridge = fakeBridge();
  const rx = new RttyServerRx({ audioBridge: bridge, log: () => {} });
  rx.start({ centerHz: 800, baud: 75, shiftHz: 850 });
  bridge.feed(generateAudio('CQ TEST 75', { sampleRate: 48000, baud: 75, markHz: 1225, spaceHz: 375 }).samples);
  let status = rx.status();
  assert.equal(status.baud, 75);
  assert.equal(status.shiftHz, 850);
  assert.match(status.text, /CQ TEST 75/);
  rx.setRate(50, 200);
  status = rx.status();
  assert.equal(status.baud, 50);
  assert.equal(status.shiftHz, 200);
  assert.equal(status.text, '');
  bridge.feed(generateAudio('CQ TEST 50', { sampleRate: 48000, baud: 50, markHz: 900, spaceHz: 700 }).samples);
  assert.match(rx.status().text, /CQ TEST 50/);
  // Un second start pendant la réception doit appliquer les nouveaux réglages.
  rx.start({ centerHz: 2210, baud: 300, shiftHz: 170, profile: 'auto' });
  status = rx.status();
  assert.equal(status.centerHz, 2210);
  assert.equal(status.baud, 300);
  assert.equal(status.shiftHz, 170);
  assert.equal(status.text, '');
  bridge.feed(generateAudio('CQ TEST 300', { sampleRate: 48000, baud: 300, markHz: 2295, spaceHz: 2125 }).samples);
  assert.match(rx.status().text, /CQ TEST 300/);
  rx.stop();
});
