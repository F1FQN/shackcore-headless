'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('public/index.html', 'utf8');
const app = fs.readFileSync('public/app.js', 'utf8');
const css = fs.readFileSync('public/styles.css', 'utf8');

test('le bloc RÉGLAGES utilise six commandes rotatives et deux VU-mètres', () => {
  assert.match(html, /class="pot-matrix pot-matrix-b"/);
  assert.equal((html.match(/class="rotary-knob"/g) || []).length, 6);
  for (const id of ['potAf', 'potPc', 'potSql', 'potRf', 'potMic', 'potPower']) {
    assert.match(html, new RegExp(`id="${id}"`));
    assert.match(html, new RegExp(`data-pot="${id}"`));
  }
  for (const valueId of ['afValue', 'pcValue', 'sqlValue', 'rfValue', 'micValue', 'powerValue']) {
    assert.match(html, new RegExp(`id="${valueId}"`));
  }
  assert.match(html, /id="vuRxMeter"/);
  assert.match(html, /id="vuTxMeter"/);
  const block = html.slice(html.indexOf('pot-matrix-b'), html.indexOf('</aside>'));
  assert.doesNotMatch(block, /class="pot-row/);
  assert.match(css, /\.rotary-grid/);
  assert.match(css, /\.vu-mini-grid/);
});

test('les boutons rotatifs gardent les réglages et les niveaux existants', () => {
  assert.match(app, /function initRotaryControls\(\)/);
  assert.match(app, /function bindRotaryControls\(\)/);
  assert.match(app, /function syncRotaryKnob\(inputId\)/);
  assert.match(app, /function initCompactVus\(\)/);
  assert.match(app, /function setCompactVuNeedle\(needleId, pct\)/);
  assert.match(app, /setCompactVuNeedle\('vuRxNeedle', values\.barAf\)/);
  assert.match(app, /setCompactVuNeedle\('vuTxNeedle', values\.barMic\)/);
  assert.match(app, /initRotaryControls\(\);\s+bindRotaryControls\(\);\s+initCompactVus\(\);/);
  assert.match(app, /rotary-knob\[data-pot=/);
  assert.match(app, /aria-valuetext/);
  assert.match(app, /ev\.stopPropagation\(\)/);
});
