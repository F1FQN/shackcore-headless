'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { HamlibRig } = require('../lib/hamlib-rig');
const { loadConfig } = require('../lib/config');

function rig() {
  const cfg = loadConfig();
  cfg.rig = { ...cfg.rig, mode: 'hamlib' };
  return new HamlibRig(cfg);
}

test('S-mètre Hamlib : STRENGTH est en dB relatif à S9', () => {
  const r = rig();
  r.levels.STRENGTH = 20; // S9 + 20 dB
  r._updateMeter();
  assert.equal(r.meter.over, 20);
  assert.equal(r.meter.dbm, -53);
  assert.ok(Math.abs(r.meter.s - 12.33) < 0.06, `S = ${r.meter.s}`);

  r.levels.STRENGTH = 0; // S9
  r._updateMeter();
  assert.equal(r.meter.over, null);
  assert.equal(r.meter.dbm, -73);
  assert.equal(r.meter.s, 9);

  r.levels.STRENGTH = -36; // S3
  r._updateMeter();
  assert.equal(r.meter.over, null);
  assert.equal(r.meter.dbm, -109);
  assert.equal(r.meter.s, 3);
});
