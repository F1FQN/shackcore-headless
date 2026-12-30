'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('RTTY : profils, décodeur de secours et AFC continu présents', () => {
  const html = read('public/index.html');
  const app = read('public/app.js');
  const css = read('public/styles.css');
  for (const id of ['rttyProfile', 'rttyProfileHint', 'rttyAltWrap', 'rttyAltDecoded', 'rttyAltCopy', 'rttyAfc', 'rttyCall']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  for (const profile of ['auto', 'flat', 'flutter', 'selective', 'spread']) {
    assert.match(html, new RegExp(`<option value="${profile}"`), profile);
  }
  assert.match(app, /function setRttyProfile/);
  assert.match(app, /function toggleRttyAfc/);
  assert.match(app, /continuous/);
  assert.match(app, /rttyAltDecoded/);
  assert.match(css, /\.rtty-profile-row\s*\{/);
  assert.match(css, /\.rtty-alt-decoded\s*\{/);
});

test('RTTY : vitesses et shifts étendus dans l’interface et le flux de réception', () => {
  const html = read('public/index.html');
  const app = read('public/app.js');
  const server = read('server.js');
  const rx = read('lib/rtty-server-rx.js');
  for (const id of ['rttyBaudSelect', 'rttyShiftSelect', 'rttyFooterAfsk']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  for (const rate of ['45.45', '50', '75', '100', '110', '150', '200', '300']) {
    assert.match(html, new RegExp(`<option value="${rate.replace('.', '\\.')}">`), rate);
  }
  for (const shift of ['170', '200', '425', '850']) {
    assert.match(html, new RegExp(`<option value="${shift}">`), shift);
  }
  assert.match(app, /function rttyFilterWidth/);
  assert.match(app, /function rttyDeepAvailable/);
  assert.match(app, /startDeepRtty\(\) \{\n    if \(!rttyDeepAvailable\(\)\)/);
  assert.match(app, /api\('\/api\/rtty\/rx\/rate', \{ baud, shiftHz: shift \}\)/);
  assert.match(app, /generateAudio\(text, \{\n        sampleRate: ctx\.sampleRate,\n        baud: state\.rtty\.baud,/);
  assert.match(app, /codes\.length \* 8 \* 1\.2 \/ \(Number\(state\.rtty\.baud\)/);
  assert.match(server, /'\/api\/rtty\/rx\/rate'/);
  assert.match(server, /rttyServerRx\.start\(\{[^\n]*baud: body\.baud, shiftHz: body\.shiftHz/);
  assert.match(rx, /setRate\(baud, shiftHz\)/);
  assert.match(rx, /baud: this\.baud,/);
  assert.match(rx, /shiftHz: this\.shiftHz/);
});

test('DeepRTTY : inversion alignée sur le sens USB/LSB', () => {
  const app = require('fs').readFileSync(require('path').join(__dirname, '..', 'public', 'app.js'), 'utf8');
  // Le modèle attend une chronologie mark-bas après traduction : le mark
  // audio est haut en USB (inversion) et bas en LSB (pas d'inversion).
  const matches = app.match(/invert: state\.rtty\.sideband === '(USB|LSB)'/g) || [];
  assert.equal(matches.length, 2);
  assert.ok(matches.every((m) => m.includes("'USB'")));
});
