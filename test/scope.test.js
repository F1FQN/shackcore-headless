'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { HamlibRig } = require('../lib/hamlib-rig');
const { loadConfig } = require('../lib/config');

test('une trame JSON de scope IC-7300 alimente les bins RF réels', () => {
  const rig = new HamlibRig(loadConfig());
  const data = Buffer.alloc(475, 50);
  data[237] = 150;
  const packet = {
    spectra: [{
      id: 0, name: 'Main', type: 'CENTER',
      minLevel: 0, maxLevel: 160, minStrength: -80, maxStrength: 0,
      centerFreq: 14074000, span: 50000,
      lowFreq: 14049000, highFreq: 14099000,
      length: 475, data: data.toString('hex'),
    }],
  };
  rig._onScopePacket(Buffer.from(JSON.stringify(packet)));
  assert.equal(rig.scope.trueData, true);
  assert.equal(rig.scope.source, 'civ');
  assert.equal(rig.scope.bins.length, 475);
  assert.equal(rig.scope.center, 14074000);
  assert.equal(rig.scope.span, 50000);
  assert.equal(rig.scope.bins[0], -55);
  assert.equal(rig.scope.bins[237], -5);
});


test('la vitesse du scope est transmise via Hamlib 5 (SPECTRUM_SPEED)', async () => {
  const rig = new HamlibRig(loadConfig());
  rig.connected = true;
  const cmds = [];
  rig.setCmd = async (cmd) => { cmds.push(cmd); return { ok: true }; };
  rig.scope.speed = 'fast';
  await rig._applyScopeSettings();
  assert.ok(cmds.includes('L SPECTRUM_SPEED 2'));
  await rig.setScope({ speed: 'slow' });
  assert.ok(cmds.includes('L SPECTRUM_SPEED 0'));
});

test('les largeurs IC-7300 sont envoyées en total à L SPECTRUM_SPAN', async () => {
  const rig = new HamlibRig(loadConfig());
  rig.connected = true;
  const cmds = [];
  rig.setCmd = async (cmd) => { cmds.push(cmd); return { ok: true }; };
  for (const span of [5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000]) {
    cmds.length = 0;
    rig.scope.span = span;
    await rig._applyScopeSettings();
    assert.ok(cmds.includes(`L SPECTRUM_SPAN ${span}`), `span ${span} non envoyé`);
    assert.equal(rig.scope.span, span);
  }
});
