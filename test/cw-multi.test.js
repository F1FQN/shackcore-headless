'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('CW multi : contrôles UI et second affichage présents', () => {
  const html = read('public/index.html');
  for (const id of ['cwMultiOn', 'cwMultiPitch', 'cwMultiScan', 'cwMultiState', 'cwMultiPanel', 'cwMultiPitchLabel', 'cwDecoded2']) {
    assert.match(html, new RegExp(`id="${id}"`));
  }
  assert.match(html, /id="cwMultiPitch"[^>]*min="400"[^>]*max="1200"/);
  assert.match(html, /id="cwMultiPanel"[^>]*hidden/);
  const css = read('public/styles.css');
  assert.match(css, /\.cw-multi-bar \{/);
  assert.match(css, /\.cw-decoded-second \{/);
});

test('CW multi : second canal filtré avec worker DeepCW dédié', () => {
  const app = read('public/app.js');
  assert.match(app, /multi: \{ enabled: false, pitch: 1000, worker: null, ready: false, busy: false/);
  assert.match(app, /function cwMultiBandpass\(/);
  assert.match(app, /function startDeepCwMulti\(/);
  assert.match(app, /function stopDeepCwMulti\(/);
  assert.match(app, /function feedDeepCwMulti\(/);
  assert.match(app, /new Worker\('\/cw-deep-worker\.js', \{ type: 'module' \}\)/);
  assert.match(app, /cwMultiBandpassSample\(m\.filter,/);
  assert.match(app, /feedDeepCwMulti\(data\)/);
  assert.match(app, /shackcore\.cwMultiPitch/);
  assert.match(app, /shackcore\.cwMulti/);
  const tap = app.slice(app.indexOf('      tap.port.onmessage = (event) => {'), app.indexOf('        if (state.rtty.open'));
  assert.match(tap, /feedDeepCw\(data\);\s*feedDeepCwMulti\(data\);/);
});

test('CW multi : analyseur de pics et SCAN de second signal', () => {
  const decoder = read('public/cw-decoder.js');
  assert.match(decoder, /this\.signals = \[\];/);
  assert.match(decoder, /this\.signals = peaks;/);
  assert.match(decoder, /signals: this\.signals/);
  const app = read('public/app.js');
  assert.match(app, /state\.cw\.signals = Array\.isArray\(st\.signals\)/);
  assert.match(app, /function cwScanSecondSignal\(/);
  assert.match(app, /s\.confidence >= 2\.5 && Math\.abs\(s\.f - main\) >= 80/);
  const worker = read('public/cw-deep-worker.js');
  assert.match(worker, /msg\.type === 'reset'/);
  assert.match(worker, /ringLen = 0;\s*ringBase = 0;\s*committedPos = 0;/);
});

test('CW multi : libellés traduits', () => {
  for (const lang of ['en', 'es', 'it', 'pt']) {
    const catalog = read(`public/i18n.${lang}.js`);
    for (const key of ['MULTI', '2e TON', 'SIGNAL 2', 'CHARGEMENT', 'INDISPONIBLE']) {
      assert.match(catalog, new RegExp(`"${key}":"[^"]+"`));
    }
  }
});
