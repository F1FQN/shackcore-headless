'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { deepMerge } = require('../lib/config');

test('deepMerge conserve les valeurs par défaut', () => {
  const base = { rig: { mode: 'demo', model: 3073, port: '/dev/ttyUSB0' }, scope: { span: 50000 } };
  const merged = deepMerge(base, { rig: { mode: 'hamlib' }, scope: { span: 100000 } });
  assert.equal(merged.rig.mode, 'hamlib');
  assert.equal(merged.rig.model, 3073);
  assert.equal(merged.rig.port, '/dev/ttyUSB0');
  assert.equal(merged.scope.span, 100000);
  assert.equal(base.rig.mode, 'demo', 'la source ne doit pas être modifiée');
});

test('mémoires : 16 emplacements, TUNER OUI par défaut, fréquence vide conservée', () => {
  const { normalizeMemories } = require('../lib/config');
  const defaults = normalizeMemories([]);
  assert.equal(defaults.length, 16);
  assert.ok(defaults.every((m) => m.tuner === true));
  const custom = normalizeMemories([{ name: 'Vide', freq: null, mode: 'USB', filter: 2, tuner: false }]);
  assert.equal(custom.length, 16);
  assert.equal(custom[0].freq, null);
  assert.equal(custom[0].tuner, false);
});

test('audio : libellés des périphériques normalisés et bornés', () => {
  const { normalizeAudioLabels } = require('../lib/config');
  assert.deepEqual(normalizeAudioLabels(undefined), {
    inputLabel: '', outputLabel: '', micLabel: '', txLabel: '',
  });
  assert.deepEqual(normalizeAudioLabels({
    inputLabel: '  PCM2901 Audio Codec  ',
    outputLabel: 'Headset [PC 8] Stéréo analogique',
    micLabel: 42,
    txLabel: null,
  }), {
    inputLabel: 'PCM2901 Audio Codec',
    outputLabel: 'Headset [PC 8] Stéréo analogique',
    micLabel: '',
    txLabel: '',
  });
  const long = normalizeAudioLabels({ outputLabel: 'x'.repeat(500) });
  assert.equal(long.outputLabel.length, 200);
});

test('audio : publicConfig expose les libellés enregistrés', () => {
  const { DEFAULTS, publicConfig, normalizeAudioLabels } = require('../lib/config');
  const config = JSON.parse(JSON.stringify(DEFAULTS));
  config.audio = normalizeAudioLabels({ outputLabel: 'Haut-parleurs' });
  assert.equal(publicConfig(config).audio.outputLabel, 'Haut-parleurs');
  assert.equal(publicConfig(config).audio.inputLabel, '');
});


test('config : message FreeDV persistant', () => {
  const { DEFAULTS } = require('../lib/config');
  assert.equal(DEFAULTS.radeMessage, '');
});
