'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildSwlReturnSnapshot } = require('../lib/swl-return');
const { applyRadioSnapshot } = require('../lib/radio-snapshot');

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
  assert.equal(snap.apf, false);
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
  for (const name of ['NB', 'NR', 'ANF', 'MN', 'APF']) {
    assert.ok(has('setFunc', (p) => p.name === name && p.value === false), `${name} doit être coupé`);
  }
  assert.ok(has('setLevel', (p) => p.name === 'AF' && p.value === 0.25), 'le niveau AF propriétaire doit être restauré');
  assert.ok(has('setLevel', (p) => p.name === 'RF' && p.value === 0.62), 'le gain RF propriétaire doit être restauré');
  const splitIndex = calls.findIndex((c) => c.action === 'setSplit');
  assert.ok(splitIndex >= 0);
  assert.ok(calls.slice(splitIndex + 1).some((c) => c.action === 'setVfo' && c.payload.value === 'A'),
    'le VFO A doit être resélectionné après la commande de split');
});
