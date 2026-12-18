'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { HamlibRig } = require('../lib/hamlib-rig');

test('les largeurs CW correspondent bien à FIL1/FIL2/FIL3', () => {
  const rig = Object.create(HamlibRig.prototype);
  rig.config = { filters: { CW: [500, 250, 50], USB: [2400, 1800, 600] } };
  assert.equal(rig._filterForWidth('CW', 500), 1);
  assert.equal(rig._filterForWidth('CW', 250), 2);
  assert.equal(rig._filterForWidth('CW', 50), 3);
  assert.equal(rig._filterForWidth('USB', 600), 3);
});

test('setMode utilise une largeur valide pour le mode cible', async () => {
  const { HamlibRig } = require('../lib/hamlib-rig');
  const rig = Object.create(HamlibRig.prototype);
  rig.config = { filters: { CW: [500, 250, 50], USB: [2400, 1800, 600] } };
  rig.radio = { mode: 'USB', width: 2400 };
  rig.caps = { modes: ['CW', 'USB'] };
  let sent = '';
  rig.setCmd = async (cmd) => { sent = cmd; return { ok: true, lines: ['RPRT 0'] }; };
  const res = await rig.setMode('CW');
  assert.equal(res.ok, true);
  assert.equal(sent, 'M CW 500');
});
