'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { HamlibRig } = require('../lib/hamlib-rig');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public', 'styles.css'), 'utf8');

function makeRig() {
  return new HamlibRig({
    rig: { mode: 'external', model: 3073, civAddr: 148, baud: 115200 },
    scope: { span: 50000, speed: 'fast', avg: 2, ref: -10, hold: false, palette: 'icom', peak: true },
    memories: [],
  });
}

test('VFO : grille 100 Hz sans RIT/XIT, 10 Hz avec RIT/XIT', async () => {
  const rig = makeRig();
  const calls = [];
  rig.setCmd = async (cmd) => { calls.push(cmd); return { ok: true }; };

  rig.radio.ritOn = false;
  rig.radio.xitOn = false;
  let res = await rig.setFreq(14_076_530, { autoSideband: false });
  assert.equal(res.ok, true);
  assert.equal(res.freq, 14_076_500);
  assert.equal(calls.at(-1), 'F 14076500');

  rig.radio.ritOn = true;
  res = await rig.setFreq(14_076_530, { autoSideband: false });
  assert.equal(res.freq, 14_076_530);
  assert.equal(calls.at(-1), 'F 14076530');

  rig.radio.ritOn = false;
  assert.equal((await rig.setTuneStep(10)).ok, false);
  rig.radio.xitOn = true;
  assert.equal((await rig.setTuneStep(10)).ok, true);
});

test('VFO : couper RIT/XIT remet le pas à 100 Hz et aligne le VFO', async () => {
  const rig = makeRig();
  const calls = [];
  rig.setCmd = async (cmd) => { calls.push(cmd); return { ok: true }; };
  rig.radio.tuneStep = 10;
  rig.radio.ritOn = true;
  rig.funcs.RIT = 1;
  rig.funcs.XIT = 0;
  rig.radio.freqA = 14_076_530;

  const res = await rig.setFunc('RIT', 0);
  assert.equal(res.ok, true);
  assert.equal(rig.radio.ritOn, false);
  assert.equal(rig.radio.tuneStep, 100);
  assert.equal(rig.radio.freqA, 14_076_500);
});

test('VFO : l’affichage et les raccourcis respectent le pas fin', () => {
  assert.match(app, /function fineTuneAllowed\(/);
  assert.match(app, /function roundTuneHz\(/);
  assert.match(app, /function effectiveTuneStep\(/);
  assert.match(app, /function maybeNormalizeTunePrecision\(/);
  assert.match(app, /e\.shiftKey \? \(fineTuneAllowed\(S\) \? 10 : 100\)/);
  assert.match(app, /stepText', 'PAS ' \+ fmtStep\(step\)\)/);
  assert.match(app, /dot\.classList\.toggle\('disabled', value === 10 && !fine\)/);
  assert.match(css, /#stepCycle \.step-cycle-dots \{ display: flex; \}/);
  assert.match(css, /#stepCycle \.step-cycle-dots i\.disabled/);
});

test('AGC : trois voyants verts F / M / S sur le bouton', () => {
  for (const led of ['FAST', 'MID', 'SLOW']) {
    assert.match(html, new RegExp(`data-agc-led="${led}"`));
  }
  assert.match(html, /class="agc-leds"/);
  assert.equal((html.match(/data-agc-led=/g) || []).length, 3);
  assert.match(app, /led\.classList\.toggle\('on', led\.dataset\.agcLed === agcActive\)/);
  assert.match(css, /#fnAgc \.agc-led\.on\s*\{[\s\S]*?background: var\(--green\)/);
});
