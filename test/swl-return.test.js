'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSwlReturnSnapshot } = require('../lib/swl-return');
const { applyRadioSnapshot, captureRadioSnapshot } = require('../lib/radio-snapshot');

const ownerSnapshot = {
  freqA: 14_074_000,
  freqB: 7_074_000,
  vfo: 'B',
  mode: 'USB',
  filter: 2,
  width: 1800,
  af: 0.25,
  rf: 0.62,
  sql: 0.1,
  power: 0.4,
  micGain: 0.3,
  tuneStep: 100,
  meterMode: 'S',
  rit: 0,
  ritOn: false,
  xit: 0,
  xitOn: false,
  split: true,
  preamp: 1,
  att: 20,
  agc: 3,
  nb: true,
  nr: true,
  anf: true,
  mn: true,
  nbLevel: 6,
  nrLevel: 0.4,
  notchFreq: 1000,
  pbtIn: 0.8,
  pbtOut: 0.2,
};

test('retour SWL : profil fixe 7.100 MHz LSB FIL1 sans amplification ni anti-bruit', () => {
  const snap = buildSwlReturnSnapshot(ownerSnapshot);
  assert.equal(snap.freqA, 7_100_000);
  assert.equal(snap.vfo, 'A');
  assert.equal(snap.mode, 'LSB');
  assert.equal(snap.filter, 1);
  assert.equal(snap.width, 2400);
  assert.equal(snap.preamp, 0);
  assert.equal(snap.att, 0);
  assert.equal(snap.nb, false);
  assert.equal(snap.nr, false);
  assert.equal(snap.anf, false);
  assert.equal(snap.mn, false);
  assert.equal(snap.pbtIn, 0.5);
  assert.equal(snap.pbtOut, 0.5);
  assert.equal(snap.notchFreq, 0);
  // Les niveaux et le contexte du propriétaire hors profil d'écoute restent.
  assert.equal(snap.freqB, 7_074_000);
  assert.equal(snap.af, 0.25);
  assert.equal(snap.rf, 0.62);
  assert.equal(snap.power, 0.4);
  assert.equal(snap.split, true);
  assert.ok(!Object.hasOwn(snap, 'savedAt') || snap.savedAt > 0);
});

test('retour SWL : valeurs de repli sans snapshot propriétaire', () => {
  const snap = buildSwlReturnSnapshot(null);
  assert.equal(snap.freqA, 7_100_000);
  assert.equal(snap.mode, 'LSB');
  assert.equal(snap.af, 0.42);
  assert.equal(snap.rf, 0.78);
  assert.equal(snap.sql, 0.08);
  assert.equal(snap.power, 0.5);
  assert.equal(snap.micGain, 0.35);
  assert.equal(snap.tuneStep, 100);
  assert.equal(snap.meterMode, 'S');
});

test('retour SWL : le snapshot est réellement appliqué au poste', async () => {
  const calls = [];
  const manager = {
    getState: () => ({ server: { connected: true } }),
    command: async (action, payload) => {
      calls.push({ action, payload });
      return { ok: true };
    },
  };
  await applyRadioSnapshot(manager, buildSwlReturnSnapshot(ownerSnapshot));
  const has = (action, predicate = () => true) => calls.some((c) => c.action === action && predicate(c.payload));
  assert.ok(has('setFreq', (p) => p.value === 7_100_000 && p.autoSideband === false));
  assert.ok(has('setMode', (p) => p.value === 'LSB' && p.width === 2400));
  assert.ok(has('setFilter', (p) => p.value === 1));
  assert.ok(has('setLevel', (p) => p.name === 'PREAMP' && p.value === 0));
  assert.ok(has('setLevel', (p) => p.name === 'ATT' && p.value === 0));
  for (const name of ['NB', 'NR', 'ANF', 'MN']) {
    assert.ok(has('setFunc', (p) => p.name === name && p.value === false), `${name} doit être coupé`);
  }
  assert.ok(has('setLevel', (p) => p.name === 'AF' && p.value === 0.25), 'le niveau AF propriétaire doit être restauré');
  assert.ok(has('setLevel', (p) => p.name === 'RF' && p.value === 0.62), 'le gain RF propriétaire doit être restauré');
  const splitIndex = calls.findIndex((c) => c.action === 'setSplit');
  assert.ok(splitIndex >= 0);
  assert.ok(calls.slice(splitIndex + 1).some((c) => c.action === 'setVfo' && c.payload.value === 'A'),
    'le VFO A doit être resélectionné après la commande de split');
});

test('snapshot propriétaire : capture les réglages de réception', () => {
  const manager = {
    getState: () => ({
      server: { connected: true },
      radio: {
        freqA: 14_050_000, freqB: 7_075_000, vfo: 'A', mode: 'LSB', filter: 2, width: 1800,
        rit: 0, ritOn: false, xit: 0, xitOn: false, split: false, txVfo: 'B',
        af: 0.25, rf: 0.62, sql: 0.1, power: 0.4, micGain: 0.3,
        preamp: 1, att: 0, agc: 'FAST', nb: true, nr: true, anf: true, mn: true,
        nbLevel: 6, nrLevel: 0.4, notchFreq: 900, tuneStep: 100, meterMode: 'S',
      },
      levels: { AGC: 2, NB: 6, NR: 0.4, PBT_IN: 0.7, PBT_OUT: 0.3, NOTCHF_RAW: 900 },
    }),
  };
  const snap = captureRadioSnapshot(manager);
  assert.equal(snap.freqA, 14_050_000);
  assert.equal(snap.mode, 'LSB');
  assert.equal(snap.filter, 2);
  assert.equal(snap.preamp, 1);
  assert.equal(snap.att, 0);
  assert.equal(snap.agc, 2);
  assert.equal(snap.nb, true);
  assert.equal(snap.nr, true);
  assert.equal(snap.anf, true);
  assert.equal(snap.mn, true);
  assert.equal(snap.nbLevel, 6);
  assert.equal(snap.nrLevel, 0.4);
  assert.equal(snap.pbtIn, 0.7);
  assert.equal(snap.pbtOut, 0.3);
  assert.equal(snap.notchFreq, 900);
  assert.ok(snap.savedAt > 0);
});

test('snapshot propriétaire : restaure aussi les réglages de réception', async () => {
  const calls = [];
  const manager = {
    getState: () => ({ server: { connected: true } }),
    command: async (action, payload) => { calls.push({ action, payload }); return { ok: true }; },
  };
  const owner = {
    ...ownerSnapshot,
    freqA: 21_074_000, mode: 'USB', filter: 2, width: 1800, vfo: 'B',
    preamp: 1, att: 20, agc: 3, nb: true, nr: true, anf: true, mn: true,
    nbLevel: 6, nrLevel: 0.4, notchFreq: 1000, pbtIn: 0.8, pbtOut: 0.2,
  };
  await applyRadioSnapshot(manager, owner);
  const has = (action, predicate = () => true) => calls.some((c) => c.action === action && predicate(c.payload));
  assert.ok(has('setFreq', (p) => p.value === 21_074_000));
  assert.ok(has('setMode', (p) => p.value === 'USB' && p.width === 1800));
  assert.ok(has('setFilter', (p) => p.value === 2));
  assert.ok(has('setLevel', (p) => p.name === 'PREAMP' && p.value === 1));
  assert.ok(has('setLevel', (p) => p.name === 'ATT' && p.value === 20));
  assert.ok(has('setAgc', (p) => p.value === 3));
  assert.ok(has('setLevel', (p) => p.name === 'NB' && p.value === 6));
  assert.ok(has('setLevel', (p) => p.name === 'NR' && p.value === 0.4));
  assert.ok(has('setLevel', (p) => p.name === 'PBT_IN' && p.value === 0.8));
  assert.ok(has('setLevel', (p) => p.name === 'PBT_OUT' && p.value === 0.2));
  assert.ok(has('setLevel', (p) => p.name === 'NOTCHF_RAW' && p.value === 1000));
  for (const name of ['NB', 'NR', 'ANF', 'MN']) {
    assert.ok(has('setFunc', (p) => p.name === name && p.value === true), `${name} doit être restauré`);
  }
});
