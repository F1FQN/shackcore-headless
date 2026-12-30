'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');

const {
  parseCards,
  isBluetoothCard,
  findBluetoothCard,
  selectInputProfile,
  ensureBluetoothInputs,
  unmuteOutput,
} = require('../lib/system-audio');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');
const index = fs.readFileSync(path.join(root, 'public/index.html'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

const SAMPLE = `Card #91
	Name: bluez_card.C0_28_8D_D4_33_39
	Driver: module-bluez5-device.c
	Properties:
		device.bus = "bluetooth"
		device.description = "INRICO B01"
		device.alias = "INRICO B01"
	Profiles:
		off: Off (sinks: 0, sources: 0, priority: 0, available: yes)
		a2dp-sink: High Fidelity Playback (A2DP Sink, codec SBC) (sinks: 1, sources: 0, priority: 131, available: yes)
		headset-head-unit: Headset Head Unit (HSP/HFP, codec CVSD) (sinks: 1, sources: 1, priority: 4, available: yes)
	Active Profile: a2dp-sink
	Ports:
		headphone-output: Headphones (type: Headphones, priority: 0, latency offset: 0 usec, available)
`;

function fakeCard(state) {
  return `Card #91
	Name: bluez_card.C0_28_8D_D4_33_39
	Driver: module-bluez5-device.c
	Properties:
		device.bus = "bluetooth"
		device.description = "INRICO B01"
		device.alias = "INRICO B01"
	Profiles:
		off: Off (sinks: 0, sources: 0, priority: 0, available: yes)
		a2dp-sink: High Fidelity Playback (A2DP Sink, codec SBC) (sinks: 1, sources: 0, priority: 131, available: yes)
		headset-head-unit: Headset Head Unit (HSP/HFP, codec CVSD) (sinks: 1, sources: 1, priority: 4, available: yes)
	Active Profile: ${state}
`;
}

test('parseCards identifie un casque Bluetooth et ses profils', () => {
  const cards = parseCards(SAMPLE);
  assert.equal(cards.length, 1);
  const card = cards[0];
  assert.equal(card.name, 'bluez_card.C0_28_8D_D4_33_39');
  assert.equal(card.description, 'INRICO B01');
  assert.equal(card.bus, 'bluetooth');
  assert.equal(card.activeProfile, 'a2dp-sink');
  assert.ok(isBluetoothCard(card));
  const a2dp = card.profiles.find((profile) => profile.name === 'a2dp-sink');
  const hfp = card.profiles.find((profile) => profile.name === 'headset-head-unit');
  assert.equal(a2dp.sources, 0);
  assert.equal(hfp.sources, 1);
  assert.equal(hfp.sinks, 1);
});

test('findBluetoothCard retrouve l’INRICO B01 par son libellé', () => {
  const cards = parseCards(SAMPLE);
  assert.equal(findBluetoothCard(cards, 'INRICO B01').name, 'bluez_card.C0_28_8D_D4_33_39');
  assert.equal(findBluetoothCard(cards, 'B01').name, 'bluez_card.C0_28_8D_D4_33_39');
  assert.equal(selectInputProfile(cards[0]).name, 'headset-head-unit');
});

test('ensureBluetoothInputs bascule A2DP vers HFP et expose la source', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shackcore-pactl-'));
  const stateFile = path.join(dir, 'state.txt');
  const fake = path.join(dir, 'pactl');
  fs.writeFileSync(stateFile, 'a2dp-sink');
  fs.writeFileSync(fake, `#!/usr/bin/env node
const fs = require('fs');
const [cmd, sub, extra] = process.argv.slice(2);
const state = fs.readFileSync(${JSON.stringify(stateFile)}, 'utf8').trim();
if (cmd === 'list' && sub === 'cards') {
  process.stdout.write(__CARDS__.replace('__STATE__', state));
} else if (cmd === 'set-card-profile') {
  fs.writeFileSync(${JSON.stringify(stateFile)}, extra);
  process.stdout.write('ok');
} else if (cmd === 'list' && sub === 'short' && extra === 'sources') {
  if (state === 'headset-head-unit') {
    process.stdout.write('12\\tbluez_input.C0:28:8D:D4:33:39\\tPipeWire\\tfloat32le 1ch 48000Hz\\tSUSPENDED\\n');
  }
}
`);
  fs.writeFileSync(fake, fs.readFileSync(fake, 'utf8').replace('__CARDS__', JSON.stringify(fakeCard('__STATE__'))));
  fs.chmodSync(fake, 0o755);
  const previousPath = process.env.PATH;
  try {
    process.env.PATH = dir + path.delimiter + previousPath;
    const result = await ensureBluetoothInputs(['INRICO B01']);
    assert.equal(result.ok, true);
    assert.equal(result.changed, true);
    assert.equal(result.results[0].profile, 'headset-head-unit');
    assert.equal(result.sources[0], 'bluez_input.C0:28:8D:D4:33:39');
    assert.equal(fs.readFileSync(stateFile, 'utf8').trim(), 'headset-head-unit');
    const again = await ensureBluetoothInputs(['INRICO B01']);
    assert.equal(again.changed, false);
    assert.equal(again.results[0].hasInput, true);
  } finally {
    process.env.PATH = previousPath;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('le micro Bluetooth est activé par l’API et proposé dans l’interface', () => {
  assert.match(server, /\/api\/audio\/bluetooth/);
  assert.match(server, /ensureBluetoothInputs/);
  assert.match(app, /audioBluetoothMic/);
  assert.match(app, /\/api\/audio\/bluetooth/);
  assert.match(index, /id="audioBluetoothMic"/);
  assert.match(app, /inrico/);
  assert.match(app, /activateBluetoothMicrophone/);
  assert.match(app, /prepareBluetoothInputs\(generalInputs, generalOutputs\)/);
  assert.match(app, /audioBluetoothTried\.clear\(\)/);
  assert.match(app, /const speakerphone = settingsPortrait\(\) && !bluetoothOutput/);
});

test('les manuels décrivent le profil HFP et l’INRICO B01 | B02', () => {
  for (const name of ['manual.md', 'manual.en.md', 'manual.es.md', 'manual.it.md', 'manual.pt.md']) {
    const text = fs.readFileSync(path.join(root, 'docs', 'manual', name), 'utf8');
    assert.match(text, /INRICO B01/, name);
    assert.match(text, /B02PTT/, name);
    assert.match(text, /headset-head-unit/, name);
    assert.match(text, /HFP/, name);
  }
});

test('unmuteOutput continue de refuser le CODEC radio', async () => {
  const result = await unmuteOutput('PCM2901 Audio Codec Stéréo analogique');
  assert.equal(result.ok, false);
  assert.match(result.error, /CODEC radio/);
});
