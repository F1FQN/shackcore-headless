'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  normalizeLabel,
  parseSinks,
  matchSink,
  unmuteOutput,
  RADIO_CODEC,
} = require('../lib/system-audio');

const SAMPLE = `Sink #55
\tState: RUNNING
\tName: alsa_output.pci-0000_05_00.6.analog-stereo
\tDescription: Family 17h/19h HD Audio Controller Stéréo analogique
\tDriver: PipeWire
\tMute: yes
\tVolume: front-left: 26214 /  40% / -23,88 dB
\tProperties:
\t\tnode.name = "alsa_output.pci-0000_05_00.6.analog-stereo"

Sink #83
\tState: SUSPENDED
\tName: alsa_output.usb-Burr-Brown_from_TI_USB_Audio_CODEC-00.analog-stereo
\tDescription: PCM2901 Audio Codec Stéréo analogique
\tMute: no

Sink #85
\tState: SUSPENDED
\tName: alsa_output.usb-Sennheiser_Communications_Sennheiser_USB_headset-00.analog-stereo
\tDescription: Headset [PC 8] Stéréo analogique
\tMute: no
`;

test('parseSinks extrait nom, description et sourdine', () => {
  const sinks = parseSinks(SAMPLE);
  assert.equal(sinks.length, 3);
  assert.deepEqual(sinks[0], {
    name: 'alsa_output.pci-0000_05_00.6.analog-stereo',
    description: 'Family 17h/19h HD Audio Controller Stéréo analogique',
    mute: true,
  });
  assert.equal(sinks[1].name, 'alsa_output.usb-Burr-Brown_from_TI_USB_Audio_CODEC-00.analog-stereo');
  assert.equal(sinks[2].description, 'Headset [PC 8] Stéréo analogique');
  assert.equal(sinks[2].mute, false);
});

test('parseSinks tolère une sortie vide ou absente', () => {
  assert.deepEqual(parseSinks(''), []);
  assert.deepEqual(parseSinks(null), []);
});

test('matchSink retrouve la sortie par description exacte, accents compris', () => {
  const sinks = parseSinks(SAMPLE);
  assert.equal(matchSink(sinks, 'Family 17h/19h HD Audio Controller Stéréo analogique').name,
    'alsa_output.pci-0000_05_00.6.analog-stereo');
  // Le navigateur peut exposer la même description sans accent dans certains environnements.
  assert.equal(matchSink(sinks, 'Family 17h/19h HD Audio Controller Stereo analogique').name,
    'alsa_output.pci-0000_05_00.6.analog-stereo');
});

test('matchSink accepte un libellé contenu s’il est unique', () => {
  const sinks = parseSinks(SAMPLE);
  assert.equal(matchSink(sinks, 'Headset [PC 8]').name,
    'alsa_output.usb-Sennheiser_Communications_Sennheiser_USB_headset-00.analog-stereo');
});

test('matchSink refuse un rapprochement ambigu ou vide', () => {
  const sinks = [
    { name: 'a', description: 'Sortie PC 1', mute: false },
    { name: 'b', description: 'Sortie PC 2', mute: false },
  ];
  assert.equal(matchSink(sinks, 'Sortie PC'), null);
  assert.equal(matchSink(sinks, ''), null);
  assert.equal(matchSink(null, 'Sortie PC 1'), null);
});

test('normalizeLabel neutralise casse, accents et espaces', () => {
  assert.equal(normalizeLabel('  Stéréo   ANALOGIQUE '), 'stereo analogique');
  assert.equal(normalizeLabel(null), '');
});

test('le CODEC de la radio est identifié', () => {
  assert.ok(RADIO_CODEC.test('PCM2901 Audio Codec Stéréo analogique'));
  assert.ok(RADIO_CODEC.test('USB Audio CODEC'));
  assert.ok(!RADIO_CODEC.test('Headset [PC 8] Stéréo analogique'));
});

test('unmuteOutput refuse le CODEC radio sans appeler pactl', async () => {
  const result = await unmuteOutput('PCM2901 Audio Codec Stéréo analogique');
  assert.equal(result.ok, false);
  assert.match(result.error, /CODEC radio/);
  assert.equal((await unmuteOutput('')).ok, false);
});
