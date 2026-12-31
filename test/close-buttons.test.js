'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const index = fs.readFileSync(path.join(root, 'public', 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'public', 'styles.css'), 'utf8');

test('Toutes les croix de fermeture de fenêtre sont blanches sur fond rouge', () => {
  const buttons = [...index.matchAll(/<button\b[^>]*>✕<\/button>/g)].map((m) => m[0]);
  assert.ok(buttons.length >= 20, 'boutons de fermeture détectés');
  for (const button of buttons) {
    assert.match(
      button,
      /class="[^"]*(?:cw-close|cw-int-close|modal-close)[^"]*"/,
      button,
    );
  }
  const rule = css.match(/\.cw-close,\n\.cw-int-close,\n\.modal-close \{([\s\S]*?)\}/);
  assert.ok(rule, 'règle commune des croix de fermeture');
  assert.match(rule[1], /background: var\(--red\);/);
  assert.match(rule[1], /color: #fff;/);
  assert.match(rule[1], /border-color: #ff9b92;/);
});
