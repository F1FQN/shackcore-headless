'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ModeProfileManager } = require('../lib/mode-profiles');

function mockManager() {
  const rig = {
    connected: true,
    radio: { mode: 'USB', width: 2400 },
    levels: { AGC: 3, RFPOWER: 0.1 },
    funcs: { COMP: 1, NR: 1, NB: 1, ANF: 1, MN: 1 },
    caps: { levels: [{ name: 'RFPOWER', min: 0, max: 1 }, { name: 'AGC', min: 0, max: 6 }], functions: ['COMP', 'NR', 'NB', 'ANF', 'MN'] },
  };
  const commands = [];
  const manager = {
    rig,
    pttActive: false,
    async command(action, payload) {
      commands.push({ action, payload });
      if (action === 'setWidth') rig.radio.width = payload.value;
      if (action === 'setFilter') { rig.radio.filter = payload.value; rig.radio.width = 2400; }
      if (action === 'setAgc') rig.levels.AGC = payload.value;
      if (action === 'setFunc') rig.funcs[payload.name] = payload.value;
      if (action === 'setLevel') rig.levels[payload.name] = payload.value;
      return { ok: true };
    },
  };
  return { manager, rig, commands };
}

test('profil JS8 : largeur, AGC, compresseur et puissance', async () => {
  const { manager, rig } = mockManager();
  const profiles = new ModeProfileManager(manager);
  const result = await profiles.apply('JS8');
  assert.equal(result.ok, true);
  assert.equal(rig.radio.width, 3000);
  assert.equal(rig.levels.AGC, 2);
  assert.equal(rig.funcs.COMP, 0);
  assert.equal(rig.funcs.NR, 0);
  assert.equal(rig.funcs.NB, 0);
  assert.equal(rig.funcs.ANF, 0);
  assert.equal(rig.funcs.MN, 0);
  assert.equal(rig.levels.RFPOWER, 0.5);
  assert.equal(profiles.txTimeoutMs, 180000);
});

test('profil SSTV : puissance réduite et watchdog étendu', async () => {
  const { manager, rig } = mockManager();
  const profiles = new ModeProfileManager(manager);
  await profiles.apply('SSTV');
  assert.equal(rig.levels.RFPOWER, 0.35);
  assert.equal(profiles.txTimeoutMs, 330000);
});

test('restauration des valeurs précédentes', async () => {
  const { manager, rig } = mockManager();
  const profiles = new ModeProfileManager(manager);
  await profiles.apply('RTTY');
  const result = await profiles.restore();
  assert.equal(result.ok, true);
  assert.equal(rig.radio.width, 2400);
  assert.equal(rig.levels.AGC, 3);
  assert.equal(rig.funcs.COMP, 1);
  assert.equal(rig.funcs.NR, 1);
  assert.equal(rig.funcs.NB, 1);
  assert.equal(rig.funcs.ANF, 1);
  assert.equal(rig.funcs.MN, 1);
  assert.equal(rig.levels.RFPOWER, 0.1);
  assert.equal(profiles.active, null);
});

test('un réglage modifié manuellement est conservé', async () => {
  const { manager, rig } = mockManager();
  const profiles = new ModeProfileManager(manager);
  await profiles.apply('JS8');
  rig.levels.RFPOWER = 0.8;
  await profiles.restore();
  assert.equal(rig.levels.RFPOWER, 0.8);
});

test('aucun profil appliqué pendant le PTT', async () => {
  const { manager } = mockManager();
  const profiles = new ModeProfileManager(manager);
  manager.pttActive = true;
  const result = await profiles.apply('CW');
  assert.equal(result.ok, false);
  assert.equal(result.busy, true);
});

test('réglages par défaut : FIL1 et compresseur actif', async () => {
  const { manager, rig } = mockManager();
  const profiles = new ModeProfileManager(manager);
  await profiles.apply('JS8');
  const result = await profiles.applyDefault();
  assert.equal(result.ok, true);
  assert.equal(profiles.active, null);
  assert.equal(rig.radio.filter, 1);
  assert.equal(rig.funcs.COMP, 1);
});


test('COMP par défaut : ON en LSB/USB voix, OFF en DATA ou autre mode', async () => {
  const { manager, rig } = mockManager();
  const profiles = new ModeProfileManager(manager);
  rig.radio.mode = 'USB';
  rig.funcs.COMP = 0;
  const usb = await profiles.applyDefault();
  assert.equal(usb.defaults.comp, true);
  assert.equal(rig.funcs.COMP, 1);

  rig.radio.mode = 'PKTUSB';
  rig.funcs.COMP = 1;
  const data = await profiles.applyDefault();
  assert.equal(data.defaults.comp, false);
  assert.equal(rig.funcs.COMP, 0);

  rig.radio.mode = 'AM';
  rig.funcs.COMP = 1;
  const am = await profiles.applyDefault();
  assert.equal(am.defaults.comp, false);
  assert.equal(rig.funcs.COMP, 0);
});

test('Les cinq profils de décodage coupent NR, NB et les deux NOTCH', async () => {
  for (const name of ['JS8', 'SSTV', 'RADE1', 'RADE2', 'MERCURY']) {
    const { manager, rig } = mockManager();
    const profiles = new ModeProfileManager(manager);
    await profiles.apply(name);
    assert.equal(rig.funcs.COMP, 0, `${name} COMP`);
    assert.equal(rig.funcs.NR, 0, `${name} NR`);
    assert.equal(rig.funcs.NB, 0, `${name} NB`);
    assert.equal(rig.funcs.ANF, 0, `${name} ANF`);
    assert.equal(rig.funcs.MN, 0, `${name} MN`);
  }
});
