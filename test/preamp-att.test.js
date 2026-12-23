'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { HamlibRig } = require('../lib/hamlib-rig');

const FRAME_PREFIX = '\\send_raw 0xfb 0xFE:0xFE:0x94:0xE0:';
const FRAME_SUFFIX = ':0xFD';

function instance(calls) {
  const rig = Object.create(HamlibRig.prototype);
  rig.config = { rig: { civAddr: 0x94 } };
  rig.radio = { preamp: 0, att: 0 };
  rig.levels = { PREAMP: 0, ATT: 0 };
  rig.request = async (cmd, expected, options) => {
    calls.push({ cmd, expected, options });
    return { ok: true, lines: ['0xFB'], error: null };
  };
  return rig;
}

const frame = (bytes) => `${FRAME_PREFIX}${bytes.map((b) => `0x${b.toString(16).padStart(2, '0').toUpperCase()}`).join(':')}${FRAME_SUFFIX}`;

test('ATT ON envoie le CI-V 16 02 00 puis 11 20', async () => {
  const calls = [];
  const rig = instance(calls);
  rig.radio.preamp = 2;
  rig.levels.PREAMP = 10;
  const result = await rig.setLevel('ATT', 20);
  assert.equal(result.ok, true);
  assert.deepEqual(calls.map((c) => c.cmd), [frame([0x16, 0x02, 0x00]), frame([0x11, 0x20])]);
  assert.equal(rig.radio.att, 20);
  assert.equal(rig.radio.preamp, 0);
  assert.equal(rig.levels.ATT, 20);
  assert.equal(rig.levels.PREAMP, 0);
});

test('P.AMP1 envoie le CI-V 11 00 puis 16 02 01', async () => {
  const calls = [];
  const rig = instance(calls);
  rig.radio.att = 20;
  rig.levels.ATT = 20;
  const result = await rig.setLevel('PREAMP', 10);
  assert.equal(result.ok, true);
  assert.deepEqual(calls.map((c) => c.cmd), [frame([0x11, 0x00]), frame([0x16, 0x02, 0x01])]);
  assert.equal(rig.radio.preamp, 1);
  assert.equal(rig.radio.att, 0);
  assert.equal(rig.levels.PREAMP, 10);
  assert.equal(rig.levels.ATT, 0);
});

test('P.AMP2 utilise la donnée CI-V 02', async () => {
  const calls = [];
  const rig = instance(calls);
  await rig.setLevel('PREAMP', 20);
  assert.deepEqual(calls.map((c) => c.cmd), [frame([0x11, 0x00]), frame([0x16, 0x02, 0x02])]);
  assert.equal(rig.radio.preamp, 2);
});

test('P.AMP OFF et ATT OFF n’activent pas l’autre fonction', async () => {
  const calls = [];
  const rig = instance(calls);
  await rig.setLevel('PREAMP', 0);
  assert.deepEqual(calls.map((c) => c.cmd), [frame([0x16, 0x02, 0x00])]);
  calls.length = 0;
  await rig.setLevel('ATT', 0);
  assert.deepEqual(calls.map((c) => c.cmd), [frame([0x11, 0x00])]);
});

test('les lectures Hamlib 1/2 sont interprétées comme P.AMP1/P.AMP2', () => {
  const rig = Object.create(HamlibRig.prototype);
  rig.radio = {};
  rig.levels = { PREAMP: 1, ATT: 0 };
  rig._applyLevelsToRadio();
  assert.equal(rig.radio.preamp, 1);
  rig.levels = { PREAMP: 2, ATT: 20 };
  rig._applyLevelsToRadio();
  assert.equal(rig.radio.preamp, 2);
  assert.equal(rig.radio.att, 20);
  rig.levels = { PREAMP: 20, ATT: 0 };
  rig._applyLevelsToRadio();
  assert.equal(rig.radio.preamp, 2);
});
