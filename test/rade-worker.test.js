'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('RADE : worker dédié, transfert des flux et remontée des événements', () => {
  const worker = read('public/rade-worker.js');
  assert.match(worker, /import \{ RadeModem \} from '\.\/rade-modem\.js';/);
  for (const type of ['init', 'setCallsign', 'rx', 'tx', 'eoo', 'close']) {
    assert.match(worker, new RegExp(`message\\.type === '${type}'`));
  }
  assert.match(worker, /postMessage\(\{ type: 'ready', version \}\)/);
  assert.match(worker, /postMessage\(\{ type: 'statsUpdate'/);
  assert.match(worker, /postMessage\(\{ type: 'rxSpeech', samples \}, \[samples\.buffer\]\)/);
  assert.match(worker, /postMessage\(\{ type: 'txReady', samples \}, \[samples\.buffer\]\)/);
  assert.match(worker, /postMessage\(\{ type: 'eoo', id: message\.id, samples \}/);
  assert.match(worker, /RadeModem\.createV2\(\)/);
});

test('RADE : le client utilise le Worker avec repli thread principal', () => {
  const app = read('public/app.js');
  assert.match(app, /class RadeWorkerModem extends EventTarget/);
  assert.match(app, /new Worker\('\/rade-worker\.js', \{ type: 'module' \}\)/);
  assert.match(app, /async init\(rate, version = 'v1', callsign = ''\)/);
  assert.match(app, /postMessage\(\{ type: 'rx', data \}, \[data\.buffer\]\)/);
  assert.match(app, /postMessage\(\{ type: 'tx', data \}, \[data\.buffer\]\)/);
  assert.match(app, /generateEooAudio\(\) \{\s*return new Promise/);
  const ensure = app.slice(app.indexOf('  async function ensureRadeModem() {'), app.indexOf('  function feedRadeRx(data) {'));
  assert.match(ensure, /new RadeWorkerModem\(\)/);
  assert.match(ensure, /await modem\.init\(rate, version, call\)/);
  assert.match(ensure, /Worker indisponible, repli thread principal/);
  assert.match(ensure, /await import\('\/rade-modem\.js'\)/);
  assert.match(ensure, /attachRadeModemEvents\(modem\)/);
});

test('RADE : EOO est asynchrone et le PTT n’est pas coupé pendant sa génération', () => {
  const app = read('public/app.js');
  const ptt = app.slice(app.indexOf('  async function radePttUp() {'), app.indexOf('  const CQ_DB_NAME'));
  assert.match(ptt, /async function radePttUp\(\)/);
  assert.match(ptt, /eoo = await modem\.generateEooAudio\(\)/);
  assert.match(ptt, /if \(state\.rade\.pttActive\) return;/);
  assert.match(ptt, /setPtt\(false\)/);
  const csp = read('server.js');
  assert.match(csp, /"worker-src 'self'"/);
});
