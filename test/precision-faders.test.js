'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('public/index.html', 'utf8');
const css = fs.readFileSync('public/styles.css', 'utf8');

test('le bloc RÉGLAGES reste compact avec des faders horizontaux', () => {
  assert.match(html, /class="pot-matrix pot-matrix-a"/);
  assert.equal((html.match(/id="potAf"/g) || []).length, 1);
  assert.equal((html.match(/id="potPc"/g) || []).length, 1);
  assert.equal((html.match(/id="potSql"/g) || []).length, 1);
  assert.equal((html.match(/id="potRf"/g) || []).length, 1);
  assert.equal((html.match(/id="potMic"/g) || []).length, 1);
  assert.equal((html.match(/id="potPower"/g) || []).length, 1);
  for (const bar of ['barAf', 'barPc', 'barRf', 'barMic']) {
    assert.match(html, new RegExp(`id="${bar}"`));
  }
  assert.doesNotMatch(html, /class="rotary-knob/);
  assert.doesNotMatch(html, /id="vuRxMeter"/);
});

test('le style A garde la hauteur de façade et ajoute des poignées usinées', () => {
  assert.match(css, /\.panel \{[^}]*height: 480px;/s);
  assert.match(css, /\.pot-matrix\.pot-matrix-a/);
  assert.match(css, /\.pot-matrix-a \.pot-slider \{ height: 14px; \}/);
  assert.match(css, /\.pot-matrix-a \.pot-slider input\[type=range\]::-webkit-slider-runnable-track \{[^}]*height: 6px;/s);
  assert.match(css, /\.pot-matrix-a \.pot-bar \{[^}]*height: 8px;/s);
  assert.match(css, /\.pot-matrix-a \.pot-slider input\[type=range\]::-webkit-slider-thumb/);
  assert.match(css, /repeating-linear-gradient\(90deg, var\(--pot-accent/);
});
