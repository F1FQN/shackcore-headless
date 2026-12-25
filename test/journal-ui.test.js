'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

test('LOG, macros et aide : interface et API présentes', () => {
  const html = read('public/index.html');
  const app = read('public/app.js');
  const css = read('public/styles.css');
  const server = read('server.js');
  for (const id of ['cwLogBtn', 'cwMacrosBtn', 'cwHelpBtn', 'qsoModal', 'macroModal', 'qsoForm', 'qsoList', 'qsoExport', 'qsoImportFile', 'macroMode', 'macroEditor', 'cwMacros', 'rttyMacros', 'js8Macros', 'mercuryMacros']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.match(app, /function openLogWindow/);
  assert.match(app, /function openMacrosWindow/);
  assert.match(app, /function renderMacroBars/);
  assert.match(app, /function saveQso/);
  assert.match(app, /function exportQsoAdif/);
  assert.match(app, /function insertMacro/);
  assert.match(app, /api\/qso-log/);
  assert.match(server, /\/api\/qso-log/);
  assert.match(css, /\.qso-card\s*\{/);
  assert.match(css, /\.macro-row\s*\{/);
  assert.match(css, /\.macro-edit-row\s*\{/);
});
