'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'public', 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public', 'styles.css'), 'utf8');

test('SSTV : panneau gabarits et retouche présent avec les contrôles', () => {
  assert.match(index, /<details class="sstv-edit-card" id="sstvEditCard">/);
  for (const id of ['sstvTemplate', 'sstvOverlayText', 'sstvOverlayTextPos', 'sstvZoom', 'sstvZoomOut', 'sstvPanX', 'sstvPanY', 'sstvRotate', 'sstvResetEdit']) {
    assert.match(index, new RegExp(`id="${id}"`));
  }
  for (const value of ['call', 'call_qra', 'info', 'frame', 'cq', 'none']) {
    assert.match(index, new RegExp(`<option value="${value}">`));
  }
  assert.match(index, /<option value="top">HAUT<\/option>[\s\S]*<option value="center">CENTRE<\/option>[\s\S]*<option value="bottom">BAS<\/option>/);
});

test('SSTV : retouche et gabarits composés avant émission', () => {
  assert.match(app, /txEdit: \{ template: 'call', text: '', textPos: 'top', rotation: 0, zoom: 1, panX: 0\.5, panY: 0\.5 \}/);
  assert.match(app, /function drawSstvSource\(/);
  assert.match(app, /function drawSstvTemplate\(/);
  assert.match(app, /function drawSstvCustomText\(/);
  assert.match(app, /function drawSstvInfoBar\(/);
  assert.match(app, /function drawSstvCqBanner\(/);
  assert.match(app, /function drawSstvCallQra\(/);
  assert.match(app, /function resetSstvEditGeometry\(/);
  assert.match(app, /function syncSstvEditControls\(/);
  const render = app.slice(app.indexOf('  function renderSstvPreview() {'), app.indexOf('  function updateSstvDuration() {'));
  assert.match(render, /drawSstvSource\(ctx, state\.sstv\.sourceImage, W, H, sstvEditState\(\)\)/);
  assert.match(render, /drawSstvTemplate\(ctx, W, H\)/);
  assert.match(render, /drawSstvCustomText\(ctx, W, H\)/);
  const send = app.slice(app.indexOf('  async function sendSstv() {'), app.indexOf('  function playSstv'));
  assert.match(send, /renderSstvPreview\(\);/);
  assert.doesNotMatch(send, /drawSstvCallsign\(ctx2, W, H\)/);
  for (const key of ['shackcore.sstvTemplate', 'shackcore.sstvOverlayText', 'shackcore.sstvOverlayTextPos']) {
    assert.match(app, new RegExp(key.replace(/\./g, '\\.')));
  }
});

test('SSTV : styles compacts du panneau et persistance des libellés', () => {
  assert.match(css, /\.sstv-edit-card \{/);
  assert.match(css, /\.sstv-edit-grid \{\s*display: grid;/);
  assert.match(css, /@media \(max-width: 700px\) \{/);
  assert.match(app, /resetSstvEditGeometry\(\);\s*renderSstvPreview\(\);/);
  assert.match(app, /#sstvRotate/);
  assert.match(app, /sstvZoomOut/);
  for (const lang of ['en', 'es', 'it', 'pt']) {
    const catalog = fs.readFileSync(path.join(root, 'public', `i18n.${lang}.js`), 'utf8');
    for (const key of ['GABARITS ET RETOUCHE', 'GABARIT', 'BANDEAU INFO', 'RÉINITIALISER', 'Texte libre']) {
      assert.match(catalog, new RegExp(`"${key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}":"[^"]+"`));
    }
  }
});
