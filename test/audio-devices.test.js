'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeLabel,
  remember,
  sanitizeRemembered,
  findDevice,
  hasLabels,
  MAX_DEVICES,
} = require('../public/audio-devices');

test('normalizeLabel ignore la casse, les accents et les préfixes du navigateur', () => {
  assert.equal(normalizeLabel('USB Audio CODEC'), 'usb audio codec');
  assert.equal(normalizeLabel('Default - USB Audio CODEC'), 'usb audio codec');
  assert.equal(normalizeLabel('Default – USB Audio CODEC'), 'usb audio codec');
  assert.equal(normalizeLabel('Communications - Microphone (Realtek)'), 'microphone (realtek)');
  assert.equal(normalizeLabel('Périphérique par défaut'), 'peripherique par defaut');
  assert.equal(normalizeLabel('  Micro   USB  '), 'micro usb');
  assert.equal(normalizeLabel(null), '');
});

test('findDevice retrouve un périphérique par identifiant exact', () => {
  const devices = [
    { deviceId: 'default', label: 'Default Audio Input' },
    { deviceId: 'abc', label: 'USB Audio CODEC' },
  ];
  assert.equal(findDevice(devices, { id: 'abc', label: '' }), devices[1]);
});

test('findDevice retrouve le périphérique par libellé quand le deviceId a changé', () => {
  // Cas typique : autorisation micro « une seule fois », Chrome régénère les
  // identifiants à la session suivante.
  const devices = [
    { deviceId: 'new-default', label: 'Default - USB Audio CODEC' },
    { deviceId: 'new-id', label: 'Microphone (USB Audio CODEC)' },
  ];
  const found = findDevice(devices, { id: 'old-id', label: 'Microphone (USB Audio CODEC)' });
  assert.equal(found, devices[1]);
});

test('findDevice retrouve le libellé mémorisé avec un préfixe Default', () => {
  const devices = [
    { deviceId: 'sink-1', label: 'Default - Sennheiser USB headset' },
  ];
  assert.equal(findDevice(devices, { id: 'stale', label: 'Sennheiser USB headset' }), devices[0]);
});

test('findDevice accepte un libellé contenu s’il est unique', () => {
  const devices = [
    { deviceId: 'a', label: 'USB Audio CODEC Analog Stereo' },
    { deviceId: 'b', label: 'Sennheiser USB headset' },
  ];
  assert.equal(findDevice(devices, { id: 'old', label: 'USB Audio CODEC' }), devices[0]);
});

test('findDevice refuse un rapprochement ambigu', () => {
  const devices = [
    { deviceId: 'a', label: 'USB Audio CODEC #1' },
    { deviceId: 'b', label: 'USB Audio CODEC #2' },
  ];
  assert.equal(findDevice(devices, { id: 'old', label: 'USB Audio CODEC' }), null);
});

test('findDevice ne renvoie rien sans identifiant ni libellé', () => {
  const devices = [{ deviceId: 'a', label: 'Micro' }];
  assert.equal(findDevice(devices, { id: '', label: '' }), null);
  assert.equal(findDevice([], { id: 'a', label: 'Micro' }), null);
  assert.equal(findDevice(null, { id: 'a', label: 'Micro' }), null);
});

test('remember ignore les entrées anonymes et déduplique', () => {
  const remembered = remember([
    { deviceId: '', label: '' },
    null,
    { deviceId: 'a', label: 'USB Audio CODEC' },
    { deviceId: 'a', label: 'USB Audio CODEC' },
    { deviceId: 'b', label: '' },
  ]);
  assert.deepEqual(remembered, [
    { id: 'a', label: 'USB Audio CODEC' },
    { id: 'b', label: '' },
  ]);
});

test('remember plafonne la liste mémorisée', () => {
  const devices = Array.from({ length: MAX_DEVICES + 10 }, (_, i) => ({ deviceId: 'id-' + i, label: 'Périphérique ' + i }));
  assert.equal(remember(devices).length, MAX_DEVICES);
});

test('sanitizeRemembered tolère un cache corrompu', () => {
  assert.deepEqual(sanitizeRemembered(null), []);
  assert.deepEqual(sanitizeRemembered('oops'), []);
  assert.deepEqual(sanitizeRemembered([null, 42, {}, { id: 7 }]), []);
  assert.deepEqual(
    sanitizeRemembered([{ id: 'a', label: 'Micro' }, { id: 'a', label: 'Micro' }, { id: '', label: 'Sortie' }]),
    [{ id: 'a', label: 'Micro' }, { id: '', label: 'Sortie' }],
  );
});

test('hasLabels distingue une énumération masquée d’une liste réelle', () => {
  assert.equal(hasLabels([{ deviceId: '', label: '' }]), false);
  assert.equal(hasLabels([{ deviceId: '', label: 'USB Audio CODEC' }]), true);
  assert.equal(hasLabels([]), false);
  assert.equal(hasLabels(null), false);
});
