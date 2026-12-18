'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { DemoRig } = require('../lib/demo-rig');
const { loadConfig } = require('../lib/config');

function config() {
  const cfg = loadConfig();
  cfg.rig = { ...cfg.rig, mode: 'demo', pollMs: 500 };
  return cfg;
}

test('démarrage, dump CAT et trame de spectre', async (t) => {
  const rig = new DemoRig(config());
  t.after(() => rig.stop());
  rig.start();
  await new Promise((r) => setTimeout(r, 1100));
  const s = rig.snapshot();
  assert.equal(s.server.connected, true);
  assert.equal(s.server.powered, true);
  assert.equal(s.boot.done, true);
  assert.ok(s.boot.fields.length >= 20, 'le dump CAT doit contenir les réglages');
  assert.equal(s.boot.fields[0].label, 'FRÉQUENCE');
  assert.equal(s.radio.mode, 'USB');
  assert.equal(s.radio.freq, 14_074_000);
  assert.equal(s.scope.bins.length, 256);
  assert.ok(s.scope.bins.some((v) => v > -100), 'le spectre doit contenir des signaux');
  assert.ok(s.levels.AF > 0 && s.levels.AF < 1);
  assert.equal(typeof s.caps.levels.find((l) => l.name === 'AF'), 'object');
});

test('fréquence, mode, filtre, niveau et mémoire', async (t) => {
  const rig = new DemoRig(config());
  t.after(() => rig.stop());
  rig.start();
  await new Promise((r) => setTimeout(r, 900));

  assert.equal((await rig.command('setFreq', { value: 7_074_000 })).ok, true);
  assert.equal(rig.snapshot().radio.freq, 7_074_000);
  assert.equal(rig.snapshot().radio.band, '40m');

  assert.equal((await rig.command('setMode', { value: 'CW' })).ok, true);
  assert.equal(rig.snapshot().radio.mode, 'CW');
  assert.equal(rig.snapshot().radio.width, 500);

  assert.equal((await rig.command('setFilter', { value: 3 })).ok, true);
  assert.equal(rig.snapshot().radio.filter, 3);

  assert.equal((await rig.command('setLevel', { name: 'AF', value: 0.66 })).ok, true);
  assert.equal(rig.snapshot().radio.af, 0.66);

  const stored = await rig.command('storeMemory', { index: 1, name: 'TEST' });
  assert.equal(stored.ok, true);
  assert.equal(stored.memories[0].freq, 7_074_000);
  assert.equal((await rig.command('setFreq', { value: 14_074_000 })).ok, true);
  assert.equal((await rig.command('recallMemory', { index: 1 })).ok, true);
  assert.equal(rig.snapshot().radio.freq, 7_074_000);
});

test('PTT, mètres TX, sécurité et commande brute', async (t) => {
  const rig = new DemoRig(config());
  t.after(() => rig.stop());
  rig.start();
  await new Promise((r) => setTimeout(r, 900));

  assert.equal((await rig.command('setPtt', { value: true })).ok, true);
  await new Promise((r) => setTimeout(r, 700));
  let s = rig.snapshot();
  assert.equal(s.radio.ptt, true);
  assert.ok(s.meter.power > 10, 'la puissance TX doit monter');
  assert.ok(s.meter.swr >= 1);

  assert.equal((await rig.command('setPtt', { value: false })).ok, true);
  await new Promise((r) => setTimeout(r, 400));
  s = rig.snapshot();
  assert.equal(s.radio.ptt, false);
  assert.ok(s.meter.power < 10);

  const raw = rig.raw('l AF');
  assert.equal(raw.ok, true);
  assert.ok(Number(raw.result) >= 0 && Number(raw.result) <= 1);
  assert.equal(rig.raw('m').result.split('\n').length, 2);
  assert.equal(rig.raw('\\get_powerstat').result, '1');
});

test('changement de bande et verrouillage du dial', async (t) => {
  const rig = new DemoRig(config());
  t.after(() => rig.stop());
  rig.start();
  await new Promise((r) => setTimeout(r, 800));
  assert.equal((await rig.command('band', { value: '6m' })).ok, true);
  assert.equal(rig.snapshot().radio.freq, 50_313_000);
  assert.equal(rig.snapshot().radio.band, '6m');
  assert.equal((await rig.command('setFunc', { name: 'LOCK', value: true })).ok, true);
  assert.equal((await rig.command('tune', { delta: 1000 })).ok, false);
  assert.equal(rig.snapshot().radio.freq, 50_313_000);
});
