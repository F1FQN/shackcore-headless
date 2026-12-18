'use strict';

// Étalonnage des deux spectromètres de la fenêtre FreeDV RADEv1.
// 0 dBFS = sinusoïde pleine échelle ; la puissance intégrée sur une bande
// reproduit le niveau RMS du signal. Les valeurs de référence RADE V1
// proviennent de FreeDV-036 (29/11/2026) et de rade_c/rade_dsp.h.

const test = require('node:test');
const assert = require('node:assert/strict');
const RS = require('../public/rade-spectrum.js');

const FS = 48000;

function tone(freq, amplitude = 1, n = 4096, fs = FS) {
  const out = new Float64Array(n);
  for (let i = 0; i < n; i++) out[i] = amplitude * Math.sin((2 * Math.PI * freq * i) / fs);
  return out;
}

function peakBin(spec) {
  let idx = 1;
  for (let i = 2; i < spec.half; i++) if (spec.db[i] > spec.db[idx]) idx = i;
  return idx;
}

test('RADE V1 : constantes de la forme d’onde conformes à FreeDV-036', () => {
  const s = RS.SPEC;
  assert.equal(s.carriers, 30);
  assert.equal(s.carrierSpacingHz, 50);
  assert.equal(s.bandLowHz, 750);
  assert.equal(s.bandHighHz, 2200);
  assert.equal(s.bandCenterHz, 1475);
  assert.equal(s.occupiedHz, 1450);
  assert.equal(s.rf99BandwidthHz, 2000);
  assert.equal(s.paprDb, 4.5);
  assert.equal(s.latencyMs, 120);
  assert.equal(s.maxOffsetHz, 50);
  assert.equal(s.minSnrDb, -3);
  assert.equal(s.fadingMinSnrDb, 0);
  assert.equal(s.speechRateHz, 16000);
  assert.equal(s.modemRateHz, 8000);
  assert.equal(s.micTargetLufs, -26);
});

test('étalonnage : sinusoïde pleine échelle centrée sur un bin', () => {
  const n = 4096;
  const f = 1500; // 128e bin à 48 kHz / 4096
  const spec = RS.computeSpectrum(tone(f), FS, n);
  const idx = peakBin(spec);
  assert.ok(Math.abs(idx * spec.binHz - f) < 1e-6, `bin ${idx * spec.binHz}`);
  assert.ok(Math.abs(spec.db[idx]) < 0.05, `crête ${spec.db[idx]} dBFS`);
  // RMS d’une sinusoïde pleine échelle : -3,01 dBFS.
  assert.ok(Math.abs(spec.rmsDb + 3.0103) < 0.05, `RMS ${spec.rmsDb}`);
  // Toute l’énergie est dans 750-2200 Hz.
  const band = RS.bandPowerDb(spec, FS, 750, 2200);
  assert.ok(Math.abs(band + 3.0103) < 0.1, `bande ${band} dBFS`);
});

test('étalonnage : niveau RMS et puissance de bande suivent l’amplitude', () => {
  const spec = RS.computeSpectrum(tone(1500, 0.1), FS, 4096);
  // 0,1 = -20 dB de crête, soit -23,01 dBFS RMS.
  assert.ok(Math.abs(spec.rmsDb + 23.0103) < 0.05, `RMS ${spec.rmsDb}`);
  const band = RS.bandPowerDb(spec, FS, 750, 2200);
  assert.ok(Math.abs(band + 23.0103) < 0.1, `bande ${band}`);
});

test('étalonnage : réjection hors bande', () => {
  const inBand = RS.computeSpectrum(tone(1500), FS, 4096);
  const outBand = RS.computeSpectrum(tone(3000), FS, 4096);
  assert.ok(RS.bandPowerDb(inBand, FS, 750, 2200) > -4);
  assert.ok(RS.bandPowerDb(inBand, FS, 3000, 4000) < -80);
  assert.ok(RS.bandPowerDb(outBand, FS, 750, 2200) < -80);
});

test('étalonnage : micro 0-8 kHz et réception 0-4 kHz', () => {
  const mic = RS.computeSpectrum(tone(6000), FS, 2048);
  assert.ok(Math.abs(peakBin(mic) * mic.binHz - 6000) < mic.binHz);
  assert.ok(mic.db[peakBin(mic)] > -0.1);
  const rx = RS.computeSpectrum(tone(1500), FS, 4096);
  assert.ok(Math.abs(RS.bandPowerDb(rx, FS, 750, 2200) + 3.0103) < 0.1);
});

test('verdict micro : cible -26 LUFS ≈ -23 dBFS RMS', () => {
  assert.equal(RS.classifyMic(-23, -9).level, 'ok');
  assert.equal(RS.classifyMic(-27.9, -14).level, 'ok');
  assert.equal(RS.classifyMic(-31, -18).level, 'warn');
  assert.equal(RS.classifyMic(-42, -35).level, 'bad');
  assert.equal(RS.classifyMic(-15, -5).level, 'warn');
  assert.equal(RS.classifyMic(-8, -2).level, 'bad');
  assert.equal(RS.classifyMic(-20, -0.2).level, 'bad');
  assert.equal(RS.classifyMic(NaN, NaN).level, 'idle');
});

test('verdict réception : SNR minimal -3 dB et offset ±50 Hz', () => {
  assert.equal(RS.classifySnr(10).level, 'ok');
  assert.equal(RS.classifySnr(-1).level, 'warn');
  assert.equal(RS.classifySnr(-4).level, 'bad');
  assert.equal(RS.classifyOffset(49).level, 'ok');
  assert.equal(RS.classifyOffset(-51).level, 'bad');
  assert.equal(RS.classifyRx({ enabled: true, sync: true, snrDb: 8, offsetHz: 3 }).level, 'ok');
  assert.equal(RS.classifyRx({ enabled: true, sync: true, snrDb: 8, offsetHz: 60 }).level, 'bad');
  assert.equal(RS.classifyRx({ enabled: true, sync: true, snrDb: -5, offsetHz: 3 }).level, 'bad');
  assert.equal(RS.classifyRx({ enabled: true, sync: false, bandSnrDb: 9 }).level, 'warn');
  assert.equal(RS.classifyRx({ enabled: false, sync: false, bandSnrDb: 0 }).level, 'idle');
});

test('S/B de bande : ton pur au-dessus du plancher, silence sous le plancher', () => {
  const spec = RS.computeSpectrum(tone(1500), FS, 4096);
  assert.ok(RS.estimateBandSnr(spec, FS) >= 30);
  const silence = RS.computeSpectrum(new Float64Array(4096), FS, 4096);
  assert.ok(RS.estimateBandSnr(silence, FS) <= -90);
});
