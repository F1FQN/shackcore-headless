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
