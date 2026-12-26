'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('CW : DeepCW est le seul décodeur de texte et ggmorse a disparu', () => {
  const app = read('public/app.js');
  assert.match(app, /new Worker\('\/cw-deep-worker\.js'/);
  assert.match(app, /startDeepCw/);
  assert.match(app, /DEEPCW/);
  assert.doesNotMatch(app, /ggmorse/i);
  assert.ok(fs.existsSync(path.join(root, 'public/cw-deep-worker.js')));
  assert.ok(fs.existsSync(path.join(root, 'public/models/deepcw.onnx')));
  assert.ok(!fs.existsSync(path.join(root, 'public/ggmorse-worker.js')));
  assert.ok(!fs.existsSync(path.join(root, 'public/ggmorse-wasm.js')));
});


test('CW : l’état DeepCW n’est plus écrasé par le polling serveur', () => {
  const app = read('public/app.js');
  assert.equal((app.match(/setText\('cwDecoderState', 'SERVEUR'\)/g) || []).length, 1);
  assert.doesNotMatch(app, /cwStatus/);
});
