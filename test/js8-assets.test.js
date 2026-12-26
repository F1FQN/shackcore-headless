'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('JS8 : le codec, le wrapper et le chargeur sont présents', () => {
  for (const p of ['public/js8-codec.mjs', 'public/js8/js8.mjs', 'public/js8/js8.wasm', 'public/js8/LICENSE']) {
    assert.ok(fs.existsSync(path.join(root, p)), p);
  }
  assert.match(read('public/js8-codec.mjs'), /js8Init/);
  assert.match(read('public/js8-codec.mjs'), /js8\/js8\.mjs/);
});

test('JS8 : la fenêtre, le mode et les sous-modes sont déclarés', () => {
  const html = read('public/index.html');
  const app = read('public/app.js');
  assert.match(html, /id="js8Overlay"/);
  assert.match(html, /data-mode-select="JS8"/);
  assert.match(html, /id="js8Submode"/);
  for (const name of ['Normal', 'Fast', 'JS8 40', 'Slow', 'JS8 60']) assert.match(html, new RegExp(name));
  assert.match(app, /JS8_CALLING/);
  assert.match(app, /runModes/);
  assert.match(html, /id="js8Target"/);
  assert.match(app, /setJs8Target/);
  assert.match(app, /js8TargetClear/);
  assert.match(html, /id="js8Hb"/);
  assert.match(html, /id="js8Snr"/);
  assert.match(html, /id="js8AutoAck"/);
  assert.match(app, /@HB HEARTBEAT/);
  assert.match(app, /maybeJs8AutoReply/);
  assert.match(app, /stopJs8ServerRx\(\);[\s\S]{0,140}state\.js8\.open = false/);
  assert.match(app, /if \(epoch !== \(state\.js8\.rxEpoch \|\| 0\)\) return/);
});

test('JS8 : les moteurs CW/RTTY DeepCW et DeepRTTY sont présents et AGPL-compatibles', () => {
  for (const p of ['public/cw-deep-worker.js', 'public/models/deepcw.onnx', 'public/rtty-wf-worker.js', 'public/rtty-wf.js', 'public/models/deeprtty.onnx']) {
    assert.ok(fs.existsSync(path.join(root, p)), p);
  }
  assert.match(read('LICENSE'), /GNU AFFERO GENERAL PUBLIC LICENSE/);
  assert.match(read('package.json'), /"license": "AGPL-3.0-only"/);
});
