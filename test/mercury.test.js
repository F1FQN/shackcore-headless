'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { MercuryBridge } = require('../lib/mercury-bridge');

function bridge() {
  return new MercuryBridge({
    root: process.cwd(),
    getConfig: () => ({ station: { callsign: 'F1FQN' }, rig: { tcpPort: 4533 } }),
    log: () => {},
  });
}

test('Mercury parse les notifications du TNC', () => {
  const b = bridge();
  b.onControlLine('REGISTERED F1FQN');
  b.onControlLine('CONNECTED F1FQN F4ABC 2300');
  b.onControlLine('PTT ON');
  b.onControlLine('BUFFER 128');
  b.onControlLine('BITRATE 316');
  b.onControlLine('SN 12');
  let s = b.status();
  assert.equal(s.mycall, 'F1FQN');
  assert.equal(s.connected, true);
  assert.equal(s.peer, 'F4ABC');
  assert.equal(s.bandwidth, '2300');
  assert.equal(s.ptt, true);
  assert.equal(s.buffer, 128);
  assert.equal(s.bitrate, 316);
  assert.equal(s.sn, '12');
  b.onControlLine('DISCONNECTED');
  s = b.status();
  assert.equal(s.connected, false);
  assert.equal(s.ptt, false);
});

test('Mercury refuse une largeur invalide', async () => {
  const b = bridge();
  await assert.rejects(() => b.bandwidth('1234'), /Largeur Mercury invalide/);
});
