'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('RADE V2 : USB sur toutes les bandes', () => {
  const app = read('public/app.js');
  const html = read('public/index.html');
  assert.match(app, /if \(state\.rade\.version === 'v2'\) return 'PKTUSB'/);
  assert.match(html, /RADE V2 utilise DATA USB-D sur toutes les bandes/);
});

test('Reporter FreeDV : bouton LOG et préremplissage du journal', () => {
  const html = read('public/index.html');
  const app = read('public/app.js');
  assert.match(html, /<th>QSO<\/th>/);
  assert.match(html, /colspan="11"/);
  assert.match(app, /reporter-qso/);
  assert.match(app, /function openReporterQso/);
  assert.match(app, /openQsoModal\('journal', \{/);
});

test('SSTV : auto-save persistante et reprise au démarrage', () => {
  const server = read('server.js');
  assert.match(server, /sstvAutoSave: Boolean\(raw\.ui\.sstvAutoSave\)/);
  assert.match(server, /config\.ui = \{ \.\.\.\(config\.ui \|\| \{\}\), sstvAutoSave: enabled \}/);
  assert.match(server, /if \(config\.ui\?\.sstvAutoSave === true\)/);
  assert.match(server, /sstvServerRx\.start\(\)/);
});

test('RTTY : alerte d’indicatif activable', () => {
  const html = read('public/index.html');
  const app = read('public/app.js');
  assert.match(html, /id="rttyCallAlert"/);
  assert.match(app, /function rttyCallBeep/);
  assert.match(app, /shackcore\.rttyCallAlert/);
});
