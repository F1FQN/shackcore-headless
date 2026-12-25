'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const css = fs.readFileSync('public/styles.css', 'utf8');

test('les ascenseurs reprennent le curseur métallique du style A', () => {
  assert.match(css, /::-webkit-scrollbar \{ width: 14px; height: 14px; \}/);
  assert.match(css, /::-webkit-scrollbar-track \{[\s\S]*?#071216;/);
  assert.match(css, /::-webkit-scrollbar-thumb \{[\s\S]*?repeating-linear-gradient/);
  assert.match(css, /::-webkit-scrollbar-thumb:horizontal/);
  assert.match(css, /::-webkit-scrollbar-corner/);
  assert.doesNotMatch(css, /\.tz-list::-webkit-scrollbar/);
  assert.doesNotMatch(css, /::-webkit-scrollbar-thumb \{[^}]*background: #222b34/);
});
