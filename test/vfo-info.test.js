'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { HamlibRig } = require('../lib/hamlib-rig');

function makeRig() {
  return new HamlibRig({
    rig: { mode: 'external', model: 3073, civAddr: 148, baud: 115200 },
    scope: { span: 50000, speed: 'fast', avg: 2, ref: -10, hold: false, palette: 'icom', peak: true },
    memories: [],
  });
}

test('lecture brute de get_vfo_info (rigctld)', async () => {
  const rig = makeRig();
  rig.request = async (cmd) => {
    assert.match(cmd, /get_vfo_info VFOA/);
    return { ok: true, lines: ['145000000', 'FM', '15000', '0', '0'], error: null };
  };
  assert.equal(await rig._getVfoInfo('A'), 145000000);
});

test('synchronisation des deux VFO sans les confondre', async () => {
  const rig = makeRig();
  rig.request = async (cmd) => {
    const b = /VFOB/.test(cmd);
    return {
      ok: true,
      lines: [b ? '7074000' : '14074000', 'USB', '2400', '0', '0'],
      error: null,
    };
  };
  await rig._syncVfoFrequencies();
  assert.equal(rig.radio.freqA, 14074000);
  assert.equal(rig.radio.freqB, 7074000);
});

test('AGC : une seule commande CI-V, sans relance', async () => {
  const rig = makeRig();
  let calls = 0;
  rig.request = async (cmd, expected, opts) => {
    calls += 1;
    assert.equal(expected, 1);
    assert.match(cmd, /send_raw 0xfb .*0x16:0x12/);
    return { ok: true, lines: ['0xfe 0xfe 0x94 0xe0 0x16 0x12 0x01 0xfd 0xfb'], error: null };
  };
  const res = await rig.setAgc(2);
  assert.equal(calls, 1);
  assert.equal(res.ok, true);
  assert.equal(rig.radio.agc, 'FAST');
});
