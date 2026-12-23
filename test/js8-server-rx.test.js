'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { decodeJs8Modes } = require('../lib/js8-rx/wasm-decode');
const { Js8ServerRx } = require('../lib/js8-server-rx');

test('JS8 : le décodeur serveur couvre les cinq sous-modes', async () => {
  const { js8Init, synthesize } = await import('../public/js8-codec.mjs');
  const raw = fs.readFileSync(path.join(__dirname, '..', 'public', 'js8', 'js8.wasm'));
  const codec = await js8Init({ wasmBinary: new Uint8Array(raw) });
  for (const submode of [0, 1, 2, 4, 8]) {
    const frames = codec.pack('F1FQN', 'JN25KT', '', 'CQ CQ DE F1FQN', submode);
    const tones = codec.encode(frames[0].type, frames[0].frame, submode);
    const audio = synthesize(tones, { submode });
    const result = await decodeJs8Modes(audio, [submode]);
    assert.ok(result.decodes.length >= 1, `sous-mode ${submode}`);
    assert.match(result.decodes[0].text, /F1FQN:/);
    assert.equal(result.decodes[0].bits, 1);
  }
});

test('JS8 : les trames MSG dirigées sont reconstruites dans l’INBOX', () => {
  const added = [];
  const inbox = { callsign: 'F1QSO', add: (from, text) => added.push({ from, text }) };
  const rx = new Js8ServerRx({ audioBridge: {}, inbox, log: () => {} });
  rx.onWorkerMessage({
    type: 'decoded',
    decodes: [
      { freq: 1500, bits: 1, text: 'F1ABC: F1QSO MSG ', info: { from: 'F1ABC', to: 'F1QSO', cmd: ' MSG' } },
      { freq: 1500, bits: 0, text: 'HELLO ', info: {} },
      { freq: 1500, bits: 2, text: 'WORLD', info: {} },
    ],
  });
  assert.deepEqual(added, [{ from: 'F1ABC', text: 'HELLO WORLD' }]);
});
