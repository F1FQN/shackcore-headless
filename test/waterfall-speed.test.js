'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');

test('Le waterfall principal descend de deux lignes par trame', () => {
  assert.match(app, /const WATERFALL_SCROLL_ROWS = 2;/);
  const main = app.slice(app.indexOf('function pushWaterfall'), app.indexOf('function drawScope'));
  assert.match(main, /const step = Math\.min\(h, WATERFALL_SCROLL_ROWS\);/);
  assert.match(main, /sc\.wfCtx\.drawImage\(wf, 0, 0, wf\.width, h - step, 0, step, wf\.width, h - step\);/);
  assert.match(main, /for \(let y = 0; y < step; y\+\+\) sc\.wfCtx\.putImageData\(makeRow\(1\.2\), 0, y\);/);
  assert.doesNotMatch(main, /h - 1, 0, 1, wf\.width, h - 1/);
});

test('Le waterfall RADE descend au même rythme', () => {
  const rade = app.slice(app.indexOf('function drawRadeWaterfallFrame'), app.indexOf('function drawRadeMicEnvelope'));
  assert.match(rade, /const step = Math\.min\(tap\.wfH, WATERFALL_SCROLL_ROWS\);/);
  assert.match(rade, /tap\.wfCtx\.drawImage\(tap\.wf, 0, 0, tap\.wfW, tap\.wfH - step, 0, step, tap\.wfW, tap\.wfH - step\);/);
  assert.match(rade, /for \(let y = 0; y < Math\.min\(tap\.wfH, WATERFALL_SCROLL_ROWS\); y\+\+\) tap\.wfCtx\.putImageData\(row, 0, y\);/);
  assert.doesNotMatch(rade, /tap\.wfH - 1, 0, 1/);
});
