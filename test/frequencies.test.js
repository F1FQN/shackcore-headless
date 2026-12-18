'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'public/app.js'), 'utf8');

test('FreeDV : fréquences d’appel officielles et exception 60 m USB', () => {
  assert.match(app, /'160m': \[1_870_000\]/);
  assert.match(app, /'80m': \[3_625_000, 3_643_000, 3_693_000, 3_697_000, 3_803_000\]/);
  assert.match(app, /'60m': \[5_368_500, 5_403_500\]/);
  assert.doesNotMatch(app, /'30m': \[10_142_000\]/);
  assert.doesNotMatch(app, /'6m': \[50_236_000\]/);
  assert.match(app, /function radeSidebandForBand/);
  assert.match(app, /band === '60m'\) return 'PKTUSB'/);
});

test('SSTV : 17 m et 12 m présents, 60 m en USB', () => {
  assert.match(app, /'17m': 18_160_000/);
  assert.match(app, /'12m': 24_940_000/);
  assert.match(app, /f >= 5_351_500 && f <= 5_406_500\) return 'USB'/);
});
